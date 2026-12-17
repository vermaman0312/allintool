import type { AnswerSheet, LetterMode, RoomSnapshot } from "./types";

// Socket.IO event names (spec §11) plus a few supporting ones.
export const EV = {
  // client -> server
  createRoom: "create-room",
  joinRoom: "join-room",
  leaveRoom: "leave-room",
  updateConfig: "update-config",
  startGame: "start-game",
  submitAnswer: "submit-answer",
  stopRound: "stop-round",
  overrideAnswer: "override-answer",
  nextRound: "next-round",
  showFinalResults: "show-final-results",
  playAgain: "play-again",
  // server -> client
  roomState: "room-state",
  playerJoined: "player-joined",
  playerLeft: "player-left",
  playerReconnected: "player-reconnected",
  gameStarted: "game-started",
  roundStarted: "round-started",
  roundLocked: "round-locked",
  revealAnswers: "reveal-answers",
  scoresCalculated: "scores-calculated",
  gameCompleted: "game-completed",
  // both ways
  rtcConfig: "rtc-config",
  rtcSignal: "rtc-signal",
  reaction: "reaction",
  voiceState: "voice-state",
  setVoiceMute: "set-voice-mute",
  voiceModerated: "voice-moderated",
} as const;

export type Ack<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export type AckFn<T = object> = (res: Ack<T>) => void;

export interface Session {
  roomCode: string;
  playerId: string;
  token: string;
}

export interface CreateRoomPayload {
  gameName: string;
  playerName: string;
  maxPlayers: number;
  totalRounds: number;
  categories?: string[];
  letterMode?: LetterMode;
}

export interface JoinRoomPayload {
  roomCode: string;
  playerName: string;
  /** Set when reclaiming a seat after a refresh or disconnect. */
  playerId?: string;
  token?: string;
}

export interface UpdateConfigPayload {
  categories?: string[];
  letterMode?: LetterMode;
}

export interface RoundStartPayload {
  /** Host-picked letter when the room uses manual letters. */
  letter?: string;
}

export interface SubmitAnswerPayload {
  roundId: string;
  answers: AnswerSheet;
}

export interface OverrideAnswerPayload {
  roundId: string;
  playerId: string;
  categoryId: string;
  /** true/false = force valid/invalid, "duplicate" = 50% (5 pts), null = back to automatic. */
  valid: boolean | "duplicate" | null;
}

export interface ReactionMessage {
  id: string;
  from: string;
  emoji: string;
}

export interface VoiceParticipantState {
  joined: boolean;
  muted: boolean;
}

export interface SetVoiceMutePayload {
  playerId: string;
  muted: boolean;
}

export interface VoiceRosterPayload {
  participants: Record<string, VoiceParticipantState>;
}

export interface RtcSignal {
  /** Target (client -> server) or sender (server -> client) player id. */
  peerId: string;
  data:
    | { type: "description"; description: { type: string; sdp?: string } }
    | { type: "candidate"; candidate: unknown };
}

export interface ClientToServerEvents {
  "create-room": (p: CreateRoomPayload, ack: AckFn<{ session: Session }>) => void;
  "join-room": (p: JoinRoomPayload, ack: AckFn<{ session: Session }>) => void;
  "leave-room": (ack?: AckFn) => void;
  "update-config": (p: UpdateConfigPayload, ack: AckFn) => void;
  "start-game": (p: RoundStartPayload, ack: AckFn) => void;
  "submit-answer": (p: SubmitAnswerPayload, ack?: AckFn) => void;
  "stop-round": (p: SubmitAnswerPayload, ack: AckFn) => void;
  "override-answer": (p: OverrideAnswerPayload, ack: AckFn) => void;
  "next-round": (p: RoundStartPayload, ack: AckFn) => void;
  "show-final-results": (ack: AckFn) => void;
  "play-again": (ack: AckFn) => void;
  "rtc-signal": (s: RtcSignal) => void;
  "voice-state": (v: VoiceParticipantState) => void;
  "set-voice-mute": (p: SetVoiceMutePayload, ack: AckFn) => void;
  reaction: (r: { id: string; emoji: string }) => void;
}

export interface ServerToClientEvents {
  "room-state": (s: RoomSnapshot) => void;
  "player-joined": (e: { playerId: string; playerName: string }) => void;
  "player-left": (e: { playerId: string; playerName: string; permanent: boolean }) => void;
  "player-reconnected": (e: { playerId: string; playerName: string }) => void;
  "game-started": (e: { totalRounds: number }) => void;
  "round-started": (e: { roundNumber: number; alphabet: string; startedAt: number }) => void;
  "round-locked": (e: { roundNumber: number; stoppedByPlayerId: string; stoppedAt: number }) => void;
  "reveal-answers": (e: { roundNumber: number; playerAnswers: Record<string, AnswerSheet> }) => void;
  "scores-calculated": (e: { roundNumber: number }) => void;
  "game-completed": (e: { winners: string[] }) => void;
  "rtc-config": (e: { iceServers: { urls: string | string[]; username?: string; credential?: string }[] }) => void;
  "rtc-signal": (s: RtcSignal) => void;
  "voice-state": (v: VoiceRosterPayload) => void;
  "voice-moderated": (e: { muted: boolean }) => void;
  reaction: (r: ReactionMessage) => void;
}
