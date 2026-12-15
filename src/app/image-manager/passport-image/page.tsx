import type { Metadata } from "next";
import { ToolPage } from "@/components/tool-page";

export const metadata: Metadata = { title: "Passport Image" };

export default function Page() {
  return <ToolPage href="/image-manager/passport-image" />;
}
