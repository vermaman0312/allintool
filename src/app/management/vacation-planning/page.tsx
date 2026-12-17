import type { Metadata } from "next";
import { VacationPlanningTool } from "@/tools/management/vacation-planning-tool";

export const metadata: Metadata = {
  title: "Vacation Planning Management",
  description: "Day-by-day itinerary builder, travel bookings log, smart packing checklist and group expense splitter.",
};

export default function Page() {
  return <VacationPlanningTool />;
}
