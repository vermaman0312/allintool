"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Crown,
  Eraser,
  Eye,
  Grid3x3,
  Lightbulb,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Undo2,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, OptionGroup, Panel, ToolHeader } from "@/tools/shared/ui";
import {
  arePeers,
  DIFFICULTY_CONFIG,
  findConflictIndices,
  generateSudoku,
  getCandidates,
  isBoardSolved,
  pickHintCell,
  todaySeed,
  type Difficulty,
} from "./engine";

const STORAGE_KEY = "allintools:sudoku:state:v1";
const BESTS_KEY = "allintools:sudoku:bests:v1";
const MAX_MISTAKES = 3;

interface HistoryEntry {
  board: number[];
  notes: number[][];
}

interface SudokuGameState {
  difficulty: Difficulty;
  isDaily: boolean;
  clues: number[];
  solution: number[];
  board: number[];
  notes: number[][];
  elapsedSec: number;
  mistakes: number;
  hintsUsed: number;
  mistakeLimitOn: boolean;
  won: boolean;
  failed: boolean;
}

type BestTimes = Partial<Record<Difficulty, number>>;

function formatClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function createFreshState(
  difficulty: Difficulty,
  opts: { daily?: boolean; mistakeLimitOn?: boolean } = {},
): SudokuGameState {
  const seed = opts.daily ? todaySeed() : undefined;
  const { puzzle, solution } = generateSudoku(difficulty, seed);
  return {
    difficulty,
    isDaily: Boolean(opts.daily),
    clues: puzzle,
    solution,
    board: [...puzzle],
    notes: Array.from({ length: 81 }, () => []),
    elapsedSec: 0,
    mistakes: 0,
    hintsUsed: 0,
    mistakeLimitOn: opts.mistakeLimitOn ?? true,
    won: false,
    failed: false,
  };
}

function loadSavedState(): SudokuGameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SudokuGameState;
    if (
      Array.isArray(parsed?.board) &&
      parsed.board.length === 81 &&
      Array.isArray(parsed?.clues) &&
      parsed.clues.length === 81 &&
      Array.isArray(parsed?.solution) &&
      parsed.solution.length === 81 &&
      Array.isArray(parsed?.notes) &&
      parsed.notes.length === 81
    ) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function loadBestTimes(): BestTimes {
  try {
    const raw = localStorage.getItem(BESTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as BestTimes;
  } catch {
    return {};
  }
}

export function SudokuGame() {
  const [game, setGame] = useState<SudokuGameState | null>(null);
  const [bestTimes, setBestTimes] = useState<BestTimes>({});
  const [newBestFor, setNewBestFor] = useState<Difficulty | null>(null);

  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [checkedErrors, setCheckedErrors] = useState<Set<number>>(new Set());
  const [hintedCell, setHintedCell] = useState<number | null>(null);

  const historyRef = useRef(history);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    let active = true;
    const raf = window.requestAnimationFrame(() => {
      if (!active) return;
      const saved = loadSavedState();
      setGame(saved ?? createFreshState("medium"));
      setBestTimes(loadBestTimes());
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!game) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    } catch {
      // ignore quota errors
    }
  }, [game]);

  const gameRunning = Boolean(game && !game.won && !game.failed && !paused);
  useEffect(() => {
    if (!gameRunning) return;
    const id = window.setInterval(() => {
      setGame((prev) => {
        if (!prev || prev.won || prev.failed) return prev;
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameRunning]);

  const startNewGame = useCallback(
    (difficulty: Difficulty, opts: { daily?: boolean } = {}) => {
      const next = createFreshState(difficulty, {
        daily: opts.daily,
        mistakeLimitOn: game?.mistakeLimitOn ?? true,
      });
      setGame(next);
      setHistory([]);
      setSelected(null);
      setPaused(false);
      setNotesMode(false);
      setCheckedErrors(new Set());
      setHintedCell(null);
      setNewBestFor(null);
    },
    [game?.mistakeLimitOn],
  );

  const restartSameBoard = () => {
    if (!game) return;
    setGame({
      ...game,
      board: [...game.clues],
      notes: Array.from({ length: 81 }, () => []),
      elapsedSec: 0,
      mistakes: 0,
      hintsUsed: 0,
      won: false,
      failed: false,
    });
    setHistory([]);
    setSelected(null);
    setPaused(false);
    setCheckedErrors(new Set());
    setHintedCell(null);
    setNewBestFor(null);
  };

  const applyDigit = useCallback(
    (digit: number) => {
      if (!game || paused || game.won || game.failed || selected === null) return;
      if (game.clues[selected] !== 0) return;

      const prevSnapshot: HistoryEntry = {
        board: [...game.board],
        notes: game.notes.map((n) => [...n]),
      };

      if (notesMode) {
        if (game.board[selected] !== 0) return;
        const nextNotes = game.notes.map((n) => [...n]);
        const cur = nextNotes[selected];
        nextNotes[selected] = cur.includes(digit)
          ? cur.filter((d) => d !== digit)
          : [...cur, digit].sort((a, b) => a - b);

        setHistory((h) => [...h.slice(-49), prevSnapshot]);
        setGame({ ...game, notes: nextNotes });
        return;
      }

      if (game.board[selected] === digit) return;

      const nextBoard = [...game.board];
      nextBoard[selected] = digit;
      const nextNotes = game.notes.map((n, idx) => {
        if (idx === selected) return [];
        if (arePeers(selected, idx)) return n.filter((d) => d !== digit);
        return [...n];
      });

      const isWrong = game.solution[selected] !== digit;
      const nextMistakes = isWrong ? game.mistakes + 1 : game.mistakes;
      const failed = Boolean(game.mistakeLimitOn && nextMistakes >= MAX_MISTAKES);
      const won = !failed && isBoardSolved(nextBoard, game.solution);

      setHistory((h) => [...h.slice(-49), prevSnapshot]);
      setCheckedErrors((prev) => {
        const next = new Set(prev);
        if (isWrong && game.mistakeLimitOn) next.add(selected);
        else next.delete(selected);
        return next;
      });
      setHintedCell(null);

      const finalTime = game.elapsedSec;
      setGame({
        ...game,
        board: nextBoard,
        notes: nextNotes,
        mistakes: nextMistakes,
        failed,
        won,
      });

      if (won) {
        setBestTimes((prev) => {
          const existing = prev[game.difficulty];
          if (existing === undefined || finalTime < existing) {
            const updated = { ...prev, [game.difficulty]: finalTime };
            try {
              localStorage.setItem(BESTS_KEY, JSON.stringify(updated));
            } catch {
              // ignore
            }
            setNewBestFor(game.difficulty);
            return updated;
          }
          return prev;
        });
      }
    },
    [game, notesMode, paused, selected],
  );

  const eraseSelected = useCallback(() => {
    if (!game || paused || game.won || game.failed || selected === null) return;
    if (game.clues[selected] !== 0) return;
    if (game.board[selected] === 0 && game.notes[selected].length === 0) return;

    const prevSnapshot: HistoryEntry = {
      board: [...game.board],
      notes: game.notes.map((n) => [...n]),
    };
    const nextBoard = [...game.board];
    nextBoard[selected] = 0;
    const nextNotes = game.notes.map((n, idx) => (idx === selected ? [] : [...n]));

    setHistory((h) => [...h.slice(-49), prevSnapshot]);
    setCheckedErrors((prev) => {
      const next = new Set(prev);
      next.delete(selected);
      return next;
    });
    setGame({ ...game, board: nextBoard, notes: nextNotes });
  }, [game, paused, selected]);

  const handleUndo = useCallback(() => {
    if (!game || paused || game.won || game.failed) return;
    const last = historyRef.current.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setCheckedErrors(new Set());
    setGame({ ...game, board: last.board, notes: last.notes });
  }, [game, paused]);

  const handleHint = useCallback(() => {
    if (!game || paused || game.won || game.failed) return;
    const hint = pickHintCell(game.board, game.solution, selected);
    if (!hint) return;

    const prevSnapshot: HistoryEntry = {
      board: [...game.board],
      notes: game.notes.map((n) => [...n]),
    };
    const nextBoard = [...game.board];
    nextBoard[hint.index] = hint.value;
    const nextNotes = game.notes.map((n, idx) => {
      if (idx === hint.index) return [];
      if (arePeers(hint.index, idx)) return n.filter((d) => d !== hint.value);
      return [...n];
    });
    const won = isBoardSolved(nextBoard, game.solution);

    setHistory((h) => [...h.slice(-49), prevSnapshot]);
    setSelected(hint.index);
    setHintedCell(hint.index);
    setCheckedErrors((prev) => {
      const next = new Set(prev);
      next.delete(hint.index);
      return next;
    });
    setGame({
      ...game,
      board: nextBoard,
      notes: nextNotes,
      hintsUsed: game.hintsUsed + 1,
      won,
    });
  }, [game, paused, selected]);

  const handleAutoNotes = () => {
    if (!game || paused || game.won || game.failed) return;
    const prevSnapshot: HistoryEntry = {
      board: [...game.board],
      notes: game.notes.map((n) => [...n]),
    };
    const nextNotes = game.board.map((val, idx) => (val === 0 ? getCandidates(game.board, idx) : []));
    setHistory((h) => [...h.slice(-49), prevSnapshot]);
    setGame({ ...game, notes: nextNotes });
  };

  const handleCheckBoard = () => {
    if (!game || paused || game.won || game.failed) return;
    const wrong = new Set<number>();
    for (let i = 0; i < 81; i++) {
      if (game.board[i] !== 0 && game.board[i] !== game.solution[i]) {
        wrong.add(i);
      }
    }
    setCheckedErrors(wrong);
  };

  const handleRevealSolution = () => {
    if (!game) return;
    setGame({
      ...game,
      board: [...game.solution],
      notes: Array.from({ length: 81 }, () => []),
      won: false,
      failed: true,
    });
    setPaused(false);
    setCheckedErrors(new Set());
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!game) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
        return;
      }

      const key = e.key;
      if (key >= "1" && key <= "9") {
        e.preventDefault();
        applyDigit(Number(key));
        return;
      }
      if (key === "Backspace" || key === "Delete" || key === "0") {
        e.preventDefault();
        eraseSelected();
        return;
      }
      if (key.toLowerCase() === "n") {
        e.preventDefault();
        setNotesMode((v) => !v);
        return;
      }
      if (key.toLowerCase() === "h") {
        e.preventDefault();
        handleHint();
        return;
      }
      if (key.toLowerCase() === "p" || key === " ") {
        if (game.won || game.failed) return;
        e.preventDefault();
        setPaused((v) => !v);
        return;
      }
      if (key.toLowerCase() === "z" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      const moves: Record<string, number> = {
        ArrowUp: -9,
        w: -9,
        W: -9,
        ArrowDown: 9,
        s: 9,
        S: 9,
        ArrowLeft: -1,
        a: -1,
        A: -1,
        ArrowRight: 1,
        d: 1,
        D: 1,
      };
      const delta = moves[key];
      if (delta !== undefined) {
        e.preventDefault();
        setSelected((cur) => {
          if (cur === null) return 0;
          const r = Math.floor(cur / 9);
          const c = cur % 9;
          if (delta === -1) return r * 9 + ((c + 8) % 9);
          if (delta === 1) return r * 9 + ((c + 1) % 9);
          if (delta === -9) return ((r + 8) % 9) * 9 + c;
          return ((r + 1) % 9) * 9 + c;
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyDigit, eraseSelected, game, handleHint, handleUndo]);

  const conflicts = useMemo(() => (game ? findConflictIndices(game.board) : new Set<number>()), [game]);

  const digitCounts = useMemo(() => {
    const counts = new Array<number>(10).fill(0);
    if (!game) return counts;
    for (const v of game.board) {
      if (v >= 1 && v <= 9) counts[v]++;
    }
    return counts;
  }, [game]);

  const selectedValue = game && selected !== null ? game.board[selected] : 0;

  if (!game) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-8">
        <div className="h-16 animate-pulse rounded-2xl bg-sidebar-accent/50" />
        <div className="h-20 animate-pulse rounded-3xl border border-sidebar-border bg-sidebar" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
          <div className="aspect-square w-full animate-pulse rounded-3xl border border-sidebar-border bg-sidebar" />
          <div className="h-96 animate-pulse rounded-3xl border border-sidebar-border bg-sidebar" />
        </div>
      </div>
    );
  }

  const filledCount = game.board.filter((v) => v !== 0).length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-8">
      <ToolHeader
        icon={Grid3x3}
        tone="games"
        title="Sudoku"
        description={
          game.isDaily
            ? `Daily Challenge (${DIFFICULTY_CONFIG[game.difficulty].label}) · ${filledCount}/81 filled`
            : `${DIFFICULTY_CONFIG[game.difficulty].description} · ${filledCount}/81 filled`
        }
        privacyNote={null}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => startNewGame(game.difficulty, { daily: true })}>
            <Calendar className="size-4" aria-hidden />
            Daily Challenge
          </Button>
          <Button variant="primary" size="sm" onClick={() => startNewGame(game.difficulty)}>
            <RefreshCw className="size-4" aria-hidden />
            New Game
          </Button>
        </div>
      </ToolHeader>

      {/* Fixed-geometry difficulty + stats bar */}
      <Panel className="flex flex-wrap items-center justify-between gap-4">
        <OptionGroup
          label="Difficulty"
          value={game.difficulty}
          onChange={(diff: Difficulty) => startNewGame(diff)}
          options={(Object.keys(DIFFICULTY_CONFIG) as Difficulty[]).map((diff) => ({
            value: diff,
            label: DIFFICULTY_CONFIG[diff].label,
          }))}
        />

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold tabular-nums">
          <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-sidebar-accent/55 px-3 py-1.5 text-sidebar-fg">
            <input
              type="checkbox"
              checked={game.mistakeLimitOn}
              onChange={(e) =>
                setGame((prev) => (prev ? { ...prev, mistakeLimitOn: e.target.checked, failed: false } : prev))
              }
              className="accent-primary"
            />
            <span>Auto-check &amp; 3-strike</span>
          </label>

          <span
            className={cn(
              "inline-flex min-w-28 items-center justify-center gap-1 rounded-full px-3 py-1.5",
              game.mistakes >= MAX_MISTAKES && game.mistakeLimitOn
                ? "bg-danger-soft text-danger"
                : "bg-sidebar-accent text-sidebar-fg-strong",
            )}
          >
            <AlertTriangle className="size-3.5 shrink-0 text-warn" aria-hidden />
            Mistakes {game.mistakes}
            {game.mistakeLimitOn ? `/${MAX_MISTAKES}` : ""}
          </span>

          <div className="flex min-w-24 items-center justify-center gap-1.5 rounded-full bg-sidebar-accent px-3 py-1.5 text-sidebar-fg-strong">
            <Timer className="size-3.5 shrink-0 text-primary" aria-hidden />
            <span>{formatClock(game.elapsedSec)}</span>
            <button
              type="button"
              disabled={game.won || game.failed}
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume timer" : "Pause timer"}
              className="ml-0.5 rounded-full p-0.5 text-sidebar-fg hover:bg-sidebar hover:text-sidebar-fg-strong disabled:opacity-35"
            >
              {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
            </button>
          </div>
        </div>
      </Panel>

      {/* Main Play Area */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
        {/* 9x9 Sudoku Grid */}
        <Panel className="relative p-3 sm:p-4">
          <div
            role="grid"
            aria-label="9 by 9 Sudoku board"
            className="grid aspect-square w-full grid-cols-9 grid-rows-9 overflow-hidden rounded-2xl border-2 border-sidebar-fg-strong/75 bg-sidebar select-none"
          >
            {game.board.map((val, idx) => {
              const r = Math.floor(idx / 9);
              const c = idx % 9;
              const isClue = game.clues[idx] !== 0;
              const isSelected = selected === idx;
              const isPeer = selected !== null && arePeers(selected, idx);
              const sameNumber = selectedValue !== 0 && val === selectedValue && !isSelected;
              const isMistake =
                (val !== 0 && conflicts.has(idx)) ||
                checkedErrors.has(idx) ||
                (game.mistakeLimitOn && val !== 0 && !isClue && val !== game.solution[idx]);
              const isHinted = hintedCell === idx;
              const cellNotes = game.notes[idx];

              return (
                <button
                  key={idx}
                  type="button"
                  role="gridcell"
                  aria-label={`Row ${r + 1} Column ${c + 1}${val ? `, value ${val}` : ", empty"}`}
                  onClick={() => !paused && setSelected(idx)}
                  className={cn(
                    "relative flex items-center justify-center border-r border-b border-sidebar-border text-lg transition-colors outline-none sm:text-2xl",
                    c % 3 === 2 && c !== 8 && "border-r-2 border-r-sidebar-fg-strong/55",
                    r % 3 === 2 && r !== 8 && "border-b-2 border-b-sidebar-fg-strong/55",
                    c === 8 && "border-r-0",
                    r === 8 && "border-b-0",
                    isSelected
                      ? "z-10 bg-primary/20 ring-2 ring-inset ring-primary"
                      : isMistake
                        ? "bg-danger-soft/80"
                        : sameNumber
                          ? "bg-primary/14"
                          : isHinted
                            ? "bg-success-soft/75"
                            : isPeer
                              ? "bg-primary-soft/55"
                              : "bg-sidebar hover:bg-sidebar-accent/45",
                    isMistake
                      ? "font-bold text-danger"
                      : isClue
                        ? "font-bold text-sidebar-fg-strong"
                        : "font-semibold text-primary",
                  )}
                >
                  {paused ? (
                    <span className="text-transparent">·</span>
                  ) : val !== 0 ? (
                    val
                  ) : cellNotes.length > 0 ? (
                    <div className="grid h-full w-full grid-cols-3 grid-rows-3 p-0.5 text-[9px] leading-none font-medium text-sidebar-label sm:text-[10px]">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <span
                          key={n}
                          className={cn(
                            "flex items-center justify-center",
                            cellNotes.includes(n) && selectedValue === n && "font-bold text-primary",
                          )}
                        >
                          {cellNotes.includes(n) ? n : ""}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          {(paused || game.won || game.failed) && (
            <div className="absolute inset-3 flex flex-col items-center justify-center gap-4 rounded-2xl bg-sidebar/94 p-6 text-center backdrop-blur-sm sm:inset-4">
              {paused ? (
                <>
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                    <Pause className="size-7" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold text-sidebar-fg-strong">Game Paused</h3>
                    <p className="mt-1 text-sm text-sidebar-fg">
                      Timer stopped at {formatClock(game.elapsedSec)}. Numbers are hidden while paused.
                    </p>
                  </div>
                  <Button variant="primary" size="md" onClick={() => setPaused(false)}>
                    <Play className="size-4" aria-hidden />
                    Resume Game
                  </Button>
                </>
              ) : game.won ? (
                <>
                  <span className="flex size-16 items-center justify-center rounded-full bg-success text-white shadow-lg shadow-success/30">
                    <Trophy className="size-8" aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-success uppercase">Puzzle Solved!</p>
                    <h3 className="mt-1 text-2xl font-semibold text-sidebar-fg-strong">
                      Finished in {formatClock(game.elapsedSec)}
                    </h3>
                    <p className="mt-1 text-sm text-sidebar-fg">
                      {DIFFICULTY_CONFIG[game.difficulty].label} · {game.mistakes} mistakes · {game.hintsUsed} hints
                    </p>
                    {newBestFor === game.difficulty && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                        <Crown className="size-3.5" aria-hidden />
                        New Personal Best!
                      </p>
                    )}
                  </div>
                  <Button variant="primary" size="md" onClick={() => startNewGame(game.difficulty)}>
                    <RefreshCw className="size-4" aria-hidden />
                    Play Another {DIFFICULTY_CONFIG[game.difficulty].label}
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
                    <AlertTriangle className="size-7" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold text-sidebar-fg-strong">
                      {game.mistakes >= MAX_MISTAKES ? "3 Mistakes Reached" : "Solution Revealed"}
                    </h3>
                    <p className="mt-1 text-sm text-sidebar-fg">
                      Start a fresh puzzle or retry this same grid from scratch.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Button variant="outline" size="md" onClick={restartSameBoard}>
                      <RotateCcw className="size-4" aria-hidden />
                      Retry Same Grid
                    </Button>
                    <Button variant="primary" size="md" onClick={() => startNewGame(game.difficulty)}>
                      <RefreshCw className="size-4" aria-hidden />
                      New Puzzle
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </Panel>

        {/* Controls, Number Pad & Best Times */}
        <aside className="flex flex-col gap-5">
          <Panel className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3">
              <button
                type="button"
                disabled={history.length === 0 || paused || game.won || game.failed}
                onClick={handleUndo}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 py-2.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <Undo2 className="size-4" aria-hidden />
                Undo
              </button>
              <button
                type="button"
                disabled={selected === null || game.clues[selected] !== 0 || paused || game.won || game.failed}
                onClick={eraseSelected}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 py-2.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <Eraser className="size-4" aria-hidden />
                Erase
              </button>
              <button
                type="button"
                aria-pressed={notesMode}
                disabled={paused || game.won || game.failed}
                onClick={() => setNotesMode((m) => !m)}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 text-xs font-semibold transition-colors disabled:opacity-40",
                  notesMode
                    ? "border-primary bg-primary text-primary-fg shadow-xs"
                    : "border-sidebar-border bg-sidebar-accent/45 text-sidebar-fg-strong hover:border-primary hover:text-primary",
                )}
              >
                <Pencil className="size-4" aria-hidden />
                <span className="tabular-nums">Notes {notesMode ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                disabled={paused || game.won || game.failed}
                onClick={handleHint}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 py-2.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <Lightbulb className="size-4 text-warn" aria-hidden />
                <span className="tabular-nums">Hint ({game.hintsUsed})</span>
              </button>
              <button
                type="button"
                disabled={paused || game.won || game.failed}
                onClick={handleAutoNotes}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 py-2.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <Wand2 className="size-4 text-primary" aria-hidden />
                Auto-Notes
              </button>
              <button
                type="button"
                disabled={paused || game.won || game.failed}
                onClick={handleCheckBoard}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 py-2.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <CheckCircle2 className="size-4 text-success" aria-hidden />
                Check
              </button>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
                {notesMode ? "Tap number to toggle pencil note" : "Tap number to fill cell"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                  const remaining = Math.max(0, 9 - digitCounts[d]);
                  const done = remaining === 0;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={paused || game.won || game.failed || (!notesMode && done)}
                      onClick={() => applyDigit(d)}
                      className={cn(
                        "flex h-14 flex-col items-center justify-center rounded-2xl border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                        done && !notesMode
                          ? "border-sidebar-border/60 bg-sidebar-accent/25 text-sidebar-label opacity-45"
                          : selectedValue === d
                            ? "border-primary bg-primary-soft text-primary shadow-xs"
                            : "border-sidebar-border bg-sidebar-accent/55 text-sidebar-fg-strong hover:border-primary hover:bg-primary-soft/60 hover:text-primary",
                      )}
                    >
                      <span className="text-xl leading-none font-bold tabular-nums">{d}</span>
                      <span className="mt-0.5 text-[10px] font-medium text-sidebar-fg tabular-nums">
                        {done ? "done" : `${remaining} left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sidebar-border pt-3">
              <Button variant="outline" size="sm" onClick={restartSameBoard}>
                <RotateCcw className="size-3.5" aria-hidden />
                Restart Grid
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={game.won || game.failed}
                onClick={handleRevealSolution}
                className="hover:border-danger hover:text-danger"
              >
                <Eye className="size-3.5" aria-hidden />
                Reveal Solution
              </Button>
            </div>
          </Panel>

          <Panel className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
              <Sparkles className="size-4 text-primary" aria-hidden />
              <span>Personal Best Times</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
              {(Object.keys(DIFFICULTY_CONFIG) as Difficulty[]).map((diff) => (
                <div
                  key={diff}
                  className="flex items-center justify-between rounded-xl border border-sidebar-border bg-sidebar-accent/40 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-sidebar-fg">{DIFFICULTY_CONFIG[diff].label}</span>
                  <span className="font-semibold text-sidebar-fg-strong tabular-nums">
                    {bestTimes[diff] !== undefined ? formatClock(bestTimes[diff]!) : "—"}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-sidebar-fg">
              Shortcuts: Arrow keys / WASD to move · 1–9 to enter · N for Notes · Z to Undo · H for Hint · Backspace to
              erase · P to Pause.
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
