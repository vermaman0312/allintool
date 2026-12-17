import type { Metadata } from "next";
import { ImageGeneratorTool } from "@/tools/ai-generator/image-generator-tool";

export const metadata: Metadata = {
  title: "Image Generator",
  description:
    "Create AI artwork and restyle images using your configured Google Gemini or OpenAI API key.",
};

export default function Page() {
  return <ImageGeneratorTool />;
}
