import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { Config } from "../config";
import type { RoomManager } from "../rooms/room.manager";
import { registerSocketEvents, type GameServer } from "./socket.events";

export function createSocketServer(httpServer: HttpServer, rooms: RoomManager, config: Config) {
  const io: GameServer = new Server(httpServer, {
    cors: { origin: config.corsOrigins },
    // Reconnects are handled by the client re-joining with its saved player
    // id + token (works after a refresh too), so no connection recovery here.
    pingInterval: 10_000,
    pingTimeout: 8_000,
    maxHttpBufferSize: 64_000,
  });
  registerSocketEvents(io, rooms, config);
  return io;
}
