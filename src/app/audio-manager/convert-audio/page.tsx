import type { Metadata } from "next";
import { ConvertAudioTool } from "@/tools/audio-manager/convert-audio-tool";

export const metadata: Metadata = {
  title: "Convert Audio",
  description:
    "Convert custom audio/video files or YouTube and media URLs into 320, 256, 192, 144, 128, 96 kbps MP3 or lossless WAV.",
};

export default function Page() {
  return <ConvertAudioTool />;
}
