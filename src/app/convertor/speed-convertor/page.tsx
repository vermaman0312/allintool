import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Speed Convertor",
  description: "Convert km/h, mph, m/s, knots, and ft/s.",
};

export default function Page() {
  return <UnitConverterTool kind="speed" />;
}
