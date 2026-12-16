import type { Metadata } from "next";
import { StructuredGeneratorTool } from "@/tools/generator/structured-generator-tool";

export const metadata: Metadata = {
  title: "TSV Generator",
  description: "Generate tab-separated values (TSV) datasets ready for spreadsheets.",
};

export default function Page() {
  return <StructuredGeneratorTool format="tsv" />;
}
