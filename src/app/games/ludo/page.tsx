import { Suspense } from "react";
import type { Metadata } from "next";
import { LudoGame } from "@/games/ludo/components/ludo-game";

export const metadata: Metadata = {
  title: "Ludo",
  description:
    "Play classic Ludo online with friends or random players with live voice chat, locally with friends, or against computer AI.",
};

export default function Page() {
  return (
    <Suspense>
      <LudoGame />
    </Suspense>
  );
}
