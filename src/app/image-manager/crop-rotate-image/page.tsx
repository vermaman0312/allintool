import type { Metadata } from "next";
import { CropRotateImageTool } from "@/tools/image-manager/crop-rotate-tool";

export const metadata: Metadata = {
  title: "Crop & Rotate Image",
  description: "Rotate, flip, straighten, and crop images cleanly inside your browser.",
};

export default function Page() {
  return <CropRotateImageTool />;
}
