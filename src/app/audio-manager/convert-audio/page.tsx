import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Convert Audio" };

export default function Page() {
  return <ToolPage href="/audio-manager/convert-audio" />;
}
