import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Energy Convertor",
  description: "Convert joules, kilojoules, calories, kilocalories, watt-hours, and BTU.",
};

export default function Page() {
  return <UnitConverterTool kind="energy" />;
}
