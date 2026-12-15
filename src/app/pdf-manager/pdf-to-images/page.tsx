import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "PDF to Images" };

export default function Page() {
  return <ToolPage href="/pdf-manager/pdf-to-images" />;
}
