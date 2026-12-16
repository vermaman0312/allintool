import type { Player } from "./types";

/** Active players eligible to pick a round letter, ordered by join time (host first). */
export function turnOrderPlayers<T extends Pick<Player, "connectionStatus" | "joinedAt">>(
  players: readonly T[],
): T[] {
  return players
    .filter((p) => p.connectionStatus !== "left")
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

/** Returns the player whose turn it is to pick the letter for `roundNumber` (1-based). */
export function getRoundPicker<T extends Pick<Player, "playerId" | "playerName" | "connectionStatus" | "joinedAt">>(
  players: readonly T[],
  roundNumber: number,
): T | null {
  const order = turnOrderPlayers(players);
  if (order.length === 0) return null;
  const idx = (Math.max(1, roundNumber) - 1) % order.length;
  return order[idx];
}
