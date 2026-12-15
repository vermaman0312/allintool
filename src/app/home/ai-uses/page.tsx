import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "AI Uses" };

export default function Page() {
  return <ToolPage href="/home/ai-uses" />;
}
