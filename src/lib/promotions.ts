import { Megaphone, PenLine, type LucideIcon } from "lucide-react";
import { newTools, type Tone } from "./nav-data";

// Ads shown on the home page.
//
// - "new": generated from every tool marked `isNew` in nav-data.ts, so a
//   launch shows up here automatically.
// - "featured": hand-picked promos for existing tools.
// - "sponsored": paid ad slots. These are placeholders: swap in a real
//   advertiser's copy and link (and the email address) before going live.

export type PromotionKind = "new" | "featured" | "sponsored";

export type Promotion = {
  id: string;
  kind: PromotionKind;
  title: string;
  text: string;
  cta: string;
  href: string;
  tone: Tone;
  icon: LucideIcon;
  /** Label of the tool's group, e.g. "Audio Manager". */
  context?: string;
  /** Opens outside the app (mailto: or another site). */
  external?: boolean;
};

const ADS_CONTACT = "mailto:ads@example.com?subject=Advertising%20on%20All%20In%20Tools";

export const newToolPromotions: Promotion[] = newTools.map(({ tool, group }) => ({
  id: `new:${tool.href}`,
  kind: "new",
  title: tool.promo?.title ?? `New: ${tool.label}`,
  text: tool.promo?.text ?? tool.description,
  cta: `Try ${tool.label}`,
  href: tool.href,
  tone: group.tone,
  icon: tool.icon,
  context: group.label,
}));

export const featuredPromotions: Promotion[] = [
  {
    id: "featured:content-writer",
    kind: "featured",
    title: "Write faster with AI",
    text: "Captions, blog posts and emails drafted in seconds. Edit the result and copy it anywhere.",
    cta: "Open Content Writer",
    href: "/ai-generator/content-writer",
    tone: "ai",
    icon: PenLine,
    context: "AI Generator",
  },
];

export const sponsoredSlots = {
  carousel: {
    id: "sponsored:carousel",
    kind: "sponsored",
    title: "Your brand could be here",
    text: "Put your product in front of people who create, convert and play every day.",
    cta: "Advertise with us",
    href: ADS_CONTACT,
    tone: "brand",
    icon: Megaphone,
    external: true,
  },
  inline: {
    id: "sponsored:inline",
    kind: "sponsored",
    title: "Advertise on All In Tools",
    text: "Native ad space between the tools people use most. Reach them right when they need you.",
    cta: "Get in touch",
    href: ADS_CONTACT,
    tone: "brand",
    icon: Megaphone,
    external: true,
  },
} satisfies Record<string, Promotion>;

/** Slides for the home page carousel: launches first, then promos, then the ad. */
export const carouselPromotions: Promotion[] = [
  ...newToolPromotions,
  ...featuredPromotions,
  sponsoredSlots.carousel,
];

export const kindLabel: Record<PromotionKind, string> = {
  new: "New tool",
  featured: "Featured",
  sponsored: "Sponsored",
};
