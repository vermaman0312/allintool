import type { Metadata } from "next";
import { ProtectPdfTool } from "@/tools/pdf-manager/protect-pdf-tool";

export const metadata: Metadata = {
  title: "Protect PDF",
  description: "Lock any PDF with AES-256 or AES-128 password encryption locally in your browser.",
};

export default function Page() {
  return <ProtectPdfTool />;
}
