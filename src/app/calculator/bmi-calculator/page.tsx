import type { Metadata } from "next";
import { BmiCalculatorTool } from "@/tools/calculator/bmi-calculator-tool";

export const metadata: Metadata = {
  title: "BMI Calculator",
  description: "Calculate Body Mass Index (BMI) and healthy weight range in metric or imperial units.",
};

export default function Page() {
  return <BmiCalculatorTool />;
}
