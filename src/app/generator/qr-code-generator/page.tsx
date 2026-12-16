import type { Metadata } from "next";
import { QrCodeGeneratorTool } from "@/tools/generator/qr-code-generator-tool";

export const metadata: Metadata = {
  title: "QR Code Generator",
  description: "Create scannable PNG and SVG QR codes with custom colors and error correction.",
};

export default function Page() {
  return <QrCodeGeneratorTool />;
}
