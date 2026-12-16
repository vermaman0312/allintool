import type { Metadata } from "next";
import { VideoToGifTool } from "@/tools/image-manager/video-to-gif-tool";

export const metadata: Metadata = {
  title: "Video to GIF",
  description: "Trim any video clip and convert it into an animated GIF directly on your device.",
};

export default function Page() {
  return <VideoToGifTool />;
}
