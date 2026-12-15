import { Suspense } from "react";
import type { Metadata } from "next";
import { Spinner } from "@/games/name-sudoku/components/common/ui";
import { JoinRoomForm } from "@/games/name-sudoku/components/room/join-room-form";

export const metadata: Metadata = { title: "Join Game · Name Sudoku" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner label="Loading…" />}>
      <JoinRoomForm />
    </Suspense>
  );
}
