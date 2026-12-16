import type { Metadata } from "next";
import { GifToImageTool } from "@/tools/image-manager/gif-to-image-tool";

export const metadata: Metadata = {
  title: "GIF to Image",
  description: "Split animated GIFs into individual PNG, JPEG, or WebP frames and download as a ZIP.",
};

export default function Page() {
  return <GifToImageTool />;
}
