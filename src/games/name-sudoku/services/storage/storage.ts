import {
  deserializeRoom,
  serializeRoom,
  type SerializedRoom,
  type ServerRoom,
} from "../../engine/room.types";
import type { Session } from "../../shared/events";
import type { AnswerSheet, GameRoom, LetterMode } from "../../shared/types";

// LocalStorage persistence (spec §12). Device-only: nothing here is shared
// with other players. Every access is wrapped because storage can be blocked.

const KEY = {
  player: "ns:player",
  sessions: "ns:sessions",
  currentRoom: "ns:current-room",
  config: "ns:config",
  history: "ns:history",
  prefs: "ns:prefs",
  draft: (roundId: string) => `ns:draft:${roundId}`,
  hostRoom: (roomCode: string) => `ns:host-room:${roomCode.toUpperCase()}`,
  tabSession: (roomCode: string) => `ns:tab-session:${roomCode.toUpperCase()}`,
};

const MAX_HISTORY = 15;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/* Player identity -------------------------------------------------- */

export interface LocalPlayer {
  playerName: string;
  /** Id of this device's player in the most recent room. */
  playerId?: string;
}

export const getPlayer = () => read<LocalPlayer>(KEY.player, { playerName: "" });
export const savePlayer = (p: LocalPlayer) => write(KEY.player, p);

/* Room sessions (player id + secret token per room, for reconnects) - */

export function getSession(roomCode: string): Session | null {
  const code = roomCode.toUpperCase();
  try {
    const tabRaw = sessionStorage.getItem(KEY.tabSession(code));
    if (tabRaw) return JSON.parse(tabRaw) as Session;
  } catch {
    // ignore sessionStorage errors
  }
  return read<Record<string, Session>>(KEY.sessions, {})[code] ?? null;
}

export function saveSession(session: Session, playerName: string) {
  try {
    sessionStorage.setItem(KEY.tabSession(session.roomCode), JSON.stringify(session));
  } catch {
    // ignore sessionStorage errors
  }
  const all = read<Record<string, Session>>(KEY.sessions, {});
  all[session.roomCode] = session;
  // Keep the 10 most recent.
  const trimmed = Object.fromEntries(Object.entries(all).slice(-10));
  write(KEY.sessions, trimmed);
  write(KEY.currentRoom, session.roomCode);
  savePlayer({ playerName, playerId: session.playerId });
}

export function forgetSession(roomCode: string) {
  const code = roomCode.toUpperCase();
  try {
    sessionStorage.removeItem(KEY.tabSession(code));
  } catch {
    // ignore
  }
  const all = read<Record<string, Session>>(KEY.sessions, {});
  delete all[code];
  write(KEY.sessions, all);
  if (getCurrentRoom() === code) remove(KEY.currentRoom);
}

export const getCurrentRoom = () => read<string | null>(KEY.currentRoom, null);

/* Last game configuration ------------------------------------------ */

export interface SavedConfig {
  gameName: string;
  maxPlayers: number;
  totalRounds: number;
  categories?: string[];
  letterMode?: LetterMode;
}

export const getConfig = () =>
  read<SavedConfig>(KEY.config, { gameName: "", maxPlayers: 5, totalRounds: 5 });
export const saveConfig = (c: SavedConfig) => write(KEY.config, c);

/* Preferences ------------------------------------------------------ */

export interface Prefs {
  /** Vibrate on round start and STOP (phones that support it). */
  haptics: boolean;
}

export const getPrefs = () => read<Prefs>(KEY.prefs, { haptics: true });
export const savePrefs = (p: Prefs) => write(KEY.prefs, p);

/* Answer drafts (restore after refresh during a round) -------------- */

export const getDraft = (roundId: string) => read<AnswerSheet | null>(KEY.draft(roundId), null);
export const saveDraft = (roundId: string, sheet: AnswerSheet) => write(KEY.draft(roundId), sheet);
export const clearDraft = (roundId: string) => remove(KEY.draft(roundId));

/* Game history ----------------------------------------------------- */

export interface HistoryEntry {
  id: string;
  finishedAt: number;
  me: string;
  room: GameRoom;
}

export const getHistory = () => read<HistoryEntry[]>(KEY.history, []);

export function addHistory(entry: HistoryEntry) {
  const list = getHistory().filter((h) => h.id !== entry.id);
  list.unshift(entry);
  // Drop the oldest games if storage is full.
  for (let n = Math.min(list.length, MAX_HISTORY); n > 0; n--) {
    if (write(KEY.history, list.slice(0, n))) return;
  }
}

export function deleteHistory(id: string) {
  write(KEY.history, getHistory().filter((h) => h.id !== id));
}

export const clearHistory = () => remove(KEY.history);

/* Host room state (survives host tab refresh in P2P mode) ---------- */

export function saveHostRoom(room: ServerRoom): boolean {
  return write(KEY.hostRoom(room.roomCode), serializeRoom(room));
}

export function getHostRoom(roomCode: string): ServerRoom | null {
  const raw = read<SerializedRoom | null>(KEY.hostRoom(roomCode), null);
  if (!raw || typeof raw.roomCode !== "string") return null;
  try {
    return deserializeRoom(raw);
  } catch {
    return null;
  }
}

export function forgetHostRoom(roomCode: string) {
  remove(KEY.hostRoom(roomCode));
}
