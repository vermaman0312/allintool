import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { newId } from "../../src/games/name-sudoku/engine/ids";
import { RoomManager } from "../../src/games/name-sudoku/engine/room.manager";
import { deserializeRoom, serializeRoom } from "../../src/games/name-sudoku/engine/room.types";

describe("browser-safe engine persistence", () => {
  test("newId generates valid v4 UUIDs even when crypto.randomUUID is unavailable", () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis.crypto, "randomUUID");
    try {
      Object.defineProperty(globalThis.crypto, "randomUUID", {
        value: undefined,
        configurable: true,
      });
      const id = newId();
      assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      if (desc) Object.defineProperty(globalThis.crypto, "randomUUID", desc);
    }
  });

  test("serializeRoom and deserializeRoom round-trip players, answers, and scores", () => {
    const rooms = new RoomManager();
    const { room, player: host } = rooms.create(
      { gameName: "Test Game", playerName: "Aman", maxPlayers: 4, totalRounds: 2 },
      "host-local",
    );
    const { player: guest } = rooms.join({ roomCode: room.roomCode, playerName: "Atal" }, "peer-1");
    const round = rooms.startGame(room, host, { letter: "M" });
    const cats = room.categories.map((c) => c.id);
    rooms.submitAnswers(room, guest, {
      roundId: round.roundId,
      answers: Object.fromEntries(cats.map((id, i) => [id, `M${i}`])),
    });

    const restored = deserializeRoom(JSON.parse(JSON.stringify(serializeRoom(room))));
    const rooms2 = new RoomManager();
    rooms2.restore(restored);

    const restoredRoom = rooms2.get(room.roomCode)!;
    assert.equal(restoredRoom.roomCode, room.roomCode);
    assert.equal(restoredRoom.players.size, 2);

    const snap = rooms2.snapshot(restoredRoom, guest.playerId);
    assert.equal(snap.myAnswers![cats[0]], "M0");

    // Rotate room code works cleanly without leaving stale code mapped.
    const oldCode = restoredRoom.roomCode;
    const newCode = rooms2.rotateRoomCode(restoredRoom);
    assert.notEqual(newCode, oldCode);
    assert.equal(rooms2.get(oldCode), undefined);
    assert.equal(rooms2.get(newCode), restoredRoom);
  });
});
