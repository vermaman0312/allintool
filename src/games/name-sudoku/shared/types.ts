// Core data models (spec §16) as seen by clients. The server keeps extra
// private fields (player tokens, socket ids) that never leave it.

export type RoomStatus = "lobby" | "playing" | "finished";
export type RoundStatus = "active" | "scored";
export type ConnectionStatus = "connected" | "disconnected" | "left";
export type LetterMode = "random" | "manual" | "turn";

export interface Category {
  id: string;
  name: string;
}

export interface Player {
  playerId: string;
  playerName: string;
  isHost: boolean;
  connectionStatus: ConnectionStatus;
  totalScore: number;
  joinedAt: number;
}

/** answers[categoryId] = text */
export type AnswerSheet = Record<string, string>;

export type AnswerVerdict = "unique" | "duplicate" | "empty" | "invalid";

export interface CategoryScore {
  points: number;
  verdict: AnswerVerdict;
}

export interface RoundScore {
  playerId: string;
  /** categoryScores[categoryId] */
  categoryScores: Record<string, CategoryScore>;
  totalScore: number;
}

export type AnswerOverrideValue = boolean | "duplicate";

/** overrides[`${playerId}:${categoryId}`] = manual verdict override */
export type AnswerOverrides = Record<string, AnswerOverrideValue>;

export interface GameRound {
  roundId: string;
  roundNumber: number;
  alphabet: string;
  status: RoundStatus;
  startedAt: number;
  stoppedAt: number | null;
  stoppedByPlayerId: string | null;
  /** Players taking part (everyone not "left" when the round started). */
  participantIds: string[];
  /** Every player's sheet — null while the round is active (privacy). */
  playerAnswers: Record<string, AnswerSheet> | null;
  playerScores: RoundScore[] | null;
  overrides: AnswerOverrides;
}

export interface GameRoom {
  roomCode: string;
  gameName: string;
  hostPlayerId: string;
  maxPlayers: number;
  totalRounds: number;
  /** 0 before the first round starts. */
  currentRound: number;
  categories: Category[];
  letterMode: LetterMode;
  players: Player[];
  status: RoomStatus;
  finalResultsOpen?: boolean;
  rounds: GameRound[];
  createdAt: number;
}

/** What the server sends each player: the room plus their private data. */
export interface RoomSnapshot {
  room: GameRoom;
  me: string;
  /** This player's own sheet for the active round (only they get it). */
  myAnswers: AnswerSheet | null;
  serverTime: number;
}

export interface RankedPlayer {
  rank: number;
  playerId: string;
  playerName: string;
  total: number;
  roundTotals: number[];
}
