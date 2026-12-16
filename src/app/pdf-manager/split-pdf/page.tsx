import type { Metadata } from "next";
import { SplitPdfTool } from "@/tools/pdf-manager/split-pdf-tool";

export const metadata: Metadata = {
  title: "Split PDF",
  description: "Extract page ranges or split a PDF into individual page files.",
};

export default function Page() {
  return <SplitPdfTool />;
}
