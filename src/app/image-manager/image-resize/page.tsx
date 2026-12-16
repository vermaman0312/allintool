import type { Metadata } from "next";
import { ImageResizeTool } from "@/tools/image-manager/image-resize-tool";

export const metadata: Metadata = {
  title: "Image Resize",
  description: "Resize single or batch images by exact pixels, percentage scale, or presets on your device.",
};

export default function Page() {
  return <ImageResizeTool />;
}
