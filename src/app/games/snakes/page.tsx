import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Snakes" };

export default function Page() {
  return <ToolPage href="/games/snakes" />;
}
