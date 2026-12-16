import type { Metadata } from "next";
import { DobCalculatorTool } from "@/tools/calculator/dob-calculator-tool";

export const metadata: Metadata = {
  title: "DOB Calculator",
  description: "Calculate exact age in years, months, days, total days lived, and next birthday countdown.",
};

export default function Page() {
  return <DobCalculatorTool />;
}
