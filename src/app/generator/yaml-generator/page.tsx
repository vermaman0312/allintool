import type { Metadata } from "next";
import { StructuredGeneratorTool } from "@/tools/generator/structured-generator-tool";

export const metadata: Metadata = {
  title: "YAML Generator",
  description: "Generate clean YAML configuration or mock data from structured schemas.",
};

export default function Page() {
  return <StructuredGeneratorTool format="yaml" />;
}
