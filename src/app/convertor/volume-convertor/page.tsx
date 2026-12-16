import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Volume Convertor",
  description: "Convert liters, milliliters, gallons, cups, fluid ounces, and cubic meters.",
};

export default function Page() {
  return <UnitConverterTool kind="volume" />;
}
