import type { Metadata } from "next";
import { JobTrackerTool } from "@/tools/management/job-tracker-tool";

export const metadata: Metadata = {
  title: "Job Application Tracker",
  description: "Kanban pipeline (Wishlist, Applied, Interview, Offer), resume version notes, recruiter contacts and follow-up reminders.",
};

export default function Page() {
  return <JobTrackerTool />;
}
