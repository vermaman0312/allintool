// Shared by the browser and the game server. Relative imports only (no "@/"),
// so the server can load this file directly.

export const GAME_TITLE = "Name Sudoku";

export const LIMITS = {
  gameName: 40,
  playerName: 24,
  category: 24,
  answer: 40,
  minPlayers: 1,
  maxPlayers: 50,
  minRounds: 1,
  maxRounds: 10,
  maxCategories: 12,
} as const;

export const DEFAULT_CATEGORIES = ["Animal Name", "Movie", "Fruits", "Place"];

export const SUGGESTED_CATEGORIES = [
  "Country",
  "City",
  "River",
  "Celebrity",
  "Food",
  "Vehicle",
  "Profession",
  "Brand",
  "Sport",
  "Flower",
];

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** Letters left out of random picks because few words start with them. */
export const HARD_LETTERS = ["Q", "X", "Z"];

export const POINTS = { unique: 10, duplicate: 5, empty: 0, invalid: 0 } as const;

/** Above this many connected players, reactions go through the server only. */
export const MAX_P2P_PEERS = 8;

export const REACTIONS = ["👏", "😂", "🔥", "😮", "🎉", "👍"];
