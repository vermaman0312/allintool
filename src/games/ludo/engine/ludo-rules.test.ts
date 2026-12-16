import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toGlobalTrackIndex } from "./ludo-board";
import {
  applyMove,
  applyRoll,
  chooseBotToken,
  createLudoPlayers,
  createPlayingState,
  getLegalMoves,
  HOME_GOAL_PROGRESS,
} from "./ludo-rules";

describe("ludo rules & AI engine", () => {
  it("requires rolling a 6 to unlock tokens from yard and grants bonus roll", () => {
    const players = createLudoPlayers([
      { id: "p1", name: "Alice", color: "red", control: "human" },
      { id: "p2", name: "Bob", color: "yellow", control: "human" },
    ]);
    let state = createPlayingState({ mode: "local", players });

    // Rolling 3 with all tokens in yard passes turn immediately
    state = applyRoll(state, "p1", 3);
    assert.equal(state.turnIndex, 1);
    assert.equal(state.canRoll, true);

    // Bob rolls 6 -> token 0..3 unlocked
    state = applyRoll(state, "p2", 6);
    assert.equal(state.turnIndex, 1);
    assert.equal(state.canRoll, false);
    assert.deepEqual(state.validMoves, [0, 1, 2, 3]);

    // Bob deploys token 0 to start (progress 0) and retains turn due to 6
    state = applyMove(state, "p2", 0);
    assert.equal(state.players[1].tokens[0], 0);
    assert.equal(state.turnIndex, 1);
    assert.equal(state.canRoll, true);
  });

  it("forfeits turn after three consecutive sixes", () => {
    const players = createLudoPlayers([
      { id: "p1", name: "Alice", color: "red", control: "human" },
      { id: "p2", name: "Bob", color: "yellow", control: "human" },
    ]);
    players[0].tokens[0] = 2;
    let state = createPlayingState({ mode: "local", players });

    state = applyRoll(state, "p1", 6);
    state = applyMove(state, "p1", 0);
    state = applyRoll(state, "p1", 6);
    state = applyMove(state, "p1", 0);
    assert.equal(state.consecutiveSixes, 2);

    // 3rd consecutive 6 forfeits turn cleanly to p2
    state = applyRoll(state, "p1", 6);
    assert.equal(state.turnIndex, 1);
    assert.equal(state.consecutiveSixes, 0);
    assert.equal(state.canRoll, true);
    assert.equal(state.lastEvent?.kind, "three-sixes");
  });

  it("captures opponent tokens on non-safe squares and respects safe star squares", () => {
    const players = createLudoPlayers([
      { id: "p1", name: "Alice", color: "red", control: "human" },
      { id: "p2", name: "Bob", color: "yellow", control: "human" },
    ]);
    // Yellow offset = 26 -> yellow progress 4 = global track 30 (unsafe).
    // Red offset = 0 -> red progress 25 + roll 5 = global 30 (capture!).
    players[0].tokens[0] = 25;
    players[1].tokens[0] = 4;
    let state = createPlayingState({ mode: "local", players });
    assert.equal(toGlobalTrackIndex("yellow", 4), 30);

    state = applyRoll(state, "p1", 5);
    state = applyMove(state, "p1", 0);
    assert.equal(state.players[0].tokens[0], 30);
    assert.equal(state.players[1].tokens[0], -1); // captured back to yard!
    assert.equal(state.turnIndex, 0); // bonus roll for capture!
    assert.equal(state.canRoll, true);

    // Now test safe star square (global index 8): Red progress 8, Yellow progress 34 (26+34 % 52 = 8)
    players[0].tokens[0] = 5;
    players[1].tokens[0] = 34;
    let safeState = createPlayingState({ mode: "local", players });
    safeState = applyRoll(safeState, "p1", 3);
    safeState = applyMove(safeState, "p1", 0);
    assert.equal(safeState.players[0].tokens[0], 8);
    assert.equal(safeState.players[1].tokens[0], 34); // NOT captured on safe star!
    assert.equal(safeState.turnIndex, 1);
  });

  it("completes game when winner finishes all 4 tokens and AI prefers captures/home", () => {
    assert.deepEqual(getLegalMoves([53, 55, -1, 56], 3), [0]);

    const players = createLudoPlayers([
      { id: "p1", name: "Bot", color: "red", control: "bot" },
      { id: "p2", name: "Human", color: "yellow", control: "human" },
    ]);
    players[0].tokens = [HOME_GOAL_PROGRESS, HOME_GOAL_PROGRESS, HOME_GOAL_PROGRESS, 53];
    let state = createPlayingState({ mode: "computer", players });
    state = applyRoll(state, "p1", 3);
    const chosen = chooseBotToken(state);
    assert.equal(chosen, 3);
    state = applyMove(state, "p1", chosen!);
    assert.equal(state.phase, "finished");
    assert.deepEqual(state.winners, ["red", "yellow"]);
  });
});
