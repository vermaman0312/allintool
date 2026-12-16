import type { Metadata } from "next";
import { TrimAudioTool } from "@/tools/audio-manager/trim-audio-tool";

export const metadata: Metadata = {
  title: "Trim Audio",
  description: "Cut audio files to exact timestamps with live waveform preview.",
};

export default function Page() {
  return <TrimAudioTool />;
}
