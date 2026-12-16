import type { Metadata } from "next";
import { StructuredGeneratorTool } from "@/tools/generator/structured-generator-tool";

export const metadata: Metadata = {
  title: "JSON Generator",
  description: "Generate realistic sample JSON arrays or objects with custom schemas.",
};

export default function Page() {
  return <StructuredGeneratorTool format="json" />;
}
