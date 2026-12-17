import type { Metadata } from "next";
import { ContentWriterTool } from "@/tools/ai-generator/content-writer-tool";

export const metadata: Metadata = {
  title: "Content Writer",
  description:
    "Write blog posts, social captions, emails, and scripts powered by your saved Google Gemini or OpenAI API key.",
};

export default function Page() {
  return <ContentWriterTool />;
}
