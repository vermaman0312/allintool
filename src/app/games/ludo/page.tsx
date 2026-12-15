import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Ludo" };

export default function Page() {
  return <ToolPage href="/games/ludo" />;
}
