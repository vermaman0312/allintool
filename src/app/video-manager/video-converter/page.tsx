import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Video Converter" };

export default function Page() {
  return <ToolPage href="/video-manager/video-converter" />;
}
