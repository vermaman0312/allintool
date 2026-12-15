import { Suspense } from "react";
import type { Metadata } from "next";
import { Spinner } from "@/games/name-sudoku/components/common/ui";
import { RoomScreen } from "@/games/name-sudoku/components/game/room-screen";

export const metadata: Metadata = { title: "Game Room · Name Sudoku" };

// One route for the whole game (lobby, rounds, results): the server decides
// the phase, and every player sees it change in real time.
export default function Page() {
  return (
    <Suspense fallback={<Spinner label="Opening game room…" />}>
      <RoomScreen />
    </Suspense>
  );
}
