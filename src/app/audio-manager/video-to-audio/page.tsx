import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Video to Audio" };

export default function Page() {
  return <ToolPage href="/audio-manager/video-to-audio" />;
}
