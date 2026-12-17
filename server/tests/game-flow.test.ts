// End-to-end tests for the game server (spec §18 Phase 6), using real
// Socket.IO clients against a server on a random port.
// Run: npm run test:game

import assert from "node:assert/strict";
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { io as connect, type Socket } from "socket.io-client";
import { config } from "../src/config";
import { RoomManager } from "../src/rooms/room.manager";
import { createSocketServer } from "../src/socket/socket.server";
import type { Ack, Session } from "../../src/games/name-sudoku/shared/events";
import type { RoomSnapshot } from "../../src/games/name-sudoku/shared/types";

let http: HttpServer;
let url: string;
const sockets: Socket[] = [];

before(async () => {
  http = createServer();
  createSocketServer(http, new RoomManager(), { ...config, hostGraceMs: 300 });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

after(() => {
  for (const s of sockets) s.disconnect();
  http.closeAllConnections();
  http.close();
});

/* Helpers ------------------------------------------------------------ */

interface Client {
  socket: Socket;
  session: Session;
  /** Latest room-state this client received. */
  snap: () => RoomSnapshot;
  events: { name: string; payload: unknown }[];
  call: <T = object>(event: string, payload?: unknown) => Promise<Ack<T>>;
}

async function client(): Promise<Omit<Client, "session">> {
  const socket = connect(url, { transports: ["websocket"], forceNew: true, reconnection: false });
  sockets.push(socket);
  await new Promise<void>((r, j) => {
    socket.once("connect", () => r());
    socket.once("connect_error", j);
  });
  let latest: RoomSnapshot | null = null;
  const events: Client["events"] = [];
  socket.onAny((name: string, payload: unknown) => {
    events.push({ name, payload });
    if (name === "room-state") latest = payload as RoomSnapshot;
  });
  return {
    socket,
    events,
    snap: () => latest!,
    call: (event, payload) =>
      (payload === undefined ? socket.emitWithAck(event) : socket.emitWithAck(event, payload)) as never,
  };
}

const settle = (ms = 60) => new Promise((r) => setTimeout(r, ms));

async function host(opts: Partial<{ maxPlayers: number; totalRounds: number; letterMode: string; categories: string[] }> = {}) {
  const c = await client();
  const res = await c.call<{ session: Session }>("create-room", {
    gameName: "Friday Friends Game",
    playerName: "Aman",
    maxPlayers: opts.maxPlayers ?? 5,
    totalRounds: opts.totalRounds ?? 2,
    letterMode: opts.letterMode,
    categories: opts.categories,
  });
  assert.ok(res.ok, !res.ok ? res.error : "");
  return { ...c, session: res.session } as Client;
}

async function player(roomCode: string, name: string, reclaim?: Session) {
  const c = await client();
  const res = await c.call<{ session: Session }>("join-room", {
    roomCode,
    playerName: name,
    playerId: reclaim?.playerId,
    token: reclaim?.token,
  });
  assert.ok(res.ok, !res.ok ? res.error : "");
  return { ...c, session: res.session } as Client;
}

const catIds = (c: Client) => c.snap().room.categories.map((x) => x.id);
const sheet = (c: Client, values: string[]) =>
  Object.fromEntries(catIds(c).map((id, i) => [id, values[i] ?? ""]));
const currentRound = (c: Client) => c.snap().room.rounds.at(-1)!;

/* Tests -------------------------------------------------------------- */

describe("rooms and lobby", () => {
  test("create, join with code, unique ids, host-only start, capacity", async () => {
    const aman = await host({ maxPlayers: 3 });
    const code = aman.session.roomCode;
    assert.match(code, /^[A-Z2-9]{6}$/);

    const atal = await player(code, "Atal");
    const siku = await player(code, "Siku");
    await settle();
    const ids = aman.snap().room.players.map((p) => p.playerId);
    assert.equal(new Set(ids).size, 3);
    assert.deepEqual(aman.snap().room.players.map((p) => p.isHost), [true, false, false]);
    // No secrets leak into the public room.
    assert.ok(!JSON.stringify(atal.snap()).includes(aman.session.token));

    const full = await (await client()).call("join-room", { roomCode: code, playerName: "Kittu" });
    assert.deepEqual(full, { ok: false, error: "This room is full." });

    const notHost = await atal.call("start-game", {});
    assert.equal(notHost.ok, false);

    const sameName = await (async () => {
      await siku.call("leave-room");
      return player(code, "Atal");
    })();
    await settle();
    assert.equal(sameName.snap().room.players.find((p) => p.playerId === sameName.session.playerId)?.playerName, "Atal 2");

    assert.ok((await aman.call("start-game", {})).ok);
    const late = await (await client()).call("join-room", { roomCode: code, playerName: "Anku" });
    assert.equal(late.ok, false, "joining is disabled after the game starts");
  });

  test("rejects invalid payloads", async () => {
    const c = await client();
    for (const bad of [
      { gameName: "", playerName: "A", maxPlayers: 5, totalRounds: 5 },
      { gameName: "G", playerName: "A", maxPlayers: 51, totalRounds: 5 },
      { gameName: "G", playerName: "A", maxPlayers: 5, totalRounds: 0 },
      { gameName: "G", playerName: "A", maxPlayers: "5", totalRounds: 5 },
      "nonsense",
    ]) {
      const res = await c.call("create-room", bad);
      assert.equal(res.ok, false, JSON.stringify(bad));
    }
    assert.equal((await c.call("join-room", { roomCode: "ZZZZZZ", playerName: "X" })).ok, false);
    assert.equal((await c.call("stop-round", { roundId: "x", answers: {} })).ok, false, "non-member");
  });

  test("host can add/remove categories before the game only", async () => {
    const h = await host();
    const p = await player(h.session.roomCode, "Atal");
    assert.ok((await h.call("update-config", { categories: ["Animal Name", "Country", "City"] })).ok);
    await settle();
    assert.deepEqual(p.snap().room.categories.map((c) => c.name), ["Animal Name", "Country", "City"]);
    assert.equal((await p.call("update-config", { categories: ["Food"] })).ok, false, "players can't edit");
    assert.equal((await h.call("update-config", { categories: [] })).ok, false, "needs one category");
    await h.call("start-game", {});
    assert.equal((await h.call("update-config", { categories: ["Food"] })).ok, false, "locked after start");
  });
});

describe("rounds, privacy, STOP and scoring", () => {
  test("PDF example: same letter, private answers, STOP locks, scores", async () => {
    const aman = await host({ totalRounds: 2, letterMode: "manual" });
    const code = aman.session.roomCode;
    const anku = await player(code, "Anku");
    const siku = await player(code, "Siku");
    const atal = await player(code, "Atal");
    const all = [aman, anku, siku, atal];

    assert.ok((await aman.call("start-game", { letter: "M" })).ok);
    await settle();
    for (const c of all) {
      const started = c.events.find((e) => e.name === "round-started")?.payload as { alphabet: string };
      assert.equal(started.alphabet, "M", "everyone receives the same alphabet");
    }

    const answers = {
      aman: ["Monkey", "Money Heist", "Mango", "Mumbai"],
      anku: ["Mouse", "Mohabbatein", "Medlar", "Maharashtra"],
      siku: ["monkey ", "money-heist", "Mayapple", "Manipur"],
      atal: ["Muse", "MONEY HEIST", "Mayapple", ""],
    };
    const roundId = currentRound(aman).roundId;
    await anku.call("submit-answer", { roundId, answers: sheet(anku, answers.anku) });
    await siku.call("submit-answer", { roundId, answers: sheet(siku, answers.siku) });
    await atal.call("submit-answer", { roundId, answers: sheet(atal, answers.atal) });
    await settle();

    // Privacy: during the round nobody receives anyone else's answers.
    const leakCheck = JSON.stringify(aman.events) + JSON.stringify(siku.events);
    assert.ok(!leakCheck.includes("Mohabbatein"), "Anku's answer must not be broadcast");
    assert.equal(currentRound(siku).playerAnswers, null);

    // Atal's sheet isn't complete, so he can't press STOP.
    const early = await atal.call("stop-round", { roundId, answers: sheet(atal, answers.atal) });
    assert.equal(early.ok, false);

    // Aman and Siku press STOP at the same moment: exactly one wins.
    const [a, s] = await Promise.all([
      aman.call("stop-round", { roundId, answers: sheet(aman, answers.aman) }),
      siku.call("stop-round", { roundId, answers: sheet(siku, answers.siku) }),
    ]);
    assert.equal([a, s].filter((r) => r.ok).length, 1, "only the first STOP counts");
    await settle();

    // Locked: later edits are rejected.
    const lateEdit = await atal.call("submit-answer", { roundId, answers: sheet(atal, ["Mole", "M", "M", "Mysore"]) });
    assert.equal(lateEdit.ok, false, "answers are not accepted after STOP");

    for (const c of all) {
      const names = c.events.map((e) => e.name);
      for (const ev of ["round-locked", "reveal-answers", "scores-calculated"]) assert.ok(names.includes(ev), ev);
    }

    const round = currentRound(atal);
    assert.equal(round.status, "scored");
    assert.equal(round.playerAnswers![anku.session.playerId][catIds(anku)[1]], "Mohabbatein", "revealed to all");

    const totals = Object.fromEntries(
      round.playerScores!.map((s) => [atal.snap().room.players.find((p) => p.playerId === s.playerId)!.playerName, s.totalScore]),
    );
    // Animal: Monkey x2 (5, 5), Mouse 10, Muse 10. Movie: Money Heist x3 (5),
    // Mohabbatein 10. Fruits: Mango 10, Medlar 10, Mayapple x2 (5). Place:
    // Mumbai, Maharashtra, Manipur 10 each; Atal empty 0.
    assert.deepEqual(totals, { Aman: 30, Anku: 40, Siku: 25, Atal: 20 });

    // Answer correction: "Muse" is not an animal (any player can correct).
    const animal = catIds(aman)[0];
    assert.ok((await anku.call("override-answer", { roundId, playerId: atal.session.playerId, categoryId: animal, valid: false })).ok);
    await settle();
    const corrected = currentRound(aman).playerScores!.find((x) => x.playerId === atal.session.playerId)!;
    assert.equal(corrected.categoryScores[animal].verdict, "invalid");
    assert.equal(corrected.totalScore, 10);

    // Round 2 with a wrong-letter answer; scores accumulate; game completes.
    assert.equal((await aman.call("next-round", { letter: "M" })).ok, false, "letters don't repeat");
    assert.ok((await aman.call("next-round", { letter: "B" })).ok);
    await settle();
    const r2 = currentRound(aman).roundId;
    const ok = await anku.call("stop-round", { roundId: r2, answers: sheet(anku, ["Bear", "Batman", "Banana", "Paris"]) });
    assert.ok(ok.ok);
    await settle();
    const finalSnap = aman.snap();
    assert.equal(finalSnap.room.status, "finished");
    const ankuScore = currentRound(aman).playerScores!.find((x) => x.playerId === anku.session.playerId)!;
    assert.equal(ankuScore.totalScore, 30, "Paris doesn't start with B -> 0");
    assert.equal(finalSnap.room.players.find((p) => p.playerName === "Anku")!.totalScore, 70);
    const completed = aman.events.find((e) => e.name === "game-completed")?.payload as { winners: string[] };
    assert.deepEqual(completed.winners, [anku.session.playerId]);
    assert.equal((await aman.call("next-round", {})).ok, false, "no rounds left");

    // Play again: back to the lobby with scores reset.
    assert.ok((await aman.call("play-again")).ok);
    await settle();
    assert.equal(atal.snap().room.status, "lobby");
    assert.ok(atal.snap().room.players.every((p) => p.totalScore === 0));
  });

  test("turn letter mode: each player picks the letter in join order", async () => {
    const aman = await host({ totalRounds: 4, letterMode: "turn" });
    const code = aman.session.roomCode;
    const atal = await player(code, "Atal");
    const siku = await player(code, "Siku");
    await settle();

    // Round 1: Host picks.
    assert.ok((await aman.call("start-game", { letter: "A" })).ok);
    await settle();
    assert.equal(currentRound(siku).alphabet, "A");

    const r1 = currentRound(aman).roundId;
    assert.ok((await aman.call("stop-round", { roundId: r1, answers: sheet(aman, ["Ant", "Avatar", "Apple", "Agra"]) })).ok);
    await settle();

    // Round 2: Player 2 (Atal) picks; Player 3 (Siku) cannot pick out of turn.
    assert.equal((await siku.call("next-round", { letter: "B" })).ok, false);
    assert.ok((await atal.call("next-round", { letter: "B" })).ok);
    await settle();
    assert.equal(currentRound(aman).alphabet, "B");

    const r2 = currentRound(atal).roundId;
    assert.ok((await atal.call("stop-round", { roundId: r2, answers: sheet(atal, ["Bear", "Batman", "Banana", "Berlin"]) })).ok);
    await settle();

    // Round 3: Player 3 (Siku) picks.
    assert.equal((await atal.call("next-round", { letter: "C" })).ok, false);
    assert.ok((await siku.call("next-round", { letter: "C" })).ok);
    await settle();
    assert.equal(currentRound(aman).alphabet, "C");

    const r3 = currentRound(siku).roundId;
    assert.ok((await siku.call("stop-round", { roundId: r3, answers: sheet(siku, ["Cat", "Coco", "Cherry", "Cairo"]) })).ok);
    await settle();

    // Round 4: wraps around to Host (Aman).
    assert.ok((await aman.call("next-round", { letter: "D" })).ok);
    await settle();
    assert.equal(currentRound(atal).alphabet, "D");
  });

  test("50% override gives 5 pts and show-final-results syncs all players", async () => {
    const aman = await host({ totalRounds: 1, letterMode: "manual" });
    const atal = await player(aman.session.roomCode, "Atal");
    await settle();

    assert.ok((await aman.call("start-game", { letter: "M" })).ok);
    await settle();

    const roundId = currentRound(aman).roundId;
    const movie = catIds(aman)[1];
    await aman.call("submit-answer", { roundId, answers: sheet(aman, ["Monkey", "Man", "Mango", "Mumbai"]) });
    assert.ok((await atal.call("stop-round", { roundId, answers: sheet(atal, ["Moose", "Mann", "Melon", "Madrid"]) })).ok);
    await settle();

    // Initially different spellings ("Man" vs "Mann") score 10 each -> 40 total each.
    assert.equal(currentRound(aman).playerScores!.find((s) => s.playerId === aman.session.playerId)!.totalScore, 40);
    assert.equal(currentRound(aman).playerScores!.find((s) => s.playerId === atal.session.playerId)!.totalScore, 40);

    // Mark both as 50/50 ("duplicate") -> Movie drops from 10 to 5 points each (total 35).
    assert.ok((await atal.call("override-answer", { roundId, playerId: aman.session.playerId, categoryId: movie, valid: "duplicate" })).ok);
    assert.ok((await aman.call("override-answer", { roundId, playerId: atal.session.playerId, categoryId: movie, valid: "duplicate" })).ok);
    await settle();

    const sAman = currentRound(aman).playerScores!.find((s) => s.playerId === aman.session.playerId)!;
    const sAtal = currentRound(aman).playerScores!.find((s) => s.playerId === atal.session.playerId)!;
    assert.equal(sAman.categoryScores[movie].verdict, "duplicate");
    assert.equal(sAman.categoryScores[movie].points, 5);
    assert.equal(sAman.totalScore, 35);
    assert.equal(sAtal.categoryScores[movie].verdict, "duplicate");
    assert.equal(sAtal.categoryScores[movie].points, 5);
    assert.equal(sAtal.totalScore, 35);

    // Any player clicking "See final results" moves every player's room snapshot to finalResultsOpen.
    assert.equal(aman.snap().room.finalResultsOpen, false);
    assert.ok((await atal.call("show-final-results")).ok);
    await settle();
    assert.equal(aman.snap().room.finalResultsOpen, true);
    assert.equal(atal.snap().room.finalResultsOpen, true);

    assert.ok((await aman.call("play-again")).ok);
    await settle();
    assert.equal(aman.snap().room.finalResultsOpen, false);
  });
});

describe("disconnects and reconnects", () => {
  test("reconnecting mid-round keeps the seat and answers, no duplicates", async () => {
    const h = await host({ totalRounds: 1 });
    const code = h.session.roomCode;
    const p = await player(code, "Kittu");
    await h.call("start-game", {});
    await settle();
    const roundId = currentRound(p).roundId;
    const letter = currentRound(p).alphabet;
    const mine = sheet(p, [`${letter}a`, `${letter}b`, "", ""]);
    await p.call("submit-answer", { roundId, answers: mine });

    p.socket.disconnect();
    await settle(100);
    assert.equal(h.snap().room.players.find((x) => x.playerName === "Kittu")!.connectionStatus, "disconnected");
    assert.ok(h.events.some((e) => e.name === "player-left"));

    // Wrong token can't hijack the seat (and can't join a started game).
    const hijack = await (await client()).call("join-room", { roomCode: code, playerName: "X", playerId: p.session.playerId, token: "nope" });
    assert.equal(hijack.ok, false);

    const back = await player(code, "Kittu", p.session);
    await settle();
    assert.equal(back.session.playerId, p.session.playerId);
    assert.equal(h.snap().room.players.length, 2, "no duplicate player");
    assert.deepEqual(back.snap().myAnswers, mine, "own answers restored");
    assert.ok(h.events.some((e) => e.name === "player-reconnected"));
  });

  test("host role passes on if the host stays disconnected", async () => {
    const h = await host();
    const p = await player(h.session.roomCode, "Siku");
    h.socket.disconnect();
    await settle(500); // hostGraceMs is 300 in tests
    assert.equal(p.snap().room.hostPlayerId, p.session.playerId);
  });
});

describe("scale", () => {
  test("50 players: all join, all get the same letter, 51st is refused", async () => {
    const h = await host({ maxPlayers: 50, totalRounds: 1 });
    const code = h.session.roomCode;
    const others = await Promise.all(Array.from({ length: 49 }, (_, i) => player(code, `P${i + 1}`)));
    await settle(200);
    assert.equal(h.snap().room.players.length, 50);
    assert.equal((await (await client()).call("join-room", { roomCode: code, playerName: "Extra" })).ok, false);

    await h.call("start-game", {});
    await settle(200);
    const letters = new Set([h, ...others].map((c) => currentRound(c).alphabet));
    assert.equal(letters.size, 1);

    const letter = [...letters][0];
    const roundId = currentRound(h).roundId;
    await Promise.all(others.map((c, i) => c.call("submit-answer", { roundId, answers: sheet(c, [`${letter}${i}`, "", "", ""]) })));
    const stop = await h.call("stop-round", { roundId, answers: sheet(h, [`${letter}x`, `${letter}y`, `${letter}z`, `${letter}w`]) });
    assert.ok(stop.ok);
    await settle(200);
    const scores = currentRound(others[0]).playerScores!;
    assert.equal(scores.length, 50);
    assert.equal(scores.find((s) => s.playerId === h.session.playerId)!.totalScore, 40);
  });
});
