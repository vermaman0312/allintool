import type { Metadata } from "next";
import { TimeCalculatorTool } from "@/tools/calculator/time-calculator-tool";

export const metadata: Metadata = {
  title: "Time Calculator",
  description: "Add or subtract hours, minutes, and seconds or measure duration between two dates and times.",
};

export default function Page() {
  return <TimeCalculatorTool />;
}
