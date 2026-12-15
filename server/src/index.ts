import { createServer } from "node:http";
import { config } from "./config";
import { RoomManager } from "./rooms/room.manager";
import { createSocketServer } from "./socket/socket.server";

// Name Sudoku game server: Socket.IO rooms + WebRTC signaling, in memory.
// Restarting it ends every active game (accepted for the first version).

const rooms = new RoomManager();

const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
    });
    res.end(JSON.stringify({ ok: true, rooms: rooms.roomCount }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = createSocketServer(httpServer, rooms, config);

httpServer.listen(config.port, config.host, () => {
  console.log(`[game] Name Sudoku server listening on http://${config.host}:${config.port}`);
});

function shutdown() {
  io.close();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
