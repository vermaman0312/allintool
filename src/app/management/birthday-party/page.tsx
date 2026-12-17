import type { Metadata } from "next";
import { BirthdayPartyTool } from "@/tools/management/birthday-party-tool";

export const metadata: Metadata = {
  title: "Birthday & Party Manager",
  description: "Guest RSVP headcount, theme & decor shopping list, scaled food & drink planner, task assignments and party budget.",
};

export default function Page() {
  return <BirthdayPartyTool />;
}
