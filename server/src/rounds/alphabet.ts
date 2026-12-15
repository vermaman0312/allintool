import { ALPHABET, HARD_LETTERS } from "../../../src/games/name-sudoku/shared/constants";
import { pickRandom } from "../utils/ids";

/**
 * Random letter for a new round: avoids letters already played in this game
 * and, while others remain, the hard ones (Q, X, Z).
 */
export function pickLetter(used: string[]): string {
  const unused = ALPHABET.filter((l) => !used.includes(l));
  const easy = unused.filter((l) => !HARD_LETTERS.includes(l));
  return pickRandom(easy.length ? easy : unused.length ? unused : ALPHABET);
}
