import type { Metadata } from "next";
import { StringGeneratorTool } from "@/tools/generator/string-generator-tool";

export const metadata: Metadata = {
  title: "String Generator",
  description: "Generate random strings, UUIDs, hex tokens, URL-safe IDs, or batch text lists.",
};

export default function Page() {
  return <StringGeneratorTool />;
}
