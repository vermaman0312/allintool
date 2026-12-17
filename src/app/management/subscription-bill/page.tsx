import type { Metadata } from "next";
import { SubscriptionBillTool } from "@/tools/management/subscription-bill-tool";

export const metadata: Metadata = {
  title: "Subscription & Bill Manager",
  description: "Track OTT, Wi-Fi, gym and app subscriptions with renewal countdowns and cancel-before-renewal reminders.",
};

export default function Page() {
  return <SubscriptionBillTool />;
}
