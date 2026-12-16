import type { Metadata } from "next";
import { MergeAudioTool } from "@/tools/audio-manager/merge-audio-tool";

export const metadata: Metadata = {
  title: "Merge Audio",
  description: "Combine multiple audio tracks into a single downloadable WAV file.",
};

export default function Page() {
  return <MergeAudioTool />;
}
