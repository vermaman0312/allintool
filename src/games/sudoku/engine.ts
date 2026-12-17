export type Difficulty = "easy" | "medium" | "hard" | "expert";

export const DIFFICULTY_CONFIG: Record<
  Difficulty,
  { label: string; targetClues: number; description: string }
> = {
  easy: { label: "Easy", targetClues: 40, description: "40 clues · Relaxed warm-up" },
  medium: { label: "Medium", targetClues: 32, description: "32 clues · Balanced logic" },
  hard: { label: "Hard", targetClues: 26, description: "26 clues · Sharp deduction" },
  expert: { label: "Expert", targetClues: 22, description: "22 clues · Master challenge" },
};

export interface GeneratedPuzzle {
  puzzle: number[]; // length 81, 0 = empty
  solution: number[]; // length 81, 1..9
}

function makeRng(seed?: number): () => number {
  if (seed === undefined) return () => Math.random();
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function rowOf(idx: number): number {
  return Math.floor(idx / 9);
}

export function colOf(idx: number): number {
  return idx % 9;
}

export function boxOf(idx: number): number {
  return Math.floor(rowOf(idx) / 3) * 3 + Math.floor(colOf(idx) / 3);
}

export function arePeers(a: number, b: number): boolean {
  if (a === b) return false;
  return rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b);
}

function canPlace(board: number[], idx: number, val: number): boolean {
  const r = rowOf(idx);
  const c = colOf(idx);
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;

  for (let i = 0; i < 9; i++) {
    if (board[r * 9 + i] === val) return false;
    if (board[i * 9 + c] === val) return false;
    const bIdx = (br + Math.floor(i / 3)) * 9 + (bc + (i % 3));
    if (board[bIdx] === val) return false;
  }
  return true;
}

/** Finds the empty cell with fewest valid candidates (MRV heuristic for fast solving). */
function pickMostConstrainedCell(board: number[]): { idx: number; candidates: number[] } | null {
  let bestIdx = -1;
  let bestCands: number[] = [];

  for (let idx = 0; idx < 81; idx++) {
    if (board[idx] !== 0) continue;
    const cands: number[] = [];
    for (let v = 1; v <= 9; v++) {
      if (canPlace(board, idx, v)) cands.push(v);
    }
    if (cands.length === 0) return { idx, candidates: [] };
    if (bestIdx === -1 || cands.length < bestCands.length) {
      bestIdx = idx;
      bestCands = cands;
      if (cands.length === 1) break;
    }
  }

  return bestIdx === -1 ? null : { idx: bestIdx, candidates: bestCands };
}

/** Counts solutions up to `limit` (pass `2` to check uniqueness quickly). */
export function countSolutions(input: number[], limit = 2): number {
  const board = [...input];
  let count = 0;

  function dfs(): void {
    if (count >= limit) return;
    const next = pickMostConstrainedCell(board);
    if (!next) {
      count++;
      return;
    }
    if (next.candidates.length === 0) return;

    for (const v of next.candidates) {
      board[next.idx] = v;
      dfs();
      board[next.idx] = 0;
      if (count >= limit) return;
    }
  }

  dfs();
  return count;
}

export function generateSolvedBoard(rand: () => number = Math.random): number[] {
  const board = new Array<number>(81).fill(0);

  function fill(): boolean {
    const next = pickMostConstrainedCell(board);
    if (!next) return true;
    if (next.candidates.length === 0) return false;
    const order = shuffle(next.candidates, rand);
    for (const v of order) {
      board[next.idx] = v;
      if (fill()) return true;
      board[next.idx] = 0;
    }
    return false;
  }

  fill();
  return board;
}

/**
 * Generates a complete, uniquely-solvable 9x9 Sudoku puzzle for the chosen difficulty.
 * Pass an optional numeric `seed` for deterministic Daily Challenge puzzles.
 */
export function generateSudoku(difficulty: Difficulty, seed?: number): GeneratedPuzzle {
  const rand = makeRng(seed);
  const solution = generateSolvedBoard(rand);
  const puzzle = [...solution];
  const targetClues = DIFFICULTY_CONFIG[difficulty].targetClues;

  // Dig holes in shuffled order while preserving a unique solution.
  const indices = shuffle(
    Array.from({ length: 81 }, (_, i) => i),
    rand,
  );
  let clues = 81;

  for (const idx of indices) {
    if (clues <= targetClues) break;
    const backup = puzzle[idx];
    puzzle[idx] = 0;
    if (countSolutions(puzzle, 2) !== 1) {
      puzzle[idx] = backup;
    } else {
      clues--;
    }
  }

  return { puzzle, solution };
}

/** Returns numeric YYYYMMDD seed for deterministic Daily Challenge generation on client. */
export function todaySeed(): number {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

/** Returns indices of all cells whose value conflicts with a peer in the same row, column, or 3x3 box. */
export function findConflictIndices(board: number[]): Set<number> {
  const conflicts = new Set<number>();

  for (let i = 0; i < 81; i++) {
    const v = board[i];
    if (v === 0) continue;
    for (let j = i + 1; j < 81; j++) {
      if (board[j] === v && arePeers(i, j)) {
        conflicts.add(i);
        conflicts.add(j);
      }
    }
  }

  return conflicts;
}

/** Computes valid candidate digits (1..9) for an empty cell given the current board. */
export function getCandidates(board: number[], idx: number): number[] {
  if (board[idx] !== 0) return [];
  const out: number[] = [];
  for (let v = 1; v <= 9; v++) {
    if (canPlace(board, idx, v)) out.push(v);
  }
  return out;
}

export function isBoardSolved(board: number[], solution: number[]): boolean {
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 || board[i] !== solution[i]) return false;
  }
  return true;
}

/** Returns `{ index, value }` for a smart hint (selected cell if empty/wrong, otherwise easiest missing cell). */
export function pickHintCell(
  board: number[],
  solution: number[],
  selectedIndex: number | null,
): { index: number; value: number } | null {
  if (
    selectedIndex !== null &&
    selectedIndex >= 0 &&
    selectedIndex < 81 &&
    board[selectedIndex] !== solution[selectedIndex]
  ) {
    return { index: selectedIndex, value: solution[selectedIndex] };
  }

  // Prefer the empty cell with fewest candidates so hints feel logical.
  const mrv = pickMostConstrainedCell(board);
  if (mrv) {
    return { index: mrv.idx, value: solution[mrv.idx] };
  }

  // Otherwise pick the first incorrect cell.
  for (let i = 0; i < 81; i++) {
    if (board[i] !== solution[i]) return { index: i, value: solution[i] };
  }
  return null;
}
