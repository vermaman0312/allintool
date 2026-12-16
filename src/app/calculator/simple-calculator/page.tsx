import type { Metadata } from "next";
import { SimpleCalculatorTool } from "@/tools/calculator/simple-calculator-tool";

export const metadata: Metadata = {
  title: "Simple Calculator",
  description: "Fast everyday arithmetic calculator with keyboard support and calculation history.",
};

export default function Page() {
  return <SimpleCalculatorTool />;
}
