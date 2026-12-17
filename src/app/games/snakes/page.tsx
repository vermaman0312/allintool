import type { Metadata } from "next";
import { SnakesGame } from "@/games/snakes/snakes-game";

export const metadata: Metadata = {
  title: "Snakes",
  description:
    "Smooth 60fps animated Snake arcade game with Classic, Wrap-Around & Obstacle modes, keyboard controls, and mobile hold-and-move touch joystick.",
};

export default function Page() {
  return <SnakesGame />;
}
