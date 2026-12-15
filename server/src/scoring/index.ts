// The server is the only place scores are calculated (clients are never
// trusted with them). The rules live in the shared module so the UI can
// explain them with the exact same logic.
export {
  normalizeAnswer,
  overrideKey,
  rankPlayers,
  roundWinners,
  scoreRound,
} from "../../../src/games/name-sudoku/shared/scoring";
