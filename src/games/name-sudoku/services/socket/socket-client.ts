import { io, type Socket } from "socket.io-client";
import {
  EV,
  type Ack,
  type ClientToServerEvents,
  type CreateRoomPayload,
  type JoinRoomPayload,
  type OverrideAnswerPayload,
  type RoundStartPayload,
  type ServerToClientEvents,
  type Session,
  type SubmitAnswerPayload,
  type UpdateConfigPayload,
} from "../../shared/events";

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const DEFAULT_PORT = 4001;
const ACK_TIMEOUT_MS = 8000;

export const OFFLINE_MESSAGE =
  "Can't reach the game server. Make sure it's running (npm run dev starts it), then try again.";

/** NEXT_PUBLIC_GAME_SERVER_URL, or the same host on port 4001. */
export function gameServerUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_GAME_SERVER_URL;
  if (fromEnv) return fromEnv;
  return `${window.location.protocol}//${window.location.hostname}:${DEFAULT_PORT}`;
}

let socket: GameSocket | null = null;
let onCreate: ((s: GameSocket) => void) | null = null;

/** Lets the store attach its listeners once, when the socket is created. */
export function onSocketCreated(fn: (s: GameSocket) => void) {
  onCreate = fn;
  if (socket) fn(socket);
}

export function getSocket(): GameSocket {
  if (!socket) {
    socket = io(gameServerUrl(), {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
    onCreate?.(socket);
  }
  return socket;
}

/** Connects (if needed) and resolves once connected. */
export function ensureConnected(timeoutMs = 6000): Promise<GameSocket> {
  const s = getSocket();
  if (s.connected) return Promise.resolve(s);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(OFFLINE_MESSAGE));
    }, timeoutMs);
    const ok = () => {
      cleanup();
      resolve(s);
    };
    const cleanup = () => {
      clearTimeout(timer);
      s.off("connect", ok);
    };
    s.on("connect", ok);
    s.connect();
  });
}

type Emitter = { emitWithAck(event: string, ...args: unknown[]): Promise<unknown> };

/** Emits an event and waits for the server's reply (or a timeout). */
async function request<T = object>(event: string, ...payload: unknown[]): Promise<Ack<T>> {
  let s: GameSocket;
  try {
    s = await ensureConnected();
  } catch {
    return { ok: false, error: OFFLINE_MESSAGE };
  }
  try {
    const emitter = s.timeout(ACK_TIMEOUT_MS) as unknown as Emitter;
    return (await emitter.emitWithAck(event, ...payload)) as Ack<T>;
  } catch {
    return { ok: false, error: "The game server didn't respond. Check your connection and try again." };
  }
}

/** Client -> server calls that expect a reply. */
export const api = {
  createRoom: (p: CreateRoomPayload) => request<{ session: Session }>(EV.createRoom, p),
  joinRoom: (p: JoinRoomPayload) => request<{ session: Session }>(EV.joinRoom, p),
  leaveRoom: () => request(EV.leaveRoom),
  updateConfig: (p: UpdateConfigPayload) => request(EV.updateConfig, p),
  startGame: (p: RoundStartPayload) => request(EV.startGame, p),
  nextRound: (p: RoundStartPayload) => request(EV.nextRound, p),
  stopRound: (p: SubmitAnswerPayload) => request(EV.stopRound, p),
  overrideAnswer: (p: OverrideAnswerPayload) => request(EV.overrideAnswer, p),
  playAgain: () => request(EV.playAgain),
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
  socket?.disconnect();
}
