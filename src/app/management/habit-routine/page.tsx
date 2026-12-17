import type { Metadata } from "next";
import { HabitRoutineTool } from "@/tools/management/habit-routine-tool";

export const metadata: Metadata = {
  title: "Habit & Routine Manager",
  description: "Daily habit streaks, morning & evening routine checklists and weekly/monthly consistency heatmap.",
};

export default function Page() {
  return <HabitRoutineTool />;
}
