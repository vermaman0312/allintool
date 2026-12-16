import type { Metadata } from "next";
import { VideoConverterTool } from "@/tools/video-manager/video-converter-tool";

export const metadata: Metadata = {
  title: "Video Converter",
  description:
    "Convert custom videos or video links into MP4, WebM, MOV, 1024p, 1080p, 1440p, or 2100p with cinematic color grading.",
};

export default function Page() {
  return <VideoConverterTool />;
}
