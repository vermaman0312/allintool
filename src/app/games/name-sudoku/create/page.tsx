import { Suspense } from "react";
import type { Metadata } from "next";
import { Spinner } from "@/games/name-sudoku/components/common/ui";
import { CreateRoomForm } from "@/games/name-sudoku/components/room/create-room-form";

export const metadata: Metadata = { title: "Create Game · Name Sudoku" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner label="Loading…" />}>
      <CreateRoomForm />
    </Suspense>
  );
}
