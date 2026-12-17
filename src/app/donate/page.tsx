import type { Metadata } from "next";
import { DonateScreen } from "@/components/donate-screen";

export const metadata: Metadata = {
  title: "Donate",
  description: "Support All In Tools via PayPal with zero ads and full privacy.",
};

export default function Page() {
  return <DonateScreen />;
}
