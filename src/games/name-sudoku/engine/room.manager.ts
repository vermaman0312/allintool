import { DEFAULT_CATEGORIES, LIMITS } from "../shared/constants";
import type {
  CreateRoomPayload,
  JoinRoomPayload,
  OverrideAnswerPayload,
  RoundStartPayload,
  SubmitAnswerPayload,
  UpdateConfigPayload,
} from "../shared/events";
import { overrideKey, rankPlayers, scoreRound } from "../shared/scoring";
import { getRoundPicker } from "../shared/turn";
import type {
  AnswerSheet,
  Category,
  GameRoom,
  LetterMode,
  RoomSnapshot,
} from "../shared/types";
import { pickLetter } from "./alphabet";
import { generateRoomCode, newId, newToken } from "./ids";
import { nextHostCandidate, uniquePlayerName } from "./player.utils";
import type { ServerPlayer, ServerRoom, ServerRound } from "./room.types";
import {
  GameError,
  cleanText,
  isObject,
  optionalString,
  requireInt,
  requireLetter,
  requireObject,
  requireText,
} from "./validate";

export { rankPlayers };

/**
 * In-memory game rooms (no database). The manager owns every rule and state
 * transition; the transport layer only validates membership and broadcasts.
 */
export class RoomManager {
  private rooms = new Map<string, ServerRoom>();

  get roomCount() {
    return this.rooms.size;
  }

  get(roomCode: string): ServerRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  /** Restores a previously serialized room (e.g. after host tab reload). */
  restore(room: ServerRoom) {
    this.rooms.set(room.roomCode, room);
  }

  /** Re-keys a room with a fresh code (used if a P2P signaling ID collides). */
  rotateRoomCode(room: ServerRoom): string {
    this.rooms.delete(room.roomCode);
    const nextCode = generateRoomCode((c) => this.rooms.has(c));
    room.roomCode = nextCode;
    this.rooms.set(nextCode, room);
    return nextCode;
  }

  /* ---------------------------------------------------------------- */
  /* Rooms and players                                                 */
  /* ---------------------------------------------------------------- */

  create(raw: unknown, socketId: string): { room: ServerRoom; player: ServerPlayer } {
    const p = requireObject(raw) as Partial<CreateRoomPayload>;
    const gameName = requireText(p.gameName, LIMITS.gameName, "Game name");
    const playerName = requireText(p.playerName, LIMITS.playerName, "Player name");
    const maxPlayers = requireInt(p.maxPlayers, LIMITS.minPlayers, LIMITS.maxPlayers, "Maximum players");
    const totalRounds = requireInt(p.totalRounds, LIMITS.minRounds, LIMITS.maxRounds, "Total rounds");
    const categories = p.categories ? parseCategories(p.categories) : DEFAULT_CATEGORIES.map(toCategory);
    const letterMode = parseLetterMode(p.letterMode) ?? "random";

    const now = Date.now();
    const host = makePlayer(playerName, true, socketId, now);
    const room: ServerRoom = {
      roomId: newId(),
      roomCode: generateRoomCode((c) => this.rooms.has(c)),
      gameName,
      hostPlayerId: host.playerId,
      maxPlayers,
      totalRounds,
      currentRound: 0,
      categories,
      letterMode,
      players: new Map([[host.playerId, host]]),
      status: "lobby",
      finalResultsOpen: false,
      rounds: [],
      createdAt: now,
      emptySince: null,
    };
    this.rooms.set(room.roomCode, room);
    return { room, player: host };
  }

  join(
    raw: unknown,
    socketId: string,
  ): { room: ServerRoom; player: ServerPlayer; kind: "joined" | "reconnected" } {
    const p = requireObject(raw) as Partial<JoinRoomPayload>;
    const code = cleanText(p.roomCode, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) throw new GameError("Enter a room code.");
    const room = this.rooms.get(code);
    if (!room) throw new GameError("No game found with that code. Check it and try again.");

    // Reconnect: the same player id plus its secret token reclaims the seat,
    // so a refresh never creates a duplicate player.
    const playerId = optionalString(p.playerId, 64);
    const token = optionalString(p.token, 128);
    const existing = playerId ? room.players.get(playerId) : undefined;
    if (existing && token && existing.token === token) {
      existing.socketId = socketId;
      existing.connectionStatus = "connected";
      existing.disconnectedAt = null;
      room.emptySince = null;
      return { room, player: existing, kind: "reconnected" };
    }

    const playerName = requireText(p.playerName, LIMITS.playerName, "Player name");
    if (room.status !== "lobby") throw new GameError("This game has already started, so it can't be joined.");
    if (room.players.size >= room.maxPlayers) throw new GameError("This room is full.");

    const player = makePlayer(uniquePlayerName(room, playerName), false, socketId, Date.now());
    room.players.set(player.playerId, player);
    room.emptySince = null;
    return { room, player, kind: "joined" };
  }

  /** Socket dropped: keep the seat so the player can reconnect. */
  disconnect(room: ServerRoom, player: ServerPlayer) {
    player.socketId = null;
    if (player.connectionStatus === "connected") player.connectionStatus = "disconnected";
    player.disconnectedAt = Date.now();
    this.markIfEmpty(room);
  }

  /**
   * Player chose to leave. In the lobby their seat is freed; during a game
   * they stay on the scoreboard but sit out the remaining rounds.
   */
  leave(room: ServerRoom, player: ServerPlayer): { permanent: boolean; roomClosed: boolean } {
    player.socketId = null;
    if (room.status === "lobby") {
      room.players.delete(player.playerId);
    } else {
      player.connectionStatus = "left";
      player.disconnectedAt = Date.now();
    }
    if (room.hostPlayerId === player.playerId) this.transferHost(room);

    const remaining = [...room.players.values()].filter((p) => p.connectionStatus !== "left");
    if (remaining.length === 0) {
      this.rooms.delete(room.roomCode);
      return { permanent: true, roomClosed: true };
    }
    this.markIfEmpty(room);
    return { permanent: true, roomClosed: false };
  }

  /** Hands the host role to the earliest-joined connected player. */
  transferHost(room: ServerRoom): ServerPlayer | undefined {
    const next = nextHostCandidate(room, room.hostPlayerId);
    if (!next) return undefined;
    const old = room.players.get(room.hostPlayerId);
    if (old) old.isHost = false;
    next.isHost = true;
    room.hostPlayerId = next.playerId;
    return next;
  }

  /** Deletes rooms nobody has been connected to for `ttlMs`. */
  sweep(ttlMs: number, now = Date.now()): string[] {
    const removed: string[] = [];
    for (const room of this.rooms.values()) {
      if (room.emptySince !== null && now - room.emptySince > ttlMs) {
        this.rooms.delete(room.roomCode);
        removed.push(room.roomCode);
      }
    }
    return removed;
  }

  /* ---------------------------------------------------------------- */
  /* Configuration and rounds                                          */
  /* ---------------------------------------------------------------- */

  updateConfig(room: ServerRoom, player: ServerPlayer, raw: unknown) {
    this.requireHost(room, player);
    if (room.status !== "lobby") throw new GameError("Settings can only change before the game starts.");
    const p = requireObject(raw) as Partial<UpdateConfigPayload>;
    if (p.categories !== undefined) room.categories = parseCategories(p.categories, room.categories);
    if (p.letterMode !== undefined) {
      const mode = parseLetterMode(p.letterMode);
      if (!mode) throw new GameError("Unknown letter mode.");
      room.letterMode = mode;
    }
  }

  startGame(room: ServerRoom, player: ServerPlayer, raw: unknown): ServerRound {
    this.requireHost(room, player);
    if (room.status !== "lobby") throw new GameError("The game has already started.");
    if (room.categories.length === 0) throw new GameError("Add at least one category.");
    room.status = "playing";
    room.finalResultsOpen = false;
    return this.startRound(room, raw);
  }

  nextRound(room: ServerRoom, player: ServerPlayer, raw: unknown): ServerRound {
    if (room.letterMode === "turn") {
      const picker = getRoundPicker([...room.players.values()], room.currentRound + 1);
      if (player.playerId !== picker?.playerId && player.playerId !== room.hostPlayerId) {
        throw new GameError(`It's ${picker?.playerName ?? "another player"}'s turn to pick the letter.`);
      }
    } else {
      this.requireHost(room, player);
    }
    if (room.status !== "playing") throw new GameError("The game is not in progress.");
    const current = room.rounds.at(-1);
    if (current && current.status !== "scored") throw new GameError("The current round hasn't finished yet.");
    if (room.currentRound >= room.totalRounds) throw new GameError("All rounds have been played.");
    return this.startRound(room, raw);
  }

  private startRound(room: ServerRoom, raw: unknown): ServerRound {
    const p = isObject(raw) ? (raw as RoundStartPayload) : {};
    const used = room.rounds.map((r) => r.alphabet);
    let alphabet: string;
    if ((room.letterMode === "manual" || room.letterMode === "turn") && p.letter !== undefined) {
      alphabet = requireLetter(p.letter);
      if (used.includes(alphabet)) throw new GameError(`${alphabet} was already played in this game.`);
    } else {
      alphabet = pickLetter(used);
    }

    const round: ServerRound = {
      roundId: newId(),
      roundNumber: room.currentRound + 1,
      alphabet,
      status: "active",
      startedAt: Date.now(),
      stoppedAt: null,
      stoppedByPlayerId: null,
      participantIds: [...room.players.values()]
        .filter((pl) => pl.connectionStatus !== "left")
        .map((pl) => pl.playerId),
      playerAnswers: new Map(),
      playerScores: null,
      overrides: {},
    };
    room.rounds.push(round);
    room.currentRound = round.roundNumber;
    return round;
  }

  /** Saves a player's private sheet. Rejected once the round is stopped. */
  submitAnswers(room: ServerRoom, player: ServerPlayer, raw: unknown) {
    const round = this.activeRound(room, raw);
    if (!round.participantIds.includes(player.playerId)) throw new GameError("You're not playing this round.");
    const answers = parseSheet((raw as SubmitAnswerPayload).answers, room.categories);
    const now = Date.now();
    const stored = round.playerAnswers.get(player.playerId) ?? {};
    for (const category of room.categories) {
      const answer = answers[category.id] ?? "";
      if (stored[category.id]?.answer === answer) continue;
      stored[category.id] = {
        playerId: player.playerId,
        categoryId: category.id,
        answer,
        submittedAt: now,
      };
    }
    round.playerAnswers.set(player.playerId, stored);
  }

  /**
   * STOP: saves the stopper's final sheet, locks the round for everyone and
   * scores it. Only the first STOP counts; later ones find no active round.
   */
  stopRound(room: ServerRoom, player: ServerPlayer, raw: unknown): ServerRound {
    this.submitAnswers(room, player, raw);
    const round = room.rounds.at(-1)!;
    const mine = round.playerAnswers.get(player.playerId) ?? {};
    const complete = room.categories.every((c) => (mine[c.id]?.answer ?? "") !== "");
    if (!complete) throw new GameError("Fill in every category before pressing STOP.");

    round.status = "scored";
    round.stoppedAt = Date.now();
    round.stoppedByPlayerId = player.playerId;
    this.score(room, round);
    if (round.roundNumber >= room.totalRounds) room.status = "finished";
    return round;
  }

  /** Manual correction for a disputed answer (host or player); rescored at once. */
  overrideAnswer(room: ServerRoom, player: ServerPlayer, raw: unknown): ServerRound {
    if (player.connectionStatus === "left") throw new GameError("You're no longer in this game.");
    const p = requireObject(raw) as Partial<OverrideAnswerPayload>;
    const round = room.rounds.find((r) => r.roundId === p.roundId);
    if (!round || round.status !== "scored") throw new GameError("That round can't be changed.");
    if (typeof p.playerId !== "string" || !round.participantIds.includes(p.playerId)) {
      throw new GameError("Unknown player.");
    }
    if (typeof p.categoryId !== "string" || !room.categories.some((c) => c.id === p.categoryId)) {
      throw new GameError("Unknown category.");
    }
    const key = overrideKey(p.playerId, p.categoryId);
    if (p.valid === null) delete round.overrides[key];
    else if (typeof p.valid === "boolean" || p.valid === "duplicate") round.overrides[key] = p.valid;
    else throw new GameError("Invalid correction.");
    this.score(room, round);
    return round;
  }

  /** Anyone still in the finished game can open final results for all players. */
  showFinalResults(room: ServerRoom, player: ServerPlayer) {
    if (player.connectionStatus === "left") throw new GameError("You're no longer in this game.");
    if (room.status !== "finished") throw new GameError("The game hasn't finished yet.");
    room.finalResultsOpen = true;
  }

  /** Host restarts with the same room, players and settings. */
  playAgain(room: ServerRoom, player: ServerPlayer) {
    this.requireHost(room, player);
    if (room.status !== "finished") throw new GameError("The game hasn't finished yet.");
    for (const p of [...room.players.values()]) {
      if (p.connectionStatus === "left") room.players.delete(p.playerId);
      else p.totalScore = 0;
    }
    room.rounds = [];
    room.currentRound = 0;
    room.status = "lobby";
    room.finalResultsOpen = false;
  }

  /* ---------------------------------------------------------------- */
  /* Views                                                             */
  /* ---------------------------------------------------------------- */

  /**
   * What `playerId` is allowed to see. While a round is active, nobody gets
   * anyone else's answers — only their own.
   */
  snapshot(room: ServerRoom, playerId: string): RoomSnapshot {
    const current = room.rounds.at(-1);
    const mine =
      current?.status === "active" ? sheetOf(current, playerId, room.categories) : null;

    const view: GameRoom = {
      roomCode: room.roomCode,
      gameName: room.gameName,
      hostPlayerId: room.hostPlayerId,
      maxPlayers: room.maxPlayers,
      totalRounds: room.totalRounds,
      currentRound: room.currentRound,
      categories: room.categories,
      letterMode: room.letterMode,
      status: room.status,
      finalResultsOpen: Boolean(room.finalResultsOpen),
      createdAt: room.createdAt,
      players: [...room.players.values()].map((p) => ({
        playerId: p.playerId,
        playerName: p.playerName,
        isHost: p.isHost,
        connectionStatus: p.connectionStatus,
        totalScore: p.totalScore,
        joinedAt: p.joinedAt,
      })),
      rounds: room.rounds.map((r) => ({
        roundId: r.roundId,
        roundNumber: r.roundNumber,
        alphabet: r.alphabet,
        status: r.status,
        startedAt: r.startedAt,
        stoppedAt: r.stoppedAt,
        stoppedByPlayerId: r.stoppedByPlayerId,
        participantIds: r.participantIds,
        playerAnswers: r.status === "active" ? null : this.allSheets(room, r),
        playerScores: r.playerScores,
        overrides: r.overrides,
      })),
    };
    return { room: view, me: playerId, myAnswers: mine, serverTime: Date.now() };
  }

  allSheets(room: ServerRoom, round: ServerRound): Record<string, AnswerSheet> {
    return Object.fromEntries(
      round.participantIds.map((id) => [id, sheetOf(round, id, room.categories)]),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Helpers                                                           */
  /* ---------------------------------------------------------------- */

  private score(room: ServerRoom, round: ServerRound) {
    round.playerScores = scoreRound(
      room.categories,
      round.alphabet,
      round.participantIds,
      this.allSheets(room, round),
      round.overrides,
    );
    for (const p of room.players.values()) {
      p.totalScore = room.rounds.reduce(
        (sum, r) => sum + (r.playerScores?.find((s) => s.playerId === p.playerId)?.totalScore ?? 0),
        0,
      );
    }
  }

  private activeRound(room: ServerRoom, raw: unknown): ServerRound {
    const p = requireObject(raw);
    const round = room.rounds.at(-1);
    if (room.status !== "playing" || !round || round.roundId !== p.roundId) {
      throw new GameError("This round is no longer active.");
    }
    if (round.status !== "active") throw new GameError("The round was stopped — answers are locked.");
    return round;
  }

  private requireHost(room: ServerRoom, player: ServerPlayer) {
    if (room.hostPlayerId !== player.playerId) throw new GameError("Only the host can do that.");
  }

  private markIfEmpty(room: ServerRoom) {
    const anyone = [...room.players.values()].some((p) => p.connectionStatus === "connected");
    room.emptySince = anyone ? null : (room.emptySince ?? Date.now());
  }
}

/* ------------------------------------------------------------------ */

function makePlayer(name: string, isHost: boolean, socketId: string, now: number): ServerPlayer {
  return {
    playerId: newId(),
    playerName: name,
    isHost,
    connectionStatus: "connected",
    totalScore: 0,
    joinedAt: now,
    token: newToken(),
    socketId,
    disconnectedAt: null,
  };
}

function toCategory(name: string): Category {
  return { id: newId(), name };
}

/** Validates a category list; keeps ids of categories that already exist. */
function parseCategories(raw: unknown, existing: Category[] = []): Category[] {
  if (!Array.isArray(raw)) throw new GameError("Invalid categories.");
  const seen = new Set<string>();
  const result: Category[] = [];
  for (const item of raw) {
    const name = cleanText(item, LIMITS.category);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    result.push(existing.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? toCategory(name));
  }
  if (result.length === 0) throw new GameError("Add at least one category.");
  if (result.length > LIMITS.maxCategories) {
    throw new GameError(`Use at most ${LIMITS.maxCategories} categories.`);
  }
  return result;
}

function parseLetterMode(v: unknown): LetterMode | undefined {
  return v === "random" || v === "manual" || v === "turn" ? v : undefined;
}

function parseSheet(raw: unknown, categories: Category[]): AnswerSheet {
  if (!isObject(raw)) throw new GameError("Invalid answers.");
  const sheet: AnswerSheet = {};
  for (const c of categories) sheet[c.id] = cleanText(raw[c.id], LIMITS.answer);
  return sheet;
}

function sheetOf(round: ServerRound, playerId: string, categories: Category[]): AnswerSheet {
  const stored = round.playerAnswers.get(playerId) ?? {};
  return Object.fromEntries(categories.map((c) => [c.id, stored[c.id]?.answer ?? ""]));
}
