import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Video Generator" };

export default function Page() {
  return <ToolPage href="/ai-generator/video-generator" />;
}
