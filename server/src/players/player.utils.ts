import type { ServerPlayer, ServerRoom } from "../rooms/room.types";

/** Adds " 2", " 3", … when the name is already used in the room. */
export function uniquePlayerName(room: ServerRoom, name: string): string {
  const taken = new Set([...room.players.values()].map((p) => p.playerName.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Earliest-joined connected player other than `exceptId`. */
export function nextHostCandidate(room: ServerRoom, exceptId: string): ServerPlayer | undefined {
  return [...room.players.values()]
    .filter((p) => p.playerId !== exceptId && p.connectionStatus === "connected")
    .sort((a, b) => a.joinedAt - b.joinedAt)[0];
}

export const connectedPlayers = (room: ServerRoom) =>
  [...room.players.values()].filter((p) => p.connectionStatus === "connected");
