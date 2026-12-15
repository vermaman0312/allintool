import { Suspense } from "react";
import type { Metadata } from "next";
import { Spinner } from "@/games/name-sudoku/components/common/ui";
import { HistoryScreen } from "@/games/name-sudoku/components/history/history-screen";

export const metadata: Metadata = { title: "Game History · Name Sudoku" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner label="Loading history…" />}>
      <HistoryScreen />
    </Suspense>
  );
}
