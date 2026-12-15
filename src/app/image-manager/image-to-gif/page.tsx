import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Image to GIF" };

export default function Page() {
  return <ToolPage href="/image-manager/image-to-gif" />;
}
