import type { DataConnection, Peer } from "peerjs";
import { RoomManager, rankPlayers } from "../../engine/room.manager";
import type { ServerPlayer, ServerRoom } from "../../engine/room.types";
import { GameError, optionalString } from "../../engine/validate";
import { REACTIONS } from "../../shared/constants";
import {
  EV,
  type Ack,
  type RtcSignal,
  type Session,
  type VoiceParticipantState,
} from "../../shared/events";
import type { RoomSnapshot } from "../../shared/types";
import { forgetHostRoom, saveHostRoom } from "../storage/storage";

export const HOST_SOCKET_ID = "host-local";
const PEER_PREFIX = "allintools-ns-";
const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "stun:stun.cloudflare.com:3478" },
];

export const ROOM_CLOSED_EVENT = "room-closed";
const MAX_SIGNAL_BYTES = 20_000;

type RpcMessage = { kind: "rpc"; reqId: string; event: string; payload?: unknown };
type ReactionWire = { kind: "reaction"; id: string; emoji: string };
type SignalWire = { kind: "rtc-signal"; signal: RtcSignal };
type VoiceWire = { kind: "voice-state"; state: VoiceParticipantState };
type AckMessage = { kind: "ack"; reqId: string; res: Ack };
type EventMessage = { kind: "event"; event: string; payload: unknown };
type WireMessage = RpcMessage | ReactionWire | SignalWire | VoiceWire | AckMessage | EventMessage;

export interface TransportSink {
  onConnect: () => void;
  onDisconnect: () => void;
  onConnectError: () => void;
  onEvent: (event: string, payload: unknown) => void;
  onOpenPeers: (peerIds: string[]) => void;
  onRoomClosed: (reason: string) => void;
}

export function getIceServers(): RTCIceServer[] {
  const raw = process.env.NEXT_PUBLIC_ICE_SERVERS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as RTCIceServer[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // Ignore invalid env override and fall back to default STUN.
    }
  }
  return DEFAULT_ICE_SERVERS;
}

async function loadPeerClass() {
  const mod = await import("peerjs");
  return mod.Peer;
}

const hostPeerId = (roomCode: string) => `${PEER_PREFIX}${roomCode.toUpperCase()}`;

function peerErrorType(err: unknown): string {
  return typeof err === "object" && err !== null && "type" in err
    ? String((err as { type: unknown }).type)
    : "";
}

function isObjectRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseRtcSignal(raw: unknown): RtcSignal | null {
  if (!isObjectRecord(raw) || typeof raw.peerId !== "string" || !isObjectRecord(raw.data)) return null;
  const data = raw.data;
  if (data.type !== "description" && data.type !== "candidate") return null;
  if (data.type === "description" && !isObjectRecord(data.description)) return null;
  try {
    if (JSON.stringify(data).length > MAX_SIGNAL_BYTES) return null;
  } catch {
    return null;
  }
  return raw as unknown as RtcSignal;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Host-authoritative PeerJS server running in the host's browser     */
/* ------------------------------------------------------------------ */

export class HostPeerServer {
  private rooms = new RoomManager();
  private room: ServerRoom | null = null;
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private voiceRoster = new Map<string, VoiceParticipantState>();
  private destroyed = false;
  private unloadHandler: (() => void) | null = null;
  private keepAliveHandler: (() => void) | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private sink: TransportSink) {}

  get isConnected(): boolean {
    return !this.destroyed && this.room !== null;
  }

  get roomCode(): string | null {
    return this.room?.roomCode ?? null;
  }

  async createRoom(payload: unknown): Promise<Ack<{ session: { roomCode: string; playerId: string; token: string } }>> {
    let created: { room: ServerRoom; player: ServerPlayer };
    try {
      created = this.rooms.create(payload, HOST_SOCKET_ID);
    } catch (err) {
      return { ok: false, error: err instanceof GameError ? err.message : "Could not create room." };
    }

    const { room, player } = created;
    this.room = room;

    try {
      await this.openHostPeerWithRotation(room);
    } catch (err) {
      this.destroy();
      const message =
        err instanceof Error
          ? err.message
          : "Could not reach the P2P signaling service. Check your connection and try again.";
      return { ok: false, error: message };
    }

    saveHostRoom(room);
    this.sink.onConnect();
    this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
    this.broadcastRoom();
    return {
      ok: true,
      session: { roomCode: room.roomCode, playerId: player.playerId, token: player.token },
    };
  }

  restore(saved: ServerRoom) {
    // Guests lost their WebRTC link while the host tab reloaded; they auto-reconnect.
    for (const p of saved.players.values()) {
      if (p.playerId === saved.hostPlayerId) {
        p.socketId = HOST_SOCKET_ID;
        p.connectionStatus = "connected";
        p.disconnectedAt = null;
      } else if (p.connectionStatus === "connected") {
        p.socketId = null;
        p.connectionStatus = "disconnected";
        p.disconnectedAt = Date.now();
      }
    }
    saved.emptySince = null;
    this.rooms.restore(saved);
    this.room = saved;
    this.voiceRoster.clear();
    saveHostRoom(saved);

    this.sink.onConnect();
    this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
    this.broadcastRoom();
    this.broadcastVoiceRoster();
    void this.reopenHostPeerInBackground(saved.roomCode);
  }

  handleLocalCall(event: string, payload?: unknown): Ack {
    return this.executeEvent(HOST_SOCKET_ID, event, payload);
  }

  sendLocalReaction(id: string, emoji: string) {
    const room = this.room;
    if (!room || !REACTIONS.includes(emoji)) return;
    this.broadcastGuests(EV.reaction, { id, from: room.hostPlayerId, emoji });
  }

  sendLocalSignal(raw: unknown) {
    this.relaySignal(HOST_SOCKET_ID, raw);
  }

  sendLocalVoiceState(raw: unknown) {
    this.updateVoiceState(HOST_SOCKET_ID, raw);
  }

  destroy() {
    this.destroyed = true;
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.keepAliveHandler && typeof window !== "undefined") {
      window.removeEventListener("online", this.keepAliveHandler);
      document.removeEventListener("visibilitychange", this.keepAliveHandler);
      this.keepAliveHandler = null;
    }
    if (this.unloadHandler && typeof window !== "undefined") {
      window.removeEventListener("pagehide", this.unloadHandler);
      this.unloadHandler = null;
    }
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    this.sink.onOpenPeers([]);
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.room = null;
  }

  /* ---------------------------------------------------------------- */

  private async openHostPeerWithRotation(room: ServerRoom) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.bindPeer(hostPeerId(room.roomCode));
        return;
      } catch (err) {
        if (peerErrorType(err) === "unavailable-id" && attempt < 2) {
          this.rooms.rotateRoomCode(room);
          continue;
        }
        throw err;
      }
    }
  }

  private async reopenHostPeerInBackground(roomCode: string) {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (this.destroyed || this.room?.roomCode !== roomCode) return;
      try {
        await this.bindPeer(hostPeerId(roomCode));
        return;
      } catch (err) {
        if (peerErrorType(err) === "unavailable-id" && attempt < 3) {
          await delay(1200);
          continue;
        }
        return;
      }
    }
  }

  private async bindPeer(id: string): Promise<void> {
    const PeerCtor = await loadPeerClass();
    if (this.destroyed) return;

    const peer = new PeerCtor(id, {
      config: { iceServers: getIceServers() },
      debug: 0,
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        reject(new Error("Timed out connecting to the P2P signaling server. Please try again."));
      }, 10_000);

      peer.once("open", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });

      peer.once("error", (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        const type = peerErrorType(err);
        if (type === "unavailable-id") {
          reject(err);
          return;
        }
        if (type === "browser-incompatible") {
          reject(new Error("This browser does not support WebRTC peer-to-peer connections."));
          return;
        }
        reject(new Error("Could not connect to the P2P signaling server. Check your internet connection and try again."));
      });
    });

    if (this.destroyed) {
      peer.destroy();
      return;
    }

    this.peer = peer;
    peer.on("connection", (conn) => this.attachGuestConnection(conn));
    peer.on("disconnected", () => {
      if (!this.destroyed && !peer.destroyed) {
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      }
    });
    peer.on("error", () => {
      // Non-fatal errors after open are handled per connection.
    });

    if (!this.unloadHandler && typeof window !== "undefined") {
      this.unloadHandler = () => {
        try {
          this.peer?.destroy();
        } catch {
          // ignore
        }
      };
      window.addEventListener("pagehide", this.unloadHandler);
    }

    if (!this.keepAliveHandler && typeof window !== "undefined") {
      this.keepAliveHandler = () => {
        if (this.destroyed || !this.peer || this.peer.destroyed) return;
        if (this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            // ignore
          }
        }
      };
      window.addEventListener("online", this.keepAliveHandler);
      document.addEventListener("visibilitychange", this.keepAliveHandler);
      this.keepAliveTimer = setInterval(this.keepAliveHandler, 20_000);
    }
  }

  private attachGuestConnection(conn: DataConnection) {
    const register = () => {
      this.connections.set(conn.peer, conn);
      this.updateOpenPeers();
    };

    if (conn.open) register();
    else conn.once("open", register);

    conn.on("data", (raw) => {
      if (this.destroyed || !isObjectRecord(raw)) return;
      const msg = raw as WireMessage;
      if (msg.kind === "rpc" && typeof msg.reqId === "string" && typeof msg.event === "string") {
        const res = this.executeEvent(conn.peer, msg.event, msg.payload);
        this.safeSend(conn, { kind: "ack", reqId: msg.reqId, res });
        return;
      }
      if (msg.kind === "reaction") {
        const room = this.room;
        if (!room) return;
        const player = this.findPlayerBySocket(room, conn.peer);
        const id = optionalString(msg.id, 40);
        if (!player || !id || typeof msg.emoji !== "string" || !REACTIONS.includes(msg.emoji)) return;
        const payload = { id, from: player.playerId, emoji: msg.emoji };
        this.sink.onEvent(EV.reaction, payload);
        this.broadcastGuests(EV.reaction, payload, conn.peer);
        return;
      }
      if (msg.kind === "rtc-signal") {
        this.relaySignal(conn.peer, msg.signal);
        return;
      }
      if (msg.kind === "voice-state") {
        this.updateVoiceState(conn.peer, msg.state);
      }
    });

    const handleClose = () => {
      if (this.connections.get(conn.peer) === conn) {
        this.connections.delete(conn.peer);
        this.updateOpenPeers();
      }
      const room = this.room;
      if (!room || this.destroyed) return;
      const player = this.findPlayerBySocket(room, conn.peer);
      if (!player || player.playerId === room.hostPlayerId) return;
      this.rooms.disconnect(room, player);
      if (this.voiceRoster.delete(player.playerId)) {
        this.broadcastVoiceRoster();
      }
      this.emitToAll(EV.playerLeft, {
        playerId: player.playerId,
        playerName: player.playerName,
        permanent: false,
      });
      this.broadcastRoom();
      saveHostRoom(room);
    };

    conn.on("close", handleClose);
    conn.on("error", handleClose);
  }

  private executeEvent(senderSocketId: string, event: string, payload: unknown): Ack<{ session?: Session }> {
    const room = this.room;
    if (!room) return { ok: false, error: "This game room is no longer open." };

    try {
      if (event === EV.joinRoom) {
        const { player, kind } = this.rooms.join(payload, senderSocketId);
        // Close any stale connection if the same player reconnected from a new peer id.
        for (const [peerId, c] of this.connections) {
          if (peerId !== senderSocketId && this.findPlayerBySocket(room, peerId)?.playerId === player.playerId) {
            try {
              c.close();
            } catch {
              // ignore
            }
          }
        }
        const joinedEvent = kind === "joined" ? EV.playerJoined : EV.playerReconnected;
        this.emitExcept(senderSocketId, joinedEvent, {
          playerId: player.playerId,
          playerName: player.playerName,
        });
        this.broadcastRoom();
        this.broadcastVoiceRoster();
        this.updateOpenPeers();
        saveHostRoom(room);
        return {
          ok: true,
          session: { roomCode: room.roomCode, playerId: player.playerId, token: player.token },
        };
      }

      const player = this.findMember(room, senderSocketId);

      if (event === EV.leaveRoom) {
        if (player.playerId === room.hostPlayerId) {
          this.broadcastGuests(ROOM_CLOSED_EVENT, { reason: "The host ended the game." });
          forgetHostRoom(room.roomCode);
          this.destroy();
          return { ok: true };
        }
        const { roomClosed } = this.rooms.leave(room, player);
        this.voiceRoster.delete(player.playerId);
        const conn = this.connections.get(senderSocketId);
        this.connections.delete(senderSocketId);
        try {
          conn?.close();
        } catch {
          // ignore
        }
        this.updateOpenPeers();
        if (roomClosed) {
          forgetHostRoom(room.roomCode);
          this.destroy();
        } else {
          this.emitToAll(EV.playerLeft, {
            playerId: player.playerId,
            playerName: player.playerName,
            permanent: true,
          });
          this.broadcastVoiceRoster();
          this.broadcastRoom();
          saveHostRoom(room);
        }
        return { ok: true };
      }

      if (event === EV.updateConfig) {
        this.rooms.updateConfig(room, player, payload);
        this.broadcastRoom();
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.startGame) {
        const round = this.rooms.startGame(room, player, payload);
        this.emitToAll(EV.gameStarted, { totalRounds: room.totalRounds });
        this.emitToAll(EV.roundStarted, {
          roundNumber: round.roundNumber,
          alphabet: round.alphabet,
          startedAt: round.startedAt,
        });
        this.broadcastRoom();
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.nextRound) {
        const round = this.rooms.nextRound(room, player, payload);
        this.emitToAll(EV.roundStarted, {
          roundNumber: round.roundNumber,
          alphabet: round.alphabet,
          startedAt: round.startedAt,
        });
        this.broadcastRoom();
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.submitAnswer) {
        this.rooms.submitAnswers(room, player, payload);
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.stopRound) {
        this.rooms.stopRound(room, player, payload);
        this.announceRoundEnd(room);
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.overrideAnswer) {
        const round = this.rooms.overrideAnswer(room, player, payload);
        this.emitToAll(EV.scoresCalculated, { roundNumber: round.roundNumber });
        this.broadcastRoom();
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.playAgain) {
        this.rooms.playAgain(room, player);
        this.broadcastRoom();
        saveHostRoom(room);
        return { ok: true };
      }

      if (event === EV.setVoiceMute) {
        if (player.playerId !== room.hostPlayerId) {
          throw new GameError("Only the host can mute players.");
        }
        if (
          !isObjectRecord(payload) ||
          typeof payload.playerId !== "string" ||
          typeof payload.muted !== "boolean"
        ) {
          throw new GameError("Invalid mute request.");
        }
        const target = room.players.get(payload.playerId);
        if (!target) throw new GameError("Unknown player.");
        const entry = this.voiceRoster.get(target.playerId);
        if (!entry?.joined) throw new GameError("That player isn't in voice chat.");
        entry.muted = payload.muted;
        if (target.socketId === HOST_SOCKET_ID) {
          this.sink.onEvent(EV.voiceModerated, { muted: payload.muted });
        } else if (target.socketId) {
          const conn = this.connections.get(target.socketId);
          if (conn?.open) {
            this.safeSend(conn, {
              kind: "event",
              event: EV.voiceModerated,
              payload: { muted: payload.muted },
            });
          }
        }
        this.broadcastVoiceRoster();
        return { ok: true };
      }

      return { ok: false, error: "Unsupported action." };
    } catch (err) {
      const error = err instanceof GameError ? err.message : "Something went wrong.";
      if (!(err instanceof GameError)) console.error("[host-peer]", err);
      return { ok: false, error };
    }
  }

  private announceRoundEnd(room: ServerRoom) {
    const round = room.rounds.at(-1)!;
    this.emitToAll(EV.roundLocked, {
      roundNumber: round.roundNumber,
      stoppedByPlayerId: round.stoppedByPlayerId!,
      stoppedAt: round.stoppedAt!,
    });
    this.emitToAll(EV.revealAnswers, {
      roundNumber: round.roundNumber,
      playerAnswers: this.rooms.allSheets(room, round),
    });
    this.emitToAll(EV.scoresCalculated, { roundNumber: round.roundNumber });
    if (room.status === "finished") {
      const ranked = rankPlayers(this.rooms.snapshot(room, "").room);
      this.emitToAll(EV.gameCompleted, {
        winners: ranked.filter((r) => r.rank === 1 && r.total > 0).map((r) => r.playerId),
      });
    }
    this.broadcastRoom();
  }

  private findMember(room: ServerRoom, socketId: string): ServerPlayer {
    const player = this.findPlayerBySocket(room, socketId);
    if (!player) throw new GameError("You're not in this game.");
    return player;
  }

  private findPlayerBySocket(room: ServerRoom, socketId: string): ServerPlayer | undefined {
    for (const p of room.players.values()) {
      if (p.socketId === socketId) return p;
    }
    return undefined;
  }

  private broadcastRoom() {
    const room = this.room;
    if (!room) return;
    for (const p of room.players.values()) {
      const snap: RoomSnapshot = this.rooms.snapshot(room, p.playerId);
      if (p.socketId === HOST_SOCKET_ID) {
        this.sink.onEvent(EV.roomState, snap);
      } else if (p.socketId) {
        const conn = this.connections.get(p.socketId);
        if (conn?.open) this.safeSend(conn, { kind: "event", event: EV.roomState, payload: snap });
      }
    }
  }

  private emitToAll(event: string, payload: unknown) {
    this.sink.onEvent(event, payload);
    this.broadcastGuests(event, payload);
  }

  private emitExcept(excludedSocketId: string, event: string, payload: unknown) {
    if (excludedSocketId !== HOST_SOCKET_ID) {
      this.sink.onEvent(event, payload);
    }
    this.broadcastGuests(event, payload, excludedSocketId);
  }

  private broadcastGuests(event: string, payload: unknown, excludedPeerId?: string) {
    const msg: EventMessage = { kind: "event", event, payload };
    for (const [peerId, conn] of this.connections) {
      if (peerId !== excludedPeerId && conn.open) {
        this.safeSend(conn, msg);
      }
    }
  }

  private updateOpenPeers() {
    const room = this.room;
    if (!room) {
      this.sink.onOpenPeers([]);
      return;
    }
    const ids: string[] = [];
    for (const [peerId, conn] of this.connections) {
      if (!conn.open) continue;
      const p = this.findPlayerBySocket(room, peerId);
      if (p) ids.push(p.playerId);
    }
    this.sink.onOpenPeers(ids);
  }

  private relaySignal(senderSocketId: string, raw: unknown) {
    const room = this.room;
    if (!room) return;
    const signal = parseRtcSignal(raw);
    if (!signal) return;
    const sender = this.findPlayerBySocket(room, senderSocketId);
    const target = room.players.get(signal.peerId);
    if (!sender || !target?.socketId || target.playerId === sender.playerId) return;
    const forwarded: RtcSignal = { peerId: sender.playerId, data: signal.data };
    if (target.socketId === HOST_SOCKET_ID) {
      this.sink.onEvent(EV.rtcSignal, forwarded);
    } else {
      const conn = this.connections.get(target.socketId);
      if (conn?.open) this.safeSend(conn, { kind: "event", event: EV.rtcSignal, payload: forwarded });
    }
  }

  private updateVoiceState(senderSocketId: string, raw: unknown) {
    const room = this.room;
    if (!room || !isObjectRecord(raw)) return;
    const player = this.findPlayerBySocket(room, senderSocketId);
    if (!player) return;
    const joined = raw.joined === true;
    const muted = raw.muted === true;
    if (joined) this.voiceRoster.set(player.playerId, { joined: true, muted });
    else this.voiceRoster.delete(player.playerId);
    this.broadcastVoiceRoster();
  }

  private broadcastVoiceRoster() {
    this.emitToAll(EV.voiceState, {
      participants: Object.fromEntries(this.voiceRoster),
    });
  }

  private safeSend(conn: DataConnection, msg: WireMessage) {
    try {
      conn.send(msg);
    } catch {
      // Connection closed mid-send; close handler cleans up.
    }
  }
}

/* ------------------------------------------------------------------ */
/* Guest PeerJS client connecting to the host's browser               */
/* ------------------------------------------------------------------ */

export class GuestPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private pending = new Map<string, { resolve: (res: Ack) => void; timer: ReturnType<typeof setTimeout> }>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private destroyed = false;
  private roomCode: string | null = null;
  private unloadHandler: (() => void) | null = null;
  private hostPlayerId: string | null = null;

  constructor(private sink: TransportSink) {}

  get isConnected(): boolean {
    return !this.destroyed && !!this.conn?.open;
  }

  setHostPlayerId(id: string | null) {
    this.hostPlayerId = id;
    this.syncOpenPeers();
  }

  async joinRoom(payload: { roomCode: string; playerName: string; playerId?: string; token?: string }): Promise<Ack<{ session: { roomCode: string; playerId: string; token: string } }>> {
    const code = payload.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) return { ok: false, error: "Enter a room code." };
    this.roomCode = code;

    let connected = false;
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.connectOnce(code, 9000);
        connected = true;
        break;
      } catch (err) {
        lastErr = err;
        // Don't retry if the room code explicitly does not exist or browser lacks WebRTC.
        if (err instanceof Error && err.message.startsWith("No game found")) break;
        if (err instanceof Error && err.message.includes("does not support WebRTC")) break;
        if (attempt === 0) await delay(500);
      }
    }

    if (!connected) {
      this.destroy();
      const message =
        lastErr instanceof Error
          ? lastErr.message
          : "No game found with that code. Check it and try again.";
      return { ok: false, error: message };
    }

    const res = await this.request<{ session: { roomCode: string; playerId: string; token: string } }>(
      EV.joinRoom,
      payload,
    );
    if (!res.ok) {
      this.destroy();
      return res;
    }

    this.sink.onConnect();
    this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
    this.syncOpenPeers();
    return res;
  }

  async connectExisting(roomCode: string): Promise<void> {
    const code = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    this.roomCode = code;
    if (this.conn?.open) {
      this.sink.onConnect();
      return;
    }

    // Retry briefly in case the host is mid-refresh.
    let lastErr: unknown;
    for (let i = 0; i < 4; i++) {
      if (this.destroyed) throw new Error("Disconnected");
      try {
        await this.connectOnce(code);
        this.reconnectAttempt = 0;
        this.sink.onConnect();
        this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
        this.syncOpenPeers();
        return;
      } catch (err) {
        lastErr = err;
        if (i < 3) await delay(1200);
      }
    }
    this.sink.onConnectError();
    throw lastErr instanceof Error ? lastErr : new Error("Could not connect to host.");
  }

  async request<T = object>(event: string, payload?: unknown, timeoutMs = 8000): Promise<Ack<T>> {
    if (!this.conn?.open) {
      return {
        ok: false,
        error: "Can't reach the host right now. Make sure the host still has the room open, then try again.",
      };
    }

    const reqId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise<Ack<T>>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        resolve({ ok: false, error: "The host didn't respond. Check your connection and try again." });
      }, timeoutMs);

      this.pending.set(reqId, {
        resolve: (res) => resolve(res as Ack<T>),
        timer,
      });

      try {
        this.conn!.send({ kind: "rpc", reqId, event, payload } satisfies RpcMessage);
      } catch {
        clearTimeout(timer);
        this.pending.delete(reqId);
        resolve({ ok: false, error: "Connection lost before the message could be sent." });
      }
    });
  }

  sendReaction(id: string, emoji: string) {
    if (!this.conn?.open) return;
    try {
      this.conn.send({ kind: "reaction", id, emoji } satisfies ReactionWire);
    } catch {
      // ignore
    }
  }

  sendSignal(signal: RtcSignal) {
    if (!this.conn?.open) return;
    try {
      this.conn.send({ kind: "rtc-signal", signal } satisfies SignalWire);
    } catch {
      // ignore
    }
  }

  sendVoiceState(state: VoiceParticipantState) {
    if (!this.conn?.open) return;
    try {
      this.conn.send({ kind: "voice-state", state } satisfies VoiceWire);
    } catch {
      // ignore
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.unloadHandler && typeof window !== "undefined") {
      window.removeEventListener("pagehide", this.unloadHandler);
      this.unloadHandler = null;
    }
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.resolve({ ok: false, error: "Connection closed." });
    }
    this.pending.clear();
    this.sink.onOpenPeers([]);
    this.closeTransportOnly();
  }

  /* ---------------------------------------------------------------- */

  private closeTransportOnly() {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  private async connectOnce(roomCode: string, timeoutMs = 12_000): Promise<void> {
    this.closeTransportOnly();
    const PeerCtor = await loadPeerClass();
    if (this.destroyed) throw new Error("Disconnected");

    const peer = new PeerCtor({
      config: { iceServers: getIceServers() },
      debug: 0,
    });
    this.peer = peer;

    if (!this.unloadHandler && typeof window !== "undefined") {
      this.unloadHandler = () => {
        try {
          this.conn?.close();
          this.peer?.destroy();
        } catch {
          // ignore
        }
      };
      window.addEventListener("pagehide", this.unloadHandler);
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let conn: DataConnection | null = null;

      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.peer === peer) this.closeTransportOnly();
        reject(new Error(message));
      };

      const timer = setTimeout(() => {
        fail("Couldn't reach the host's room. Make sure the host still has the game open and try again.");
      }, timeoutMs);

      peer.on("error", (err) => {
        const type = peerErrorType(err);
        if (type === "peer-unavailable") {
          fail("No game found with that code. Check it and make sure the host still has the room open.");
          return;
        }
        if (type === "browser-incompatible") {
          fail("This browser does not support WebRTC peer-to-peer connections.");
          return;
        }
        if (!settled) {
          fail("Could not connect to the P2P signaling server. Check your internet connection and try again.");
        }
      });

      peer.once("open", () => {
        if (this.destroyed) {
          fail("Disconnected");
          return;
        }
        conn = peer.connect(hostPeerId(roomCode), {
          reliable: true,
          serialization: "json",
        });
        this.conn = conn;

        conn.once("open", () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.attachConnectionListeners(conn!);
          resolve();
        });

        conn.once("error", () => {
          fail("Could not open a peer-to-peer channel to the host.");
        });
      });
    });
  }

  private attachConnectionListeners(conn: DataConnection) {
    conn.on("data", (raw) => {
      if (this.destroyed || !isObjectRecord(raw)) return;
      const msg = raw as WireMessage;
      if (msg.kind === "ack" && typeof msg.reqId === "string") {
        const entry = this.pending.get(msg.reqId);
        if (entry) {
          clearTimeout(entry.timer);
          this.pending.delete(msg.reqId);
          entry.resolve(msg.res);
        }
        return;
      }
      if (msg.kind === "event" && typeof msg.event === "string") {
        if (msg.event === ROOM_CLOSED_EVENT) {
          const reason =
            isObjectRecord(msg.payload) && typeof msg.payload.reason === "string"
              ? msg.payload.reason
              : "The host ended the game.";
          this.sink.onRoomClosed(reason);
          this.destroy();
          return;
        }
        if (msg.event === EV.roomState && isObjectRecord(msg.payload)) {
          const room = (msg.payload as unknown as RoomSnapshot).room;
          if (room?.hostPlayerId) this.setHostPlayerId(room.hostPlayerId);
        }
        this.sink.onEvent(msg.event, msg.payload);
      }
    });

    const onDrop = () => {
      if (this.destroyed || this.conn !== conn) return;
      this.conn = null;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.resolve({ ok: false, error: "Connection lost." });
      }
      this.pending.clear();
      this.sink.onOpenPeers([]);
      this.sink.onDisconnect();
      this.scheduleReconnect();
    };

    conn.on("close", onDrop);
    conn.on("error", onDrop);
  }

  private scheduleReconnect() {
    if (this.destroyed || !this.roomCode || this.reconnectTimer) return;
    if (this.reconnectAttempt >= 6) {
      this.sink.onConnectError();
      return;
    }
    const waitMs = Math.min(1200 * (this.reconnectAttempt + 1), 4000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed || !this.roomCode) return;
      void this.connectOnce(this.roomCode)
        .then(() => {
          this.reconnectAttempt = 0;
          this.sink.onConnect();
          this.syncOpenPeers();
        })
        .catch(() => {
          if (!this.destroyed) this.scheduleReconnect();
        });
    }, waitMs);
  }

  private syncOpenPeers() {
    if (this.conn?.open && this.hostPlayerId) {
      this.sink.onOpenPeers([this.hostPlayerId]);
    } else {
      this.sink.onOpenPeers([]);
    }
  }
}
