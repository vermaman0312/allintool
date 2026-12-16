import {
  COLOR_STYLE,
  colorsForCount,
  SAFE_TRACK_INDICES,
  toGlobalTrackIndex,
} from "./ludo-board";
import type { GameMode, LastEvent, LudoColor, LudoGameState, LudoPlayer, SeatControl } from "./ludo-types";

export const HOME_GOAL_PROGRESS = 56;

export interface SeatSetup {
  id: string;
  name: string;
  color?: LudoColor;
  control: SeatControl;
  isHost?: boolean;
}

export function createLudoPlayers(seats: SeatSetup[]): LudoPlayer[] {
  const defaultColors = colorsForCount(seats.length);
  return seats.map((s, i) => ({
    id: s.id,
    name: s.name.trim() || `Player ${i + 1}`,
    color: s.color ?? defaultColors[i],
    control: s.control,
    tokens: [-1, -1, -1, -1],
    finishedOrder: null,
    connected: true,
    isHost: s.isHost,
  }));
}

export function createPlayingState(params: {
  mode: GameMode;
  players: LudoPlayer[];
  roomName?: string;
  roomCode?: string;
  hostId?: string;
  maxPlayers?: number;
}): LudoGameState {
  const first = params.players[0];
  return {
    phase: "playing",
    mode: params.mode,
    roomName: params.roomName,
    roomCode: params.roomCode,
    hostId: params.hostId,
    maxPlayers: params.maxPlayers ?? params.players.length,
    players: params.players,
    turnIndex: 0,
    dice: null,
    diceRolledBy: null,
    consecutiveSixes: 0,
    canRoll: true,
    validMoves: [],
    winners: [],
    lastEvent: first
      ? {
          byPlayerId: first.id,
          kind: "roll",
          text: `${first.name} (${COLOR_STYLE[first.color].label}) rolls first!`,
          at: 0,
        }
      : null,
    turnCount: 1,
  };
}

export function getLegalMoves(tokens: readonly number[], dice: number): number[] {
  const moves: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const pos = tokens[i];
    if (pos === -1) {
      if (dice === 6) moves.push(i);
    } else if (pos + dice <= HOME_GOAL_PROGRESS) {
      moves.push(i);
    }
  }
  return moves;
}

function nextActiveTurnIndex(players: LudoPlayer[], fromIndex: number): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (players[idx].finishedOrder === null) return idx;
  }
  return fromIndex;
}

export function rollDiceValue(): number {
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function applyRoll(
  state: LudoGameState,
  playerId: string,
  forcedRoll?: number,
  now = Date.now(),
): LudoGameState {
  if (state.phase !== "playing" || !state.canRoll) return state;
  const active = state.players[state.turnIndex];
  if (!active || active.id !== playerId || active.finishedOrder !== null) return state;

  const dice = forcedRoll ?? rollDiceValue();
  const sixes = dice === 6 ? state.consecutiveSixes + 1 : 0;

  // Classic 3-consecutive-6s forfeit rule
  if (sixes >= 3) {
    const nextIdx = nextActiveTurnIndex(state.players, state.turnIndex);
    const nextPlayer = state.players[nextIdx];
    return {
      ...state,
      dice,
      diceRolledBy: playerId,
      consecutiveSixes: 0,
      canRoll: true,
      validMoves: [],
      turnIndex: nextIdx,
      turnCount: state.turnCount + 1,
      lastEvent: {
        byPlayerId: playerId,
        kind: "three-sixes",
        text: `${active.name} rolled three 6s in a row — turn passes to ${nextPlayer.name}.`,
        at: now,
      },
    };
  }

  const validMoves = getLegalMoves(active.tokens, dice);
  if (validMoves.length === 0) {
    const nextIdx = nextActiveTurnIndex(state.players, state.turnIndex);
    const nextPlayer = state.players[nextIdx];
    return {
      ...state,
      dice,
      diceRolledBy: playerId,
      consecutiveSixes: 0,
      canRoll: true,
      validMoves: [],
      turnIndex: nextIdx,
      turnCount: state.turnCount + 1,
      lastEvent: {
        byPlayerId: playerId,
        kind: "skip",
        text: `${active.name} rolled ${dice} with no legal moves — ${nextPlayer.name}'s turn.`,
        at: now,
      },
    };
  }

  return {
    ...state,
    dice,
    diceRolledBy: playerId,
    consecutiveSixes: sixes,
    canRoll: false,
    validMoves,
    lastEvent: {
      byPlayerId: playerId,
      kind: "roll",
      text: `${active.name} rolled a ${dice}! Pick a token to move.`,
      at: now,
    },
  };
}

export function applyMove(
  state: LudoGameState,
  playerId: string,
  tokenIndex: number,
  now = Date.now(),
): LudoGameState {
  if (state.phase !== "playing" || state.canRoll || state.dice === null) return state;
  const active = state.players[state.turnIndex];
  if (!active || active.id !== playerId || !state.validMoves.includes(tokenIndex)) return state;

  const dice = state.dice;
  const currentPos = active.tokens[tokenIndex];
  const nextPos = currentPos === -1 ? 0 : currentPos + dice;

  const nextPlayers = state.players.map((p) => ({
    ...p,
    tokens: [...p.tokens] as [number, number, number, number],
  }));

  const mover = nextPlayers[state.turnIndex];
  mover.tokens[tokenIndex] = nextPos;

  // Check capture on shared outer track (non-safe tile only)
  let capturedInfo: { color: LudoColor; tokenIndex: number; victimName: string } | null = null;
  if (nextPos >= 0 && nextPos <= 50) {
    const landingGlobal = toGlobalTrackIndex(mover.color, nextPos)!;
    if (!SAFE_TRACK_INDICES.has(landingGlobal)) {
      for (const other of nextPlayers) {
        if (other.id === mover.id) continue;
        for (let t = 0; t < other.tokens.length; t++) {
          const oppGlobal = toGlobalTrackIndex(other.color, other.tokens[t]);
          if (oppGlobal === landingGlobal) {
            other.tokens[t] = -1;
            capturedInfo = { color: other.color, tokenIndex: t, victimName: other.name };
          }
        }
      }
    }
  }

  const reachedHome = nextPos === HOME_GOAL_PROGRESS;
  const nextWinners = [...state.winners];
  let justWon = false;

  if (mover.tokens.every((pos) => pos === HOME_GOAL_PROGRESS) && mover.finishedOrder === null) {
    mover.finishedOrder = nextWinners.length + 1;
    nextWinners.push(mover.color);
    justWon = true;
  }

  const targetFinishCount = nextPlayers.length <= 2 ? 1 : nextPlayers.length - 1;
  const matchOver = nextWinners.length >= targetFinishCount;

  if (matchOver) {
    // Assign final ranking to remaining unfinished player so scoreboard is complete.
    for (const p of nextPlayers) {
      if (p.finishedOrder === null) {
        p.finishedOrder = nextWinners.length + 1;
        nextWinners.push(p.color);
      }
    }
    return {
      ...state,
      phase: "finished",
      players: nextPlayers,
      winners: nextWinners,
      canRoll: false,
      validMoves: [],
      consecutiveSixes: 0,
      lastEvent: {
        byPlayerId: playerId,
        kind: "win",
        text: `${mover.name} wins the Ludo match!`,
        at: now,
      },
    };
  }

  const bonusRoll = !justWon && (dice === 6 || capturedInfo !== null || reachedHome);
  const nextTurnIndex = bonusRoll ? state.turnIndex : nextActiveTurnIndex(nextPlayers, state.turnIndex);
  const nextPlayer = nextPlayers[nextTurnIndex];

  let kind: LastEvent["kind"] = "move";
  let text = `${mover.name} moved token #${tokenIndex + 1}.`;
  if (capturedInfo) {
    kind = "capture";
    text = `${mover.name} captured ${capturedInfo.victimName}'s ${COLOR_STYLE[capturedInfo.color].label} token! Bonus roll!`;
  } else if (justWon) {
    kind = "home";
    text = `${mover.name} finished all 4 tokens (#${mover.finishedOrder} place)!`;
  } else if (reachedHome) {
    kind = "home";
    text = `${mover.name} reached Home! Bonus roll!`;
  } else if (currentPos === -1) {
    text = `${mover.name} deployed a token onto the track!`;
  }

  if (!capturedInfo && !reachedHome && bonusRoll) {
    text += ` Bonus roll for rolling 6!`;
  } else if (!bonusRoll) {
    text += ` ${nextPlayer.name}'s turn.`;
  }

  return {
    ...state,
    phase: "playing",
    players: nextPlayers,
    winners: nextWinners,
    turnIndex: nextTurnIndex,
    canRoll: true,
    validMoves: [],
    consecutiveSixes: bonusRoll ? state.consecutiveSixes : 0,
    turnCount: bonusRoll ? state.turnCount : state.turnCount + 1,
    lastEvent: {
      byPlayerId: playerId,
      kind,
      text,
      captured: capturedInfo ? { color: capturedInfo.color, tokenIndex: capturedInfo.tokenIndex } : undefined,
      at: now,
    },
  };
}

/** Smart heuristic AI selector for Computer / Bot seats. */
export function chooseBotToken(state: LudoGameState): number | null {
  if (state.phase !== "playing" || state.canRoll || state.dice === null || state.validMoves.length === 0) {
    return null;
  }
  const active = state.players[state.turnIndex];
  const dice = state.dice;
  if (!active) return null;

  let bestToken = state.validMoves[0];
  let bestScore = -Infinity;

  for (const idx of state.validMoves) {
    const cur = active.tokens[idx];
    const next = cur === -1 ? 0 : cur + dice;
    let score = 0;

    if (next === HOME_GOAL_PROGRESS) score += 140;
    if (cur === -1) score += 75;
    if (cur <= 50 && next >= 51) score += 45; // safely enters home stretch

    const curGlobal = toGlobalTrackIndex(active.color, cur);
    const nextGlobal = toGlobalTrackIndex(active.color, next);

    if (nextGlobal !== null) {
      if (SAFE_TRACK_INDICES.has(nextGlobal)) score += 35;
      else {
        // Check capture opportunity
        for (const other of state.players) {
          if (other.id === active.id) continue;
          if (other.tokens.some((t) => toGlobalTrackIndex(other.color, t) === nextGlobal)) {
            score += 110;
          }
        }
      }
    }

    // Slight bonus for escaping danger if currently exposed
    if (curGlobal !== null && !SAFE_TRACK_INDICES.has(curGlobal)) {
      for (const other of state.players) {
        if (other.id === active.id) continue;
        const threatened = other.tokens.some((t) => {
          const og = toGlobalTrackIndex(other.color, t);
          if (og === null) return false;
          const dist = (curGlobal - og + 52) % 52;
          return dist >= 1 && dist <= 6;
        });
        if (threatened) score += 22;
      }
    }

    score += Math.max(0, next) * 0.4;

    if (score > bestScore) {
      bestScore = score;
      bestToken = idx;
    }
  }

  return bestToken;
}
