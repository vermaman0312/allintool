import type { Metadata } from "next";
import { PdfEditorTool } from "@/tools/pdf-editor/pdf-editor-tool";

export const metadata: Metadata = {
  title: "PDF Editor",
  description: "Edit text in a PDF's own font, add text and images, white out or highlight.",
};

export default function Page() {
  return <PdfEditorTool />;
}
