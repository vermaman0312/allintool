import type { Metadata } from "next";
import { StructuredGeneratorTool } from "@/tools/generator/structured-generator-tool";

export const metadata: Metadata = {
  title: "XML Generator",
  description: "Generate well-formed sample XML documents from structured field schemas.",
};

export default function Page() {
  return <StructuredGeneratorTool format="xml" />;
}
