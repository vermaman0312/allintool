import type { Metadata } from "next";
import { WorkoutFitnessTool } from "@/tools/management/workout-fitness-tool";

export const metadata: Metadata = {
  title: "Workout & Fitness Manager",
  description: "Weekly workout split, sets/reps/weight log, body progress tracker and live BMI calculator integration.",
};

export default function Page() {
  return <WorkoutFitnessTool />;
}
