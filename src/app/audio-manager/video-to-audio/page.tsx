import type { Metadata } from "next";
import { VideoToAudioTool } from "@/tools/audio-manager/video-to-audio-tool";

export const metadata: Metadata = {
  title: "Video to Audio",
  description:
    "Extract audio from uploaded videos and download in 320, 256, 192, 144, 128, 96 kbps MP3 or lossless WAV with progress.",
};

export default function Page() {
  return <VideoToAudioTool />;
}
