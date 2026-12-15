import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "PDF Editor" };

export default function Page() {
  return <ToolPage href="/pdf-manager/pdf-editor" />;
}
