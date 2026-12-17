import type { Metadata } from "next";
import { FreelanceClientTool } from "@/tools/management/freelance-client-tool";

export const metadata: Metadata = {
  title: "Freelance & Client Manager",
  description: "Client directory, project milestones, Pending/Paid/Overdue payment tracker and instant PDF invoice export.",
};

export default function Page() {
  return <FreelanceClientTool />;
}
