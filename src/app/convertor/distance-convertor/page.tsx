import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Distance Convertor",
  description: "Convert meters, kilometers, miles, feet, inches, yards, and nautical miles.",
};

export default function Page() {
  return <UnitConverterTool kind="distance" />;
}
