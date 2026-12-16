import type { Metadata } from "next";
import { LofiMixTool } from "@/tools/audio-manager/lofi-mix-tool";

export const metadata: Metadata = {
  title: "Lofi Mix",
  description:
    "Upload single or multiple audio files (auto-merged into one), sculpt Slowed + Lofi + Reverb effects with live audio visualization, and download MP3 or WAV.",
};

export default function Page() {
  return <LofiMixTool />;
}
