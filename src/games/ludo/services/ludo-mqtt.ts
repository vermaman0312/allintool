import type { MqttClient } from "mqtt";
import type { RtcSignal } from "@/games/name-sudoku/shared/events";
import { COLOR_STYLE, colorsForCount } from "../engine/ludo-board";
import { applyMove, applyRoll, createLudoPlayers, createPlayingState } from "../engine/ludo-rules";
import type {
  LudoGameState,
  LudoPlayer,
  LudoReaction,
  VoiceParticipant,
  VoiceParticipantsMap,
} from "../engine/ludo-types";

const TOPIC_PREFIX = "allintools/ludo/v1";
const DEFAULT_BROKER_URL = "wss://broker.emqx.io:8084/mqtt";
const MAX_SIGNAL_BYTES = 20_000;

export function makeShortId(prefix = "p"): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

export function makeRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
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
const matchmakingTopic = (count: number) => `${TOPIC_PREFIX}/mm/${count}p`;

export type LudoAck<T = object> = ({ ok: true } & T) | { ok: false; error: string };

type GuestToHostMsg =
  | { kind: "rpc"; reqId: string; clientId: string; event: string; payload?: unknown }
  | { kind: "rtc-signal"; clientId: string; signal: RtcSignal }
  | { kind: "voice-state"; clientId: string; state: VoiceParticipant }
  | { kind: "reaction"; clientId: string; reaction: LudoReaction }
  | { kind: "bye"; clientId: string };

type HostToGuestMsg =
  | { kind: "ack"; reqId: string; res: LudoAck }
  | { kind: "state"; state: LudoGameState; voice: VoiceParticipantsMap }
  | { kind: "rtc-signal"; signal: RtcSignal }
  | { kind: "voice-state"; voice: VoiceParticipantsMap }
  | { kind: "voice-moderated"; muted: boolean }
  | { kind: "reaction"; reaction: LudoReaction }
  | { kind: "room-closed"; reason: string };

function parseJson(buf: Uint8Array | string): unknown {
  try {
    const str = typeof buf === "string" ? buf : new TextDecoder().decode(buf);
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validSignal(raw: unknown): RtcSignal | null {
  if (!isRecord(raw) || typeof raw.peerId !== "string" || !isRecord(raw.data)) return null;
  try {
    if (JSON.stringify(raw.data).length > MAX_SIGNAL_BYTES) return null;
  } catch {
    return null;
  }
  return raw as unknown as RtcSignal;
}

export interface LudoRoomCallbacks {
  onState: (state: LudoGameState, voice: VoiceParticipantsMap) => void;
  onVoice: (voice: VoiceParticipantsMap) => void;
  onSignal: (signal: RtcSignal) => void;
  onVoiceModerated: (muted: boolean) => void;
  onReaction: (reaction: LudoReaction) => void;
  onRoomClosed: (reason: string) => void;
  onConnectionError: (msg: string) => void;
}

export interface LudoRoomConnection {
  role: "host" | "guest";
  roomCode: string;
  selfId: string;
  rollDice: () => Promise<LudoAck>;
  moveToken: (tokenIndex: number) => Promise<LudoAck>;
  startGame: () => Promise<LudoAck>;
  playAgain: () => Promise<LudoAck>;
  setPlayerVoiceMuted: (targetPlayerId: string, muted: boolean) => Promise<LudoAck>;
  publishVoiceState: (state: VoiceParticipant) => void;
  sendRtcSignal: (signal: RtcSignal) => void;
  sendReaction: (emoji: string) => void;
  close: (reason?: string) => void;
}

/**
 * Starts an authoritative Ludo room hosted in the creator's browser over MQTT,
 * relaying moves, game state snapshots, and WebRTC voice signals to guests.
 */
export async function hostLudoRoom(params: {
  roomCode: string;
  roomName: string;
  hostId: string;
  hostName: string;
  maxPlayers: number;
  mode: "friends" | "random";
  autoStart?: boolean;
  callbacks: LudoRoomCallbacks;
}): Promise<LudoRoomConnection> {
  const connect = await loadMqttConnect();
  const code = params.roomCode.toUpperCase();
  const maxPlayers = Math.max(2, Math.min(4, params.maxPlayers));
  const palette = colorsForCount(maxPlayers);

  let state: LudoGameState = {
    phase: "setup",
    mode: params.mode,
    roomName: params.roomName.trim() || "Ludo Room",
    roomCode: code,
    hostId: params.hostId,
    maxPlayers,
    players: createLudoPlayers([
      { id: params.hostId, name: params.hostName, color: palette[0], control: "human", isHost: true },
    ]),
    turnIndex: 0,
    dice: null,
    diceRolledBy: null,
    consecutiveSixes: 0,
    canRoll: true,
    validMoves: [],
    winners: [],
    lastEvent: null,
    turnCount: 0,
  };

  const voice: VoiceParticipantsMap = {};
  const clientByPlayer = new Map<string, string>();
  const playerByClient = new Map<string, string>();
  let closed = false;

  const client: MqttClient = connect(getBrokerUrl(), {
    clientId: `ludo-h-${code}-${Math.random().toString(36).slice(2, 8)}`,
    clean: true,
    reconnectPeriod: 2000,
    connectTimeout: 10_000,
  });

  const publishBroadcast = (msg: HostToGuestMsg) => {
    if (closed || !client.connected) return;
    client.publish(broadcastTopic(code), JSON.stringify(msg), { qos: 0 });
  };

  const publishGuest = (clientId: string, msg: HostToGuestMsg) => {
    if (closed || !client.connected) return;
    client.publish(guestTopic(code, clientId), JSON.stringify(msg), { qos: 0 });
  };

  const emitState = () => {
    params.callbacks.onState(state, { ...voice });
    publishBroadcast({ kind: "state", state, voice: { ...voice } });
  };

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Could not connect to live room server.")), 11_000);
    client.once("connect", () => {
      client.subscribe(hostTopic(code), { qos: 0 }, (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    });
    client.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  client.on("error", () => {
    if (!closed) params.callbacks.onConnectionError("Connection hiccup — reconnecting...");
  });

  client.on("message", (_topic, payload) => {
    if (closed) return;
    const raw = parseJson(payload);
    if (!isRecord(raw) || typeof raw.kind !== "string" || typeof raw.clientId !== "string") return;
    const msg = raw as GuestToHostMsg;

    if (msg.kind === "bye") {
      const pid = playerByClient.get(msg.clientId);
      if (pid) {
        delete voice[pid];
        clientByPlayer.delete(pid);
        playerByClient.delete(msg.clientId);
        if (state.phase === "setup") {
          state = { ...state, players: state.players.filter((p) => p.id !== pid) };
        } else {
          state = {
            ...state,
            players: state.players.map((p) => (p.id === pid ? { ...p, connected: false } : p)),
          };
        }
        emitState();
      }
      return;
    }

    if (msg.kind === "voice-state") {
      const pid = playerByClient.get(msg.clientId);
      if (!pid) return;
      if (msg.state.joined) voice[pid] = { joined: true, muted: Boolean(msg.state.muted) };
      else delete voice[pid];
      params.callbacks.onVoice({ ...voice });
      publishBroadcast({ kind: "voice-state", voice: { ...voice } });
      return;
    }

    if (msg.kind === "rtc-signal") {
      const pid = playerByClient.get(msg.clientId);
      const sig = validSignal(msg.signal);
      if (!pid || !sig) return;
      const targetId = sig.peerId;
      const relayed: RtcSignal = { ...sig, peerId: pid };
      if (targetId === params.hostId) {
        params.callbacks.onSignal(relayed);
      } else {
        const targetClient = clientByPlayer.get(targetId);
        if (targetClient) publishGuest(targetClient, { kind: "rtc-signal", signal: relayed });
      }
      return;
    }

    if (msg.kind === "reaction") {
      params.callbacks.onReaction(msg.reaction);
      publishBroadcast({ kind: "reaction", reaction: msg.reaction });
      return;
    }

    if (msg.kind === "rpc") {
      const reply = (res: LudoAck) => publishGuest(msg.clientId, { kind: "ack", reqId: msg.reqId, res });
      const data = isRecord(msg.payload) ? msg.payload : {};

      if (msg.event === "join") {
        const name = typeof data.playerName === "string" ? data.playerName.trim().slice(0, 24) : "";
        const reqPid = typeof data.playerId === "string" ? data.playerId : makeShortId("g");
        if (!name) return reply({ ok: false, error: "Enter a player name." });

        const existing = state.players.find((p) => p.id === reqPid);
        if (existing) {
          clientByPlayer.set(existing.id, msg.clientId);
          playerByClient.set(msg.clientId, existing.id);
          state = {
            ...state,
            players: state.players.map((p) => (p.id === existing.id ? { ...p, connected: true } : p)),
          };
          reply({ ok: true, playerId: existing.id, state, voice: { ...voice } } as LudoAck);
          emitState();
          return;
        }

        if (state.phase !== "setup") return reply({ ok: false, error: "Match already started." });
        if (state.players.length >= maxPlayers) return reply({ ok: false, error: "This room is full." });

        const used = new Set(state.players.map((p) => p.color));
        const nextColor = palette.find((c) => !used.has(c)) ?? palette[state.players.length % palette.length];
        const newPlayer: LudoPlayer = {
          id: reqPid,
          name,
          color: nextColor,
          control: "human",
          tokens: [-1, -1, -1, -1],
          finishedOrder: null,
          connected: true,
        };
        clientByPlayer.set(newPlayer.id, msg.clientId);
        playerByClient.set(msg.clientId, newPlayer.id);
        state = { ...state, players: [...state.players, newPlayer] };

        // Auto-start random online match as soon as all seats fill
        if (params.autoStart && state.players.length >= maxPlayers) {
          state = createPlayingState({
            mode: params.mode,
            players: state.players,
            roomName: state.roomName,
            roomCode: code,
            hostId: params.hostId,
            maxPlayers,
          });
        }

        reply({ ok: true, playerId: newPlayer.id, state, voice: { ...voice } } as LudoAck);
        emitState();
        return;
      }

      const pid = playerByClient.get(msg.clientId);
      if (!pid) return reply({ ok: false, error: "Not joined in this room." });

      if (msg.event === "roll") {
        const next = applyRoll(state, pid);
        if (next === state) return reply({ ok: false, error: "Not your roll right now." });
        state = next;
        reply({ ok: true });
        emitState();
        return;
      }

      if (msg.event === "move") {
        const idx = typeof data.tokenIndex === "number" ? data.tokenIndex : -1;
        const next = applyMove(state, pid, idx);
        if (next === state) return reply({ ok: false, error: "Invalid token move." });
        state = next;
        reply({ ok: true });
        emitState();
        return;
      }

      reply({ ok: false, error: "Unknown command." });
    }
  });

  // Publish initial state locally
  params.callbacks.onState(state, { ...voice });

  return {
    role: "host",
    roomCode: code,
    selfId: params.hostId,
    async rollDice() {
      const next = applyRoll(state, params.hostId);
      if (next === state) return { ok: false, error: "Wait for your turn." };
      state = next;
      emitState();
      return { ok: true };
    },
    async moveToken(tokenIndex: number) {
      const next = applyMove(state, params.hostId, tokenIndex);
      if (next === state) return { ok: false, error: "Select a highlighted token." };
      state = next;
      emitState();
      return { ok: true };
    },
    async startGame() {
      if (state.phase !== "setup") return { ok: false, error: "Game already started." };
      if (state.players.length < 2) return { ok: false, error: "Need at least 2 players to start." };
      state = createPlayingState({
        mode: params.mode,
        players: state.players,
        roomName: state.roomName,
        roomCode: code,
        hostId: params.hostId,
        maxPlayers,
      });
      emitState();
      return { ok: true };
    },
    async playAgain() {
      const freshPlayers = createLudoPlayers(
        state.players.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          control: p.control,
          isHost: p.isHost,
        })),
      );
      state = createPlayingState({
        mode: params.mode,
        players: freshPlayers,
        roomName: state.roomName,
        roomCode: code,
        hostId: params.hostId,
        maxPlayers,
      });
      emitState();
      return { ok: true };
    },
    async setPlayerVoiceMuted(targetPlayerId: string, muted: boolean) {
      if (targetPlayerId === params.hostId) {
        if (voice[targetPlayerId]?.joined) voice[targetPlayerId].muted = muted;
        params.callbacks.onVoiceModerated(muted);
        params.callbacks.onVoice({ ...voice });
        publishBroadcast({ kind: "voice-state", voice: { ...voice } });
        return { ok: true };
      }
      const targetClient = clientByPlayer.get(targetPlayerId);
      if (!targetClient) return { ok: false, error: "Player is not connected." };
      if (voice[targetPlayerId]?.joined) voice[targetPlayerId].muted = muted;
      publishGuest(targetClient, { kind: "voice-moderated", muted });
      params.callbacks.onVoice({ ...voice });
      publishBroadcast({ kind: "voice-state", voice: { ...voice } });
      return { ok: true };
    },
    publishVoiceState(st: VoiceParticipant) {
      if (st.joined) voice[params.hostId] = { joined: true, muted: st.muted };
      else delete voice[params.hostId];
      params.callbacks.onVoice({ ...voice });
      publishBroadcast({ kind: "voice-state", voice: { ...voice } });
    },
    sendRtcSignal(signal: RtcSignal) {
      const targetClient = clientByPlayer.get(signal.peerId);
      if (!targetClient) return;
      publishGuest(targetClient, { kind: "rtc-signal", signal: { ...signal, peerId: params.hostId } });
    },
    sendReaction(emoji: string) {
      const reaction: LudoReaction = { id: makeShortId("rx"), from: params.hostId, emoji };
      params.callbacks.onReaction(reaction);
      publishBroadcast({ kind: "reaction", reaction });
    },
    close(reason = "The host closed this Ludo room.") {
      if (closed) return;
      if (client.connected) {
        publishBroadcast({ kind: "room-closed", reason });
      }
      closed = true;
      setTimeout(() => client.end(true), 120);
    },
  };
}

/** Connects as a guest to an existing friend or random Ludo room via 6-character code. */
export async function joinLudoRoom(params: {
  roomCode: string;
  playerName: string;
  playerId?: string;
  callbacks: LudoRoomCallbacks;
}): Promise<LudoRoomConnection> {
  const connect = await loadMqttConnect();
  const code = params.roomCode.trim().toUpperCase();
  const selfId = params.playerId ?? makeShortId("g");
  const clientId = makeShortId("c");
  let closed = false;

  const client: MqttClient = connect(getBrokerUrl(), {
    clientId: `ludo-g-${code}-${clientId}`,
    clean: true,
    reconnectPeriod: 2000,
    connectTimeout: 10_000,
  });

  const pending = new Map<string, { resolve: (res: LudoAck) => void; timer: ReturnType<typeof setTimeout> }>();

  const sendToHost = (msg: GuestToHostMsg) => {
    if (closed || !client.connected) return;
    client.publish(hostTopic(code), JSON.stringify(msg), { qos: 0 });
  };

  const rpc = (event: string, payload?: unknown, timeoutMs = 8_000): Promise<LudoAck> =>
    new Promise((resolve) => {
      if (closed || !client.connected) return resolve({ ok: false, error: "Not connected to room." });
      const reqId = makeShortId("rpc");
      const timer = setTimeout(() => {
        pending.delete(reqId);
        resolve({ ok: false, error: "Could not reach the host's room. Make sure the host still has the game open." });
      }, timeoutMs);
      pending.set(reqId, { resolve, timer });
      sendToHost({ kind: "rpc", reqId, clientId, event, payload });
    });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Could not connect to live room server.")), 11_000);
    client.once("connect", () => {
      client.subscribe([broadcastTopic(code), guestTopic(code, clientId)], { qos: 0 }, (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    });
    client.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  client.on("message", (_topic, payload) => {
    if (closed) return;
    const raw = parseJson(payload);
    if (!isRecord(raw) || typeof raw.kind !== "string") return;
    const msg = raw as HostToGuestMsg;

    if (msg.kind === "ack") {
      const entry = pending.get(msg.reqId);
      if (entry) {
        clearTimeout(entry.timer);
        pending.delete(msg.reqId);
        entry.resolve(msg.res);
      }
      return;
    }
    if (msg.kind === "state") {
      params.callbacks.onState(msg.state, msg.voice);
      return;
    }
    if (msg.kind === "voice-state") {
      params.callbacks.onVoice(msg.voice);
      return;
    }
    if (msg.kind === "rtc-signal") {
      const sig = validSignal(msg.signal);
      if (sig) params.callbacks.onSignal(sig);
      return;
    }
    if (msg.kind === "voice-moderated") {
      params.callbacks.onVoiceModerated(Boolean(msg.muted));
      return;
    }
    if (msg.kind === "reaction") {
      params.callbacks.onReaction(msg.reaction);
      return;
    }
    if (msg.kind === "room-closed") {
      closed = true;
      client.end(true);
      params.callbacks.onRoomClosed(msg.reason || "Host left the room.");
    }
  });

  const joinRes = await rpc("join", { playerName: params.playerName, playerId: selfId }, 9_000);
  if (!joinRes.ok) {
    closed = true;
    client.end(true);
    throw new Error(joinRes.error);
  }

  const typed = joinRes as { ok: true; state?: LudoGameState; voice?: VoiceParticipantsMap };
  if (typed.state) params.callbacks.onState(typed.state, typed.voice ?? {});

  return {
    role: "guest",
    roomCode: code,
    selfId,
    rollDice: () => rpc("roll"),
    moveToken: (tokenIndex: number) => rpc("move", { tokenIndex }),
    startGame: async () => ({ ok: false, error: "Only the host can start the game." }),
    playAgain: async () => ({ ok: false, error: "Only the host can restart the match." }),
    setPlayerVoiceMuted: async () => ({ ok: false, error: "Only the host can mute other players." }),
    publishVoiceState(st: VoiceParticipant) {
      sendToHost({ kind: "voice-state", clientId, state: st });
    },
    sendRtcSignal(signal: RtcSignal) {
      sendToHost({ kind: "rtc-signal", clientId, signal });
    },
    sendReaction(emoji: string) {
      sendToHost({
        kind: "reaction",
        clientId,
        reaction: { id: makeShortId("rx"), from: selfId, emoji },
      });
    },
    close() {
      if (closed) return;
      if (client.connected) sendToHost({ kind: "bye", clientId });
      closed = true;
      for (const p of pending.values()) clearTimeout(p.timer);
      pending.clear();
      setTimeout(() => client.end(true), 120);
    },
  };
}

/**
 * Live online matchmaking over MQTT for "Play Online with Random People".
 * Groups active seekers into 2/3/4-player matches and elects one peer to host the Ludo room.
 */
export async function startRandomMatchmaking(params: {
  playerName: string;
  maxPlayers: number;
  onSeekCountChange: (count: number) => void;
  onMatched: (info: { role: "host" | "guest"; roomCode: string; selfId: string }) => void;
  onError: (msg: string) => void;
}): Promise<() => void> {
  const connect = await loadMqttConnect();
  const selfId = makeShortId("mm");
  const topic = matchmakingTopic(params.maxPlayers);
  const seekers = new Map<string, { id: string; name: string; seenAt: number }>();
  let matched = false;
  let stopped = false;

  const client: MqttClient = connect(getBrokerUrl(), {
    clientId: `ludo-mm-${selfId}`,
    clean: true,
    reconnectPeriod: 2000,
    connectTimeout: 10_000,
  });

  const broadcastSeek = () => {
    if (stopped || matched || !client.connected) return;
    seekers.set(selfId, { id: selfId, name: params.playerName, seenAt: Date.now() });
    client.publish(topic, JSON.stringify({ kind: "seek", id: selfId, name: params.playerName, ts: Date.now() }));
  };

  const pruneAndEvaluate = () => {
    if (stopped || matched) return;
    const now = Date.now();
    for (const [id, entry] of seekers) {
      if (now - entry.seenAt > 7500) seekers.delete(id);
    }
    params.onSeekCountChange(Math.max(1, seekers.size));

    if (seekers.size >= params.maxPlayers) {
      const batch = [...seekers.values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, params.maxPlayers);
      if (!batch.some((s) => s.id === selfId)) return;

      if (batch[0].id === selfId) {
        matched = true;
        const roomCode = makeRoomCode();
        // Publish matched room assignment to selected batch
        client.publish(
          topic,
          JSON.stringify({ kind: "matched", roomCode, hostId: selfId, members: batch.map((b) => b.id) }),
        );
        setTimeout(() => {
          stopped = true;
          client.end(true);
          params.onMatched({ role: "host", roomCode, selfId });
        }, 120);
      }
    }
  };

  client.on("connect", () => {
    client.subscribe(topic, { qos: 0 }, (err) => {
      if (err) {
        params.onError("Could not join matchmaking queue.");
        return;
      }
      broadcastSeek();
      pruneAndEvaluate();
    });
  });

  client.on("error", () => {
    if (!stopped) params.onError("Matchmaking connection error.");
  });

  client.on("message", (_t, payload) => {
    if (stopped || matched) return;
    const msg = parseJson(payload);
    if (!isRecord(msg)) return;

    if (msg.kind === "seek" && typeof msg.id === "string" && typeof msg.name === "string") {
      seekers.set(msg.id, { id: msg.id, name: msg.name, seenAt: Date.now() });
      pruneAndEvaluate();
    } else if (msg.kind === "leave" && typeof msg.id === "string") {
      seekers.delete(msg.id);
      pruneAndEvaluate();
    } else if (
      msg.kind === "matched" &&
      typeof msg.roomCode === "string" &&
      Array.isArray(msg.members) &&
      msg.members.includes(selfId) &&
      msg.hostId !== selfId
    ) {
      matched = true;
      const roomCode = msg.roomCode;
      // Delay slightly so elected host establishes its room subscription first.
      setTimeout(() => {
        stopped = true;
        client.end(true);
        params.onMatched({ role: "guest", roomCode, selfId });
      }, 650);
    }
  });

  const interval = setInterval(() => {
    broadcastSeek();
    pruneAndEvaluate();
  }, 1800);

  return () => {
    stopped = true;
    clearInterval(interval);
    if (client.connected && !matched) {
      client.publish(topic, JSON.stringify({ kind: "leave", id: selfId }));
    }
    setTimeout(() => client.end(true), 80);
  };
}

export function getColorLabel(color: LudoPlayer["color"]): string {
  return COLOR_STYLE[color].label;
}
