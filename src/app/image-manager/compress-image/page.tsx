import type { Metadata } from "next";
import { CompressImageTool } from "@/tools/image-manager/compress-image-tool";

export const metadata: Metadata = {
  title: "Compress Image",
  description: "Reduce PNG, JPG, and WebP file sizes privately on your device.",
};

export default function Page() {
  return <CompressImageTool />;
}
