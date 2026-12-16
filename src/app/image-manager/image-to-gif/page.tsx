import type { Metadata } from "next";
import { ImageToGifTool } from "@/tools/image-manager/image-to-gif-tool";

export const metadata: Metadata = {
  title: "Image to GIF",
  description: "Combine multiple images into a smooth animated GIF directly in your browser.",
};

export default function Page() {
  return <ImageToGifTool />;
}
