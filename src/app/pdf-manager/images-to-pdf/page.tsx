import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Images to PDF" };

export default function Page() {
  return <ToolPage href="/pdf-manager/images-to-pdf" />;
}
