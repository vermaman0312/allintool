import type { Metadata } from "next";
import { AudioDownloaderTool } from "@/tools/audio-manager/audio-downloader-tool";

export const metadata: Metadata = {
  title: "Audio Downloader",
  description:
    "Inspect YouTube or direct audio URLs, compare bitrates and formats, and download audio tracks with live progress.",
};

export default function Page() {
  return <AudioDownloaderTool />;
}
