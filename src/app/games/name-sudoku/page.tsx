import { Suspense } from "react";
import type { Metadata } from "next";
import { Spinner } from "@/games/name-sudoku/components/common/ui";
import { NameSudokuHome } from "@/games/name-sudoku/components/home/home-screen";

export const metadata: Metadata = {
  title: "Name Sudoku",
  description: "Real-time multiplayer Name, Place, Animal, Thing word game.",
};

export default function Page() {
  return (
    <Suspense fallback={<Spinner label="Loading Name Sudoku…" />}>
      <NameSudokuHome />
    </Suspense>
  );
}
