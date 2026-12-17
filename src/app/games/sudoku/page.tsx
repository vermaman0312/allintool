import type { Metadata } from "next";
import { SudokuGame } from "@/games/sudoku/sudoku-game";

export const metadata: Metadata = {
  title: "Sudoku",
  description:
    "Play classic 9×9 Sudoku with Easy, Medium, Hard & Expert puzzles, Daily Challenge, pencil notes, auto-notes, hints, and personal best times.",
};

export default function Page() {
  return <SudokuGame />;
}
