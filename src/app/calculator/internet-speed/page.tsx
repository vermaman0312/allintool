import type { Metadata } from "next";
import { InternetSpeedTool } from "@/tools/calculator/internet-speed-tool";

export const metadata: Metadata = {
  title: "Internet Speed",
  description: "Measure live download speed, latency, and jitter directly from your browser.",
};

export default function Page() {
  return <InternetSpeedTool />;
}
