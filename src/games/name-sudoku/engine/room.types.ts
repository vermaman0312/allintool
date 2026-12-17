import type {
  AnswerOverrides,
  Category,
  LetterMode,
  Player,
  RoomStatus,
  RoundScore,
  RoundStatus,
} from "../shared/types";

/** A player as the room engine stores them: public fields plus private ones. */
export interface ServerPlayer extends Player {
  /** Secret for reclaiming this seat. Never sent to other players. */
  token: string;
  socketId: string | null;
  disconnectedAt: number | null;
}

export interface PlayerAnswer {
  playerId: string;
  categoryId: string;
  answer: string;
  submittedAt: number;
}

export interface ServerRound {
  roundId: string;
  roundNumber: number;
  alphabet: string;
  status: RoundStatus;
  startedAt: number;
  stoppedAt: number | null;
  stoppedByPlayerId: string | null;
  participantIds: string[];
  /** playerAnswers.get(playerId)[categoryId] — private until STOP. */
  playerAnswers: Map<string, Record<string, PlayerAnswer>>;
  playerScores: RoundScore[] | null;
  overrides: AnswerOverrides;
}

export interface ServerRoom {
  roomId: string;
  roomCode: string;
  gameName: string;
  hostPlayerId: string;
  maxPlayers: number;
  totalRounds: number;
  currentRound: number;
  categories: Category[];
  letterMode: LetterMode;
  players: Map<string, ServerPlayer>;
  status: RoomStatus;
  finalResultsOpen?: boolean;
  rounds: ServerRound[];
  createdAt: number;
  /** When the last connected player left; used to clean up idle rooms. */
  emptySince: number | null;
}

export interface SerializedRound extends Omit<ServerRound, "playerAnswers"> {
  playerAnswers: [string, Record<string, PlayerAnswer>][];
}

export interface SerializedRoom extends Omit<ServerRoom, "players" | "rounds"> {
  players: [string, ServerPlayer][];
  rounds: SerializedRound[];
}

export function serializeRoom(room: ServerRoom): SerializedRoom {
  return {
    ...room,
    players: [...room.players.entries()],
    rounds: room.rounds.map((r) => ({
      ...r,
      playerAnswers: [...r.playerAnswers.entries()],
    })),
  };
}

export function deserializeRoom(raw: SerializedRoom): ServerRoom {
  return {
    ...raw,
    finalResultsOpen: Boolean(raw.finalResultsOpen),
    players: new Map(raw.players),
    rounds: raw.rounds.map((r) => ({
      ...r,
      playerAnswers: new Map(r.playerAnswers),
    })),
  };
}
