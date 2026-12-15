import type { Metadata } from "next";
import { PdfToImagesTool } from "@/tools/pdf-to-images/pdf-to-images-tool";

export const metadata: Metadata = {
  title: "PDF to Images",
  description: "Turn every page of your PDFs into PNG or JPG images.",
};

export default function Page() {
  return <PdfToImagesTool />;
}
