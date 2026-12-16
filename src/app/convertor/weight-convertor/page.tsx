import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Weight Convertor",
  description: "Convert kilograms, grams, pounds, ounces, stones, and metric tons.",
};

export default function Page() {
  return <UnitConverterTool kind="weight" />;
}
