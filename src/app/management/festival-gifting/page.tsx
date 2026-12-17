import type { Metadata } from "next";
import { FestivalGiftingTool } from "@/tools/management/festival-gifting-tool";

export const metadata: Metadata = {
  title: "Festival & Gifting Manager",
  description: "Gift budget tracker per person, festival shopping checklist, ritual schedule and guest meal prep list.",
};

export default function Page() {
  return <FestivalGiftingTool />;
}
