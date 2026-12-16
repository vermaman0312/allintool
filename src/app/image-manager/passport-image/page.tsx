import type { Metadata } from "next";
import { PassportImageTool } from "@/tools/image-manager/passport-image-tool";

export const metadata: Metadata = {
  title: "Passport Image",
  description: "Create 300 DPI passport and visa photos with framing guides and printable 4×6 or A4 sheets.",
};

export default function Page() {
  return <PassportImageTool />;
}
