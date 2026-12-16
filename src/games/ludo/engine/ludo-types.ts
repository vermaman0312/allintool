export type LudoColor = "red" | "green" | "yellow" | "blue";

export type GameMode = "computer" | "local" | "friends" | "random";

export type SeatControl = "human" | "bot";

export interface LudoPlayer {
  id: string;
  name: string;
  color: LudoColor;
  control: SeatControl;
  /**
   * Token positions:
   * -1 = in yard (locked)
   * 0..50 = shared 52-square outer track (relative to player's color start)
   * 51..55 = player's 5-square home stretch
   * 56 = finished inside center goal
   */
  tokens: [number, number, number, number];
  finishedOrder: number | null;
  connected: boolean;
  isHost?: boolean;
}

export interface LastEvent {
  byPlayerId: string;
  kind: "roll" | "move" | "capture" | "home" | "three-sixes" | "skip" | "win";
  text: string;
  captured?: { color: LudoColor; tokenIndex: number };
  at: number;
}

export interface LudoGameState {
  phase: "setup" | "playing" | "finished";
  mode: GameMode;
  roomName?: string;
  roomCode?: string;
  hostId?: string;
  maxPlayers: number;
  players: LudoPlayer[];
  turnIndex: number;
  dice: number | null;
  diceRolledBy: string | null;
  consecutiveSixes: number;
  canRoll: boolean;
  validMoves: number[];
  winners: LudoColor[];
  lastEvent: LastEvent | null;
  turnCount: number;
}

export interface VoiceParticipant {
  joined: boolean;
  muted: boolean;
}

export type VoiceParticipantsMap = Record<string, VoiceParticipant>;

export interface LudoReaction {
  id: string;
  from: string;
  emoji: string;
}
