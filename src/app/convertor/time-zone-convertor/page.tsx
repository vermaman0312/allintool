import type { Metadata } from "next";
import { TimeZoneConvertorTool } from "@/tools/convertor/time-zone-convertor-tool";

export const metadata: Metadata = {
  title: "Time Zone Convertor",
  description: "Convert dates and times across global time zones with daylight saving support.",
};

export default function Page() {
  return <TimeZoneConvertorTool />;
}
