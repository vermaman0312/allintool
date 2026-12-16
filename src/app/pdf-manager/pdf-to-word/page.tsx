import type { Metadata } from "next";
import { PdfToWordTool } from "@/tools/pdf-manager/pdf-to-word-tool";

export const metadata: Metadata = {
  title: "PDF to WORD",
  description: "Convert PDF text into an editable Word (.docx) document on your device.",
};

export default function Page() {
  return <PdfToWordTool />;
}
