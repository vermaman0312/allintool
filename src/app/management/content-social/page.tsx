import type { Metadata } from "next";
import { ContentSocialTool } from "@/tools/management/content-social-tool";

export const metadata: Metadata = {
  title: "Content & Social Media Planner",
  description: "Idea bank, 5-stage production status board and weekly YouTube, Instagram & blog posting calendar.",
};

export default function Page() {
  return <ContentSocialTool />;
}
