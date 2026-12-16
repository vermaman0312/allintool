import type { Metadata } from "next";
import { VideoDownloaderTool } from "@/tools/video-manager/video-downloader-tool";

export const metadata: Metadata = {
  title: "Video Downloader",
  description: "Paste a YouTube or other video URL to view all qualities and download with live progress.",
};

export default function Page() {
  return <VideoDownloaderTool />;
}
