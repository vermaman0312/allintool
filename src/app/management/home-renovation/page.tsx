import type { Metadata } from "next";
import { HomeRenovationTool } from "@/tools/management/home-renovation-tool";

export const metadata: Metadata = {
  title: "Home Renovation Manager",
  description: "Room-wise electrical, plumbing, painting & carpentry tasks, material & labor cost log, contractor contacts and milestones.",
};

export default function Page() {
  return <HomeRenovationTool />;
}
