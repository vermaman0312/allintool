import type { MqttClient } from "mqtt";
import { newId } from "../../engine/ids";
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
export const ROOM_CLOSED_EVENT = "room-closed";

const TOPIC_PREFIX = "allintools/ns/v2";
const DEFAULT_BROKER_URL = "wss://broker.emqx.io:8084/mqtt";
const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "stun:stun.cloudflare.com:3478" },
];
const MAX_SIGNAL_BYTES = 20_000;

type RpcMessage = { kind: "rpc"; reqId: string; event: string; payload?: unknown };
type ReactionWire = { kind: "reaction"; id: string; emoji: string };
type SignalWire = { kind: "rtc-signal"; signal: RtcSignal };
type VoiceWire = { kind: "voice-state"; state: VoiceParticipantState };
type ByeWire = { kind: "bye" };
type GuestToHostPayload = RpcMessage | ReactionWire | SignalWire | VoiceWire | ByeWire;

type AckMessage = { kind: "ack"; reqId: string; res: Ack };
type EventMessage = { kind: "event"; event: string; payload: unknown };
type HostToGuestPayload = AckMessage | EventMessage;

type GuestEnvelope = {
  clientId: string;
  msg: GuestToHostPayload;
};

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

function getBrokerUrl(): string {
  return process.env.NEXT_PUBLIC_MQTT_URL || DEFAULT_BROKER_URL;
}

async function loadMqttConnect() {
  const mod = await import("mqtt");
  return mod.connect ?? mod.default?.connect;
}

const hostTopic = (roomCode: string) => `${TOPIC_PREFIX}/${roomCode.toUpperCase()}/host`;
const broadcastTopic = (roomCode: string) => `${TOPIC_PREFIX}/${roomCode.toUpperCase()}/broadcast`;
const guestTopic = (roomCode: string, clientId: string) =>
  `${TOPIC_PREFIX}/${roomCode.toUpperCase()}/guest/${clientId}`;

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

function parseJsonPayload(buf: Uint8Array | string): unknown {
  try {
    const text = typeof buf === "string" ? buf : new TextDecoder().decode(buf);
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Host-authoritative room server running in the host's browser       */
/* ------------------------------------------------------------------ */

export class HostPeerServer {
  private rooms = new RoomManager();
  private room: ServerRoom | null = null;
  private client: MqttClient | null = null;
  private connectedGuests = new Set<string>();
  private voiceRoster = new Map<string, VoiceParticipantState>();
  private destroyed = false;
  private unloadHandler: (() => void) | null = null;
  private keepAliveHandler: (() => void) | null = null;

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
      await this.connectBroker(room.roomCode);
    } catch (err) {
      this.destroy();
      const message =
        err instanceof Error
          ? err.message
          : "Could not reach the game relay service. Check your connection and try again.";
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
    // Guests will re-take their seats automatically once host-ready broadcasts.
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
    this.connectedGuests.clear();
    this.voiceRoster.clear();
    saveHostRoom(saved);

    this.sink.onConnect();
    this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
    this.broadcastRoom();
    this.broadcastVoiceRoster();

    void this.connectBroker(saved.roomCode)
      .then(() => {
        if (!this.destroyed && this.room?.roomCode === saved.roomCode) {
          this.broadcastGuests("host-ready", {});
        }
      })
      .catch(() => {
        // Keep local state alive; reconnects will retry automatically.
      });
  }

  handleLocalCall(event: string, payload?: unknown): Ack {
    return this.executeEvent(HOST_SOCKET_ID, event, payload);
  }

  async leaveAsHost(): Promise<Ack> {
    const room = this.room;
    if (!room) return { ok: true };
    const code = room.roomCode;
    if (this.client?.connected) {
      const msg: EventMessage = {
        kind: "event",
        event: ROOM_CLOSED_EVENT,
        payload: { reason: "The host ended the game." },
      };
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 600);
        try {
          this.client!.publish(broadcastTopic(code), JSON.stringify(msg), { qos: 1, retain: false }, () => {
            clearTimeout(timer);
            resolve();
          });
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }
    forgetHostRoom(code);
    this.destroy();
    return { ok: true };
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
    if (this.keepAliveHandler && typeof window !== "undefined") {
      window.removeEventListener("online", this.keepAliveHandler);
      document.removeEventListener("visibilitychange", this.keepAliveHandler);
      this.keepAliveHandler = null;
    }
    if (this.unloadHandler && typeof window !== "undefined") {
      window.removeEventListener("pagehide", this.unloadHandler);
      this.unloadHandler = null;
    }
    this.connectedGuests.clear();
    this.sink.onOpenPeers([]);
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
    this.room = null;
  }

  /* ---------------------------------------------------------------- */

  private async connectBroker(roomCode: string): Promise<void> {
    const connect = await loadMqttConnect();
    if (this.destroyed) return;

    const clientId = `ns-h-${newId().replace(/-/g, "").slice(0, 16)}`;
    const topic = hostTopic(roomCode);

    const client = connect(getBrokerUrl(), {
      clientId,
      clean: true,
      keepalive: 25,
      connectTimeout: 8000,
      reconnectPeriod: 2000,
      protocolVersion: 4,
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          client.end(true);
        } catch {
          // ignore
        }
        reject(new Error("Timed out connecting to the game relay service. Check your connection and try again."));
      }, 9000);

      client.once("connect", () => {
        client.subscribe(topic, { qos: 1 }, (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err) {
            try {
              client.end(true);
            } catch {
              // ignore
            }
            reject(new Error("Could not subscribe to the game room channel."));
            return;
          }
          resolve();
        });
      });

      client.once("error", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          client.end(true);
        } catch {
          // ignore
        }
        reject(new Error("Could not connect to the game relay service. Check your internet connection and try again."));
      });
    });

    if (this.destroyed) {
      client.end(true);
      return;
    }

    this.client = client;

    client.on("connect", () => {
      if (this.destroyed) return;
      client.subscribe(topic, { qos: 1 }, () => {});
    });

    client.on("message", (_t, buf) => {
      if (this.destroyed) return;
      const raw = parseJsonPayload(buf);
      if (!isObjectRecord(raw) || typeof raw.clientId !== "string" || !isObjectRecord(raw.msg)) return;
      this.handleGuestEnvelope(raw as unknown as GuestEnvelope);
    });

    if (!this.unloadHandler && typeof window !== "undefined") {
      this.unloadHandler = () => {
        try {
          this.client?.end(true);
        } catch {
          // ignore
        }
      };
      window.addEventListener("pagehide", this.unloadHandler);
    }

    if (!this.keepAliveHandler && typeof window !== "undefined") {
      this.keepAliveHandler = () => {
        if (this.destroyed || !this.client) return;
        if (!this.client.connected) {
          try {
            this.client.reconnect();
          } catch {
            // ignore
          }
        }
      };
      window.addEventListener("online", this.keepAliveHandler);
      document.addEventListener("visibilitychange", this.keepAliveHandler);
    }
  }

  private handleGuestEnvelope({ clientId, msg }: GuestEnvelope) {
    if (msg.kind === "rpc" && typeof msg.reqId === "string" && typeof msg.event === "string") {
      this.connectedGuests.add(clientId);
      const res = this.executeEvent(clientId, msg.event, msg.payload);
      this.sendToGuest(clientId, { kind: "ack", reqId: msg.reqId, res }, 1);
      return;
    }
    if (msg.kind === "bye") {
      this.handleGuestDisconnect(clientId);
      return;
    }
    if (msg.kind === "reaction") {
      const room = this.room;
      if (!room) return;
      const player = this.findPlayerBySocket(room, clientId);
      const id = optionalString(msg.id, 40);
      if (!player || !id || typeof msg.emoji !== "string" || !REACTIONS.includes(msg.emoji)) return;
      const payload = { id, from: player.playerId, emoji: msg.emoji };
      this.sink.onEvent(EV.reaction, payload);
      this.broadcastGuests(EV.reaction, payload);
      return;
    }
    if (msg.kind === "rtc-signal") {
      this.relaySignal(clientId, msg.signal);
      return;
    }
    if (msg.kind === "voice-state") {
      this.updateVoiceState(clientId, msg.state);
    }
  }

  private handleGuestDisconnect(clientId: string) {
    this.connectedGuests.delete(clientId);
    this.updateOpenPeers();
    const room = this.room;
    if (!room || this.destroyed) return;
    const player = this.findPlayerBySocket(room, clientId);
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
  }

  private executeEvent(senderSocketId: string, event: string, payload: unknown): Ack<{ session?: Session }> {
    const room = this.room;
    if (!room) return { ok: false, error: "This game room is no longer open." };

    try {
      if (event === EV.joinRoom) {
        const { player, kind } = this.rooms.join(payload, senderSocketId);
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
          void this.leaveAsHost();
          return { ok: true };
        }
        const { roomClosed } = this.rooms.leave(room, player);
        this.voiceRoster.delete(player.playerId);
        this.connectedGuests.delete(senderSocketId);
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

      if (event === EV.showFinalResults) {
        this.rooms.showFinalResults(room, player);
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
          this.sendToGuest(
            target.socketId,
            { kind: "event", event: EV.voiceModerated, payload: { muted: payload.muted } },
            1,
          );
        }
        this.broadcastVoiceRoster();
        return { ok: true };
      }

      return { ok: false, error: "Unsupported action." };
    } catch (err) {
      const error = err instanceof GameError ? err.message : "Something went wrong.";
      if (!(err instanceof GameError)) console.error("[host-relay]", err);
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
      } else if (p.socketId && this.connectedGuests.has(p.socketId)) {
        this.sendToGuest(p.socketId, { kind: "event", event: EV.roomState, payload: snap }, 1);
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
    for (const id of this.connectedGuests) {
      if (id !== excludedSocketId) {
        this.sendToGuest(id, { kind: "event", event, payload }, 1);
      }
    }
  }

  private broadcastGuests(event: string, payload: unknown) {
    const room = this.room;
    if (!room || !this.client?.connected) return;
    const msg: EventMessage = { kind: "event", event, payload };
    try {
      this.client.publish(broadcastTopic(room.roomCode), JSON.stringify(msg), {
        qos: event === EV.reaction ? 0 : 1,
        retain: false,
      });
    } catch {
      // ignore
    }
  }

  private sendToGuest(clientId: string, msg: HostToGuestPayload, qos: 0 | 1 = 1) {
    const room = this.room;
    if (!room || !this.client?.connected) return;
    try {
      this.client.publish(guestTopic(room.roomCode, clientId), JSON.stringify(msg), {
        qos,
        retain: false,
      });
    } catch {
      // ignore
    }
  }

  private updateOpenPeers() {
    const room = this.room;
    if (!room) {
      this.sink.onOpenPeers([]);
      return;
    }
    const ids: string[] = [];
    for (const p of room.players.values()) {
      if (p.socketId && p.socketId !== HOST_SOCKET_ID && this.connectedGuests.has(p.socketId)) {
        ids.push(p.playerId);
      }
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
      this.sendToGuest(target.socketId, { kind: "event", event: EV.rtcSignal, payload: forwarded }, 1);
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
}

/* ------------------------------------------------------------------ */
/* Guest client connecting to the host's room over WSS relay          */
/* ------------------------------------------------------------------ */

export class GuestPeerClient {
  private client: MqttClient | null = null;
  private clientId = `ns-g-${newId().replace(/-/g, "").slice(0, 16)}`;
  private pending = new Map<string, { resolve: (res: Ack) => void; timer: ReturnType<typeof setTimeout> }>();
  private destroyed = false;
  private connected = false;
  private roomCode: string | null = null;
  private unloadHandler: (() => void) | null = null;
  private hostPlayerId: string | null = null;

  constructor(private sink: TransportSink) {}

  get isConnected(): boolean {
    return !this.destroyed && this.connected && Boolean(this.client?.connected);
  }

  setHostPlayerId(id: string | null) {
    this.hostPlayerId = id;
    this.syncOpenPeers();
  }

  async joinRoom(payload: {
    roomCode: string;
    playerName: string;
    playerId?: string;
    token?: string;
  }): Promise<Ack<{ session: { roomCode: string; playerId: string; token: string } }>> {
    const code = payload.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) return { ok: false, error: "Enter a room code." };
    this.roomCode = code;

    try {
      await this.connectBroker(code);
    } catch (err) {
      this.destroy();
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not connect to the game relay service. Check your connection and try again.",
      };
    }

    // Retry joinRoom RPC once in case host was mid-reconnect.
    let res = await this.request<{ session: { roomCode: string; playerId: string; token: string } }>(
      EV.joinRoom,
      payload,
      3500,
    );
    if (!res.ok && res.error.includes("didn't respond") && !this.destroyed) {
      await delay(400);
      res = await this.request<{ session: { roomCode: string; playerId: string; token: string } }>(
        EV.joinRoom,
        payload,
        4000,
      );
    }

    if (!res.ok) {
      const errMsg = res.error.includes("didn't respond")
        ? "No game found with that code, or the host isn't connected right now."
        : res.error;
      this.destroy();
      return { ok: false, error: errMsg };
    }

    this.connected = true;
    this.sink.onConnect();
    this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
    this.syncOpenPeers();
    return res;
  }

  async connectExisting(roomCode: string): Promise<void> {
    const code = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    this.roomCode = code;
    if (this.isConnected) {
      this.sink.onConnect();
      return;
    }

    try {
      await this.connectBroker(code);
      this.connected = true;
      this.sink.onConnect();
      this.sink.onEvent(EV.rtcConfig, { iceServers: getIceServers() });
      this.syncOpenPeers();
    } catch (err) {
      this.sink.onConnectError();
      throw err instanceof Error ? err : new Error("Could not connect to host.");
    }
  }

  async request<T = object>(event: string, payload?: unknown, timeoutMs = 8000): Promise<Ack<T>> {
    if (!this.client?.connected || !this.roomCode) {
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

      this.sendToHost({ kind: "rpc", reqId, event, payload }, 1);
    });
  }

  sendReaction(id: string, emoji: string) {
    this.sendToHost({ kind: "reaction", id, emoji }, 0);
  }

  sendSignal(signal: RtcSignal) {
    this.sendToHost({ kind: "rtc-signal", signal }, 1);
  }

  sendVoiceState(state: VoiceParticipantState) {
    this.sendToHost({ kind: "voice-state", state }, 1);
  }

  destroy() {
    this.destroyed = true;
    this.connected = false;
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
    if (this.client) {
      if (this.client.connected && this.roomCode) {
        this.sendToHost({ kind: "bye" }, 0);
      }
      try {
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
  }

  /* ---------------------------------------------------------------- */

  private async connectBroker(roomCode: string): Promise<void> {
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }

    const connect = await loadMqttConnect();
    if (this.destroyed) throw new Error("Disconnected");

    const myTopic = guestTopic(roomCode, this.clientId);
    const allTopic = broadcastTopic(roomCode);

    const client = connect(getBrokerUrl(), {
      clientId: this.clientId,
      clean: true,
      keepalive: 25,
      connectTimeout: 8000,
      reconnectPeriod: 1500,
      protocolVersion: 4,
      will: {
        topic: hostTopic(roomCode),
        payload: JSON.stringify({ clientId: this.clientId, msg: { kind: "bye" } } satisfies GuestEnvelope),
        qos: 1,
        retain: false,
      },
    });
    this.client = client;

    if (!this.unloadHandler && typeof window !== "undefined") {
      this.unloadHandler = () => {
        try {
          if (this.client?.connected && this.roomCode) {
            this.sendToHost({ kind: "bye" }, 0);
          }
          this.client?.end(true);
        } catch {
          // ignore
        }
      };
      window.addEventListener("pagehide", this.unloadHandler);
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          client.end(true);
        } catch {
          // ignore
        }
        reject(new Error("Timed out connecting to the game relay service. Check your connection and try again."));
      }, 9000);

      client.once("connect", () => {
        client.subscribe([myTopic, allTopic], { qos: 1 }, (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err) {
            try {
              client.end(true);
            } catch {
              // ignore
            }
            reject(new Error("Could not join the game room channel."));
            return;
          }
          resolve();
        });
      });

      client.once("error", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          client.end(true);
        } catch {
          // ignore
        }
        reject(new Error("Could not connect to the game relay service. Check your internet connection and try again."));
      });
    });

    if (this.destroyed) {
      client.end(true);
      return;
    }

    client.on("connect", () => {
      if (this.destroyed) return;
      client.subscribe([myTopic, allTopic], { qos: 1 }, () => {
        this.connected = true;
        this.sink.onConnect();
        this.syncOpenPeers();
      });
    });

    client.on("offline", () => {
      if (this.destroyed) return;
      this.connected = false;
      this.sink.onOpenPeers([]);
      this.sink.onDisconnect();
    });

    client.on("close", () => {
      if (this.destroyed) return;
      this.connected = false;
      this.sink.onOpenPeers([]);
      this.sink.onDisconnect();
    });

    client.on("message", (_t, buf) => {
      if (this.destroyed) return;
      const raw = parseJsonPayload(buf);
      if (!isObjectRecord(raw)) return;
      const msg = raw as HostToGuestPayload;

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
        if (msg.event === "host-ready") {
          this.sink.onConnect();
          return;
        }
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
  }

  private sendToHost(msg: GuestToHostPayload, qos: 0 | 1) {
    if (!this.client?.connected || !this.roomCode) return;
    const envelope: GuestEnvelope = { clientId: this.clientId, msg };
    try {
      this.client.publish(hostTopic(this.roomCode), JSON.stringify(envelope), { qos, retain: false });
    } catch {
      // ignore
    }
  }

  private syncOpenPeers() {
    if (this.isConnected && this.hostPlayerId) {
      this.sink.onOpenPeers([this.hostPlayerId]);
    } else {
      this.sink.onOpenPeers([]);
    }
  }
}
