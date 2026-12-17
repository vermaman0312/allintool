import type { Metadata } from "next";
import { VideoGeneratorTool } from "@/tools/ai-generator/video-generator-tool";

export const metadata: Metadata = {
  title: "Video Generator",
  description:
    "Generate MP4 videos from prompts or starting images with Google Gemini Veo or OpenAI Sora.",
};

export default function Page() {
  return <VideoGeneratorTool />;
}
