import type { Metadata } from "next";
import { HomeShiftingTool } from "@/tools/management/home-shifting-tool";

export const metadata: Metadata = {
  title: "Home Shifting / Relocation Manager",
  description: "Room-by-room moving box inventory, address & utility transfer checklist and packer/mover quote comparison.",
};

export default function Page() {
  return <HomeShiftingTool />;
}
