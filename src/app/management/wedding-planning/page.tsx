import type { Metadata } from "next";
import { WeddingPlanningTool } from "@/tools/management/wedding-planning-tool";

export const metadata: Metadata = {
  title: "Wedding Planning Management",
  description: "Ceremony checklists, guest RSVPs, vendor balance tracking, budget tracker and printable wedding timeline.",
};

export default function Page() {
  return <WeddingPlanningTool />;
}
