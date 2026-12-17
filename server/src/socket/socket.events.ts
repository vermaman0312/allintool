import type { Server, Socket } from "socket.io";
import { REACTIONS } from "../../../src/games/name-sudoku/shared/constants";
import {
  EV,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "../../../src/games/name-sudoku/shared/events";
import type { Config } from "../config";
import { createRateLimiter } from "../middleware/rate-limit";
import type { RoomManager } from "../rooms/room.manager";
import type { ServerPlayer, ServerRoom } from "../rooms/room.types";
import { rankPlayers } from "../scoring";
import { GameError, optionalString } from "../utils/validate";
import { parseSignal } from "../webrtc/signaling";

type SocketData = { roomCode?: string; playerId?: string };
export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, object, SocketData>;

const channel = (roomCode: string) => `room:${roomCode}`;

export function registerSocketEvents(io: GameServer, rooms: RoomManager, config: Config) {
  const hostTimers = new Map<string, NodeJS.Timeout>();

  /** Sends every connected player their own view of the room. */
  function broadcastRoom(room: ServerRoom) {
    for (const p of room.players.values()) {
      if (p.socketId) io.to(p.socketId).emit(EV.roomState, rooms.snapshot(room, p.playerId));
    }
  }

  function scheduleHostTransfer(room: ServerRoom, host: ServerPlayer) {
    clearTimeout(hostTimers.get(room.roomCode));
    hostTimers.set(
      room.roomCode,
      setTimeout(() => {
        hostTimers.delete(room.roomCode);
        const current = rooms.get(room.roomCode);
        if (!current || current.hostPlayerId !== host.playerId) return;
        if (host.connectionStatus === "connected") return;
        if (rooms.transferHost(current)) broadcastRoom(current);
      }, config.hostGraceMs),
    );
  }

  /** After a round is stopped: lock, reveal, scores — in that order. */
  function announceRoundEnd(room: ServerRoom) {
    const round = room.rounds.at(-1)!;
    const to = io.to(channel(room.roomCode));
    to.emit(EV.roundLocked, {
      roundNumber: round.roundNumber,
      stoppedByPlayerId: round.stoppedByPlayerId!,
      stoppedAt: round.stoppedAt!,
    });
    to.emit(EV.revealAnswers, {
      roundNumber: round.roundNumber,
      playerAnswers: rooms.allSheets(room, round),
    });
    to.emit(EV.scoresCalculated, { roundNumber: round.roundNumber });
    if (room.status === "finished") {
      const ranked = rankPlayers(rooms.snapshot(room, "").room);
      to.emit(EV.gameCompleted, {
        winners: ranked.filter((r) => r.rank === 1 && r.total > 0).map((r) => r.playerId),
      });
    }
    broadcastRoom(room);
  }

  io.on("connection", (socket: GameSocket) => {
    const allowEvent = createRateLimiter(40, 20);
    const allowReaction = createRateLimiter(6, 2);

    socket.emit(EV.rtcConfig, { iceServers: [...config.iceServers] });

    /** Room + player for this socket, or throws if it isn't a member. */
    function member(): { room: ServerRoom; player: ServerPlayer } {
      const { roomCode, playerId } = socket.data;
      const room = roomCode ? rooms.get(roomCode) : undefined;
      const player = room && playerId ? room.players.get(playerId) : undefined;
      if (!room || !player) throw new GameError("You're not in this game.");
      if (player.socketId !== socket.id) {
        throw new GameError("This game is open in another tab or device.");
      }
      return { room, player };
    }

    /** Wraps a handler: rate limit, validation errors -> ack. */
    function handle<A extends unknown[]>(
      fn: (...args: A) => object | void,
    ): (...args: A) => void {
      return (...args: A) => {
        const maybeAck = args.at(-1);
        const ack = typeof maybeAck === "function" ? (maybeAck as (r: Ack) => void) : undefined;
        if (!allowEvent()) {
          ack?.({ ok: false, error: "Slow down a little." });
          return;
        }
        try {
          const result = fn(...args);
          ack?.({ ok: true, ...(result ?? {}) });
        } catch (err) {
          const error = err instanceof GameError ? err.message : "Something went wrong.";
          if (!(err instanceof GameError)) console.error("[socket]", err);
          ack?.({ ok: false, error });
        }
      };
    }

    function enter(room: ServerRoom, player: ServerPlayer) {
      // One room per socket.
      if (socket.data.roomCode && socket.data.roomCode !== room.roomCode) {
        socket.leave(channel(socket.data.roomCode));
      }
      socket.data = { roomCode: room.roomCode, playerId: player.playerId };
      socket.join(channel(room.roomCode));
      if (room.hostPlayerId === player.playerId) clearTimeout(hostTimers.get(room.roomCode));
    }

    socket.on(
      EV.createRoom,
      handle((payload: unknown) => {
        const { room, player } = rooms.create(payload, socket.id);
        enter(room, player);
        broadcastRoom(room);
        return { session: { roomCode: room.roomCode, playerId: player.playerId, token: player.token } };
      }),
    );

    socket.on(
      EV.joinRoom,
      handle((payload: unknown) => {
        // If this player's seat is held by another socket, that socket loses it.
        const { room, player, kind } = rooms.join(payload, socket.id);
        enter(room, player);
        const event = kind === "joined" ? EV.playerJoined : EV.playerReconnected;
        socket.to(channel(room.roomCode)).emit(event, {
          playerId: player.playerId,
          playerName: player.playerName,
        });
        broadcastRoom(room);
        return { session: { roomCode: room.roomCode, playerId: player.playerId, token: player.token } };
      }),
    );

    socket.on(
      EV.leaveRoom,
      handle(() => {
        const { room, player } = member();
        const { roomClosed } = rooms.leave(room, player);
        socket.leave(channel(room.roomCode));
        socket.data = {};
        if (!roomClosed) {
          io.to(channel(room.roomCode)).emit(EV.playerLeft, {
            playerId: player.playerId,
            playerName: player.playerName,
            permanent: true,
          });
          broadcastRoom(room);
        }
      }),
    );

    socket.on(
      EV.updateConfig,
      handle((payload: unknown) => {
        const { room, player } = member();
        rooms.updateConfig(room, player, payload);
        broadcastRoom(room);
      }),
    );

    socket.on(
      EV.startGame,
      handle((payload: unknown) => {
        const { room, player } = member();
        const round = rooms.startGame(room, player, payload);
        const to = io.to(channel(room.roomCode));
        to.emit(EV.gameStarted, { totalRounds: room.totalRounds });
        to.emit(EV.roundStarted, {
          roundNumber: round.roundNumber,
          alphabet: round.alphabet,
          startedAt: round.startedAt,
        });
        broadcastRoom(room);
      }),
    );

    socket.on(
      EV.nextRound,
      handle((payload: unknown) => {
        const { room, player } = member();
        const round = rooms.nextRound(room, player, payload);
        io.to(channel(room.roomCode)).emit(EV.roundStarted, {
          roundNumber: round.roundNumber,
          alphabet: round.alphabet,
          startedAt: round.startedAt,
        });
        broadcastRoom(room);
      }),
    );

    // Private: stored for this player only; nothing is broadcast.
    socket.on(
      EV.submitAnswer,
      handle((payload: unknown) => {
        const { room, player } = member();
        rooms.submitAnswers(room, player, payload);
      }),
    );

    socket.on(
      EV.stopRound,
      handle((payload: unknown) => {
        const { room, player } = member();
        rooms.stopRound(room, player, payload);
        announceRoundEnd(room);
      }),
    );

    socket.on(
      EV.overrideAnswer,
      handle((payload: unknown) => {
        const { room, player } = member();
        const round = rooms.overrideAnswer(room, player, payload);
        io.to(channel(room.roomCode)).emit(EV.scoresCalculated, { roundNumber: round.roundNumber });
        broadcastRoom(room);
      }),
    );

    socket.on(
      EV.showFinalResults,
      handle(() => {
        const { room, player } = member();
        rooms.showFinalResults(room, player);
        broadcastRoom(room);
      }),
    );

    socket.on(
      EV.playAgain,
      handle(() => {
        const { room, player } = member();
        rooms.playAgain(room, player);
        broadcastRoom(room);
      }),
    );

    // WebRTC signaling relay: offer/answer/ICE between two players in the
    // same room. The data channel carries reactions only.
    socket.on(EV.rtcSignal, (raw: unknown) => {
      if (!allowEvent()) return;
      const signal = parseSignal(raw);
      if (!signal) return;
      try {
        const { room, player } = member();
        const target = room.players.get(signal.peerId);
        if (!target?.socketId || target.playerId === player.playerId) return;
        io.to(target.socketId).emit(EV.rtcSignal, { peerId: player.playerId, data: signal.data });
      } catch {
        // Not a member: drop silently.
      }
    });

    // Fallback path for reactions when a peer-to-peer channel isn't open.
    socket.on(EV.reaction, (raw: unknown) => {
      if (!allowReaction()) return;
      const r = raw as { id?: unknown; emoji?: unknown };
      const id = optionalString(r?.id, 40);
      if (!id || typeof r.emoji !== "string" || !REACTIONS.includes(r.emoji)) return;
      try {
        const { room, player } = member();
        socket.to(channel(room.roomCode)).emit(EV.reaction, { id, from: player.playerId, emoji: r.emoji });
      } catch {
        // Not a member: drop silently.
      }
    });

    socket.on("disconnect", () => {
      const { roomCode, playerId } = socket.data;
      const room = roomCode ? rooms.get(roomCode) : undefined;
      const player = room && playerId ? room.players.get(playerId) : undefined;
      // Ignore if the seat already moved to a newer socket (e.g. a refresh).
      if (!room || !player || player.socketId !== socket.id) return;
      rooms.disconnect(room, player);
      io.to(channel(room.roomCode)).emit(EV.playerLeft, {
        playerId: player.playerId,
        playerName: player.playerName,
        permanent: false,
      });
      if (room.hostPlayerId === player.playerId) scheduleHostTransfer(room, player);
      broadcastRoom(room);
    });
  });

  const sweeper = setInterval(() => {
    for (const code of rooms.sweep(config.emptyRoomTtlMs)) {
      clearTimeout(hostTimers.get(code));
      hostTimers.delete(code);
      console.log(`[rooms] closed idle room ${code}`);
    }
  }, config.sweepIntervalMs);
  sweeper.unref();
}
