import type { Metadata } from "next";
import { UnitConverterTool } from "@/tools/convertor/unit-converter-tool";

export const metadata: Metadata = {
  title: "Area Convertor",
  description: "Convert square meters, square feet, acres, hectares, square kilometers, and square miles.",
};

export default function Page() {
  return <UnitConverterTool kind="area" />;
}
