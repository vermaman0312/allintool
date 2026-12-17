import {
  EV,
  type Ack,
  type ClientToServerEvents,
  type CreateRoomPayload,
  type JoinRoomPayload,
  type OverrideAnswerPayload,
  type RoundStartPayload,
  type RtcSignal,
  type ServerToClientEvents,
  type Session,
  type SetVoiceMutePayload,
  type SubmitAnswerPayload,
  type UpdateConfigPayload,
  type VoiceParticipantState,
} from "../../shared/events";
import { getHostRoom } from "../storage/storage";
import {
  GuestPeerClient,
  HostPeerServer,
  ROOM_CLOSED_EVENT,
  type TransportSink,
} from "../webrtc/peer-room";

export const OFFLINE_MESSAGE =
  "Can't connect to the game room. Make sure the host still has the room open and check your internet connection, then try again.";

type SocketEvents = ServerToClientEvents & {
  connect: () => void;
  disconnect: () => void;
  connect_error: () => void;
  "open-peers": (peerIds: string[]) => void;
  [ROOM_CLOSED_EVENT]: (e: { reason: string }) => void;
};

type GenericHandler = (...args: never[]) => void;

export interface GameSocket {
  readonly connected: boolean;
  on: <K extends keyof SocketEvents>(event: K, fn: SocketEvents[K]) => void;
  off: <K extends keyof SocketEvents>(event: K, fn: SocketEvents[K]) => void;
  emit: <K extends keyof ClientToServerEvents>(
    event: K,
    ...args: Parameters<ClientToServerEvents[K]>
  ) => void;
  connect: () => void;
  disconnect: () => void;
}

let hostServer: HostPeerServer | null = null;
let guestClient: GuestPeerClient | null = null;
let connectPromise: Promise<GameSocket> | null = null;
let pendingTeardownHook: (() => void) | null = null;

/** Registers a callback to cancel any delayed room-exit disconnect timer. */
export function registerPendingDisconnectCanceller(fn: (() => void) | null) {
  pendingTeardownHook = fn;
}

const listeners = new Map<string, Set<GenericHandler>>();

function emitLocal(event: string, ...args: unknown[]) {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of [...set]) (fn as (...a: unknown[]) => void)(...args);
}

const sink: TransportSink = {
  onConnect: () => emitLocal("connect"),
  onDisconnect: () => emitLocal("disconnect"),
  onConnectError: () => emitLocal("connect_error"),
  onEvent: (event, payload) => emitLocal(event, payload),
  onOpenPeers: (peerIds) => emitLocal("open-peers", peerIds),
  onRoomClosed: (reason) => emitLocal(ROOM_CLOSED_EVENT, { reason }),
};

function teardownTransport() {
  pendingTeardownHook?.();
  connectPromise = null;
  if (hostServer) {
    hostServer.destroy();
    hostServer = null;
  }
  if (guestClient) {
    guestClient.destroy();
    guestClient = null;
  }
}

const localSocket: GameSocket = {
  get connected() {
    return (hostServer?.isConnected ?? false) || (guestClient?.isConnected ?? false);
  },
  on(event, fn) {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(fn as GenericHandler);
  },
  off(event, fn) {
    listeners.get(event)?.delete(fn as GenericHandler);
  },
  emit(event, ...args) {
    const rawArgs = args as unknown[];
    const maybeAck = rawArgs.at(-1);
    const ack = typeof maybeAck === "function" ? (maybeAck as (res: Ack) => void) : undefined;
    const payload = ack && rawArgs.length === 1 ? undefined : rawArgs[0];

    if (event === EV.reaction) {
      const r = payload as { id?: string; emoji?: string } | undefined;
      if (r?.id && r?.emoji) {
        if (hostServer) hostServer.sendLocalReaction(r.id, r.emoji);
        else guestClient?.sendReaction(r.id, r.emoji);
      }
      return;
    }

    if (event === EV.rtcSignal) {
      if (hostServer) hostServer.sendLocalSignal(payload);
      else guestClient?.sendSignal(payload as RtcSignal);
      return;
    }

    if (event === EV.voiceState) {
      if (hostServer) hostServer.sendLocalVoiceState(payload);
      else guestClient?.sendVoiceState(payload as VoiceParticipantState);
      return;
    }

    if (hostServer) {
      const res = hostServer.handleLocalCall(event, payload);
      ack?.(res);
      return;
    }

    if (guestClient) {
      void guestClient.request(event, payload).then((res) => ack?.(res));
      return;
    }

    ack?.({ ok: false, error: OFFLINE_MESSAGE });
  },
  connect() {
    void ensureConnected().catch(() => {
      // Errors are delivered via connect_error / reject of ensureConnected.
    });
  },
  disconnect() {
    teardownTransport();
  },
};

let onCreate: ((s: GameSocket) => void) | null = null;
let initialized = false;

/** Lets the store attach its listeners once, when the socket is created. */
export function onSocketCreated(fn: (s: GameSocket) => void) {
  onCreate = fn;
  if (initialized) fn(localSocket);
}

export function getSocket(): GameSocket {
  if (!initialized) {
    initialized = true;
    onCreate?.(localSocket);
  }
  return localSocket;
}

/** Connects (if needed) and resolves once connected. */
export function ensureConnected(): Promise<GameSocket> {
  const s = getSocket();
  if (s.connected) return Promise.resolve(s);
  if (connectPromise) return connectPromise;

  const session = activeSession;
  if (!session) {
    return Promise.reject(new Error(OFFLINE_MESSAGE));
  }

  const savedHost = getHostRoom(session.roomCode);
  if (savedHost && savedHost.hostPlayerId === session.playerId) {
    teardownTransport();
    hostServer = new HostPeerServer(sink);
    hostServer.restore(savedHost);
    return Promise.resolve(s);
  }

  teardownTransport();
  const client = new GuestPeerClient(sink);
  guestClient = client;

  const p = client
    .connectExisting(session.roomCode)
    .then(() => s)
    .finally(() => {
      if (connectPromise === p) connectPromise = null;
    });
  connectPromise = p;
  return p;
}

async function request<T = object>(event: string, payload?: unknown): Promise<Ack<T>> {
  const s = getSocket();
  if (hostServer) {
    return hostServer.handleLocalCall(event, payload) as Ack<T>;
  }
  if (!s.connected) {
    try {
      await ensureConnected();
    } catch {
      return { ok: false, error: OFFLINE_MESSAGE };
    }
  }
  if (hostServer) {
    return (hostServer as HostPeerServer).handleLocalCall(event, payload) as Ack<T>;
  }
  if (guestClient) {
    return guestClient.request<T>(event, payload);
  }
  return { ok: false, error: OFFLINE_MESSAGE };
}

/** Client -> room host calls that expect a reply. */
export const api = {
  createRoom: async (p: CreateRoomPayload): Promise<Ack<{ session: Session }>> => {
    getSocket();
    teardownTransport();
    const server = new HostPeerServer(sink);
    hostServer = server;
    const res = await server.createRoom(p);
    if (!res.ok && hostServer === server) {
      hostServer = null;
    }
    return res;
  },
  joinRoom: async (p: JoinRoomPayload): Promise<Ack<{ session: Session }>> => {
    getSocket();
    teardownTransport();
    const client = new GuestPeerClient(sink);
    guestClient = client;
    const res = await client.joinRoom(p);
    if (!res.ok && guestClient === client) {
      guestClient = null;
    }
    return res;
  },
  leaveRoom: async () => {
    if (hostServer) return hostServer.leaveAsHost();
    return request(EV.leaveRoom);
  },
  updateConfig: (p: UpdateConfigPayload) => request(EV.updateConfig, p),
  startGame: (p: RoundStartPayload) => request(EV.startGame, p),
  nextRound: (p: RoundStartPayload) => request(EV.nextRound, p),
  stopRound: (p: SubmitAnswerPayload) => request(EV.stopRound, p),
  overrideAnswer: (p: OverrideAnswerPayload) => request(EV.overrideAnswer, p),
  showFinalResults: () => request(EV.showFinalResults),
  playAgain: () => request(EV.playAgain),
  setVoiceMute: (p: SetVoiceMutePayload) => request(EV.setVoiceMute, p),
};

/* The room this tab is currently seated in (re-joined after reconnects). */
let activeSession: Session | null = null;
let activeName = "";

export function setActiveSession(session: Session | null, playerName = "") {
  activeSession = session;
  activeName = playerName;
}

export const getActiveSession = () => activeSession;
export const getActiveName = () => activeName;

export function disconnectSocket() {
  activeSession = null;
  teardownTransport();
}
