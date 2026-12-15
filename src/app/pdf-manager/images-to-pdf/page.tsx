import type { Metadata } from "next";
import { ImagesToPdfTool } from "@/tools/images-to-pdf/images-to-pdf-tool";

export const metadata: Metadata = {
  title: "Images to PDF",
  description: "Combine photos and scans into one PDF, in the order you choose.",
};

export default function Page() {
  return <ImagesToPdfTool />;
}
