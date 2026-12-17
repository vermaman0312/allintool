import {
  Briefcase,
  ClipboardList,
  Dumbbell,
  Megaphone,
  PenLine,
  Plane,
  Wallet,
  type LucideIcon,
} from "lucide-react";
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

const ADS_CONTACT = "mailto:ads@example.com?subject=Advertising%20on%20Pryzkit";

export const newToolPromotions: Promotion[] = newTools
  .filter(({ tool }) => tool.showInCarousel !== false)
  .map(({ tool, group }) => ({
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

export const managementPromotions: Promotion[] = [
  {
    id: "mgmt:event-travel",
    kind: "new",
    title: "Plan weddings, trips, parties & festivals stress-free",
    text: "Ceremony checklists, RSVPs, split group expenses, decor lists and gift budgets — all saved privately on your device.",
    cta: "Open Event & Travel",
    href: "/management/wedding-planning",
    tone: "management",
    icon: Plane,
    context: "Management · Event & Travel",
  },
  {
    id: "mgmt:home-finance",
    kind: "new",
    title: "Master monthly budgets, bills, shifting & renovations",
    text: "Track category budgets with PDF/Excel export, catch renewal dates before billing, label moving boxes and log contractor quotes.",
    cta: "Open Home & Finance",
    href: "/management/monthly-budget",
    tone: "management",
    icon: Wallet,
    context: "Management · Home & Finance",
  },
  {
    id: "mgmt:work-study",
    kind: "new",
    title: "Level up freelance work, exams, jobs & content pipelines",
    text: "Generate quick client invoices, plot mock test scores, manage Kanban job pipelines and schedule weekly YouTube/Instagram posts.",
    cta: "Open Work & Career",
    href: "/management/freelance-client",
    tone: "management",
    icon: Briefcase,
    context: "Management · Work & Career",
  },
  {
    id: "mgmt:daily-health",
    kind: "new",
    title: "Build daily habits, meal plans, workouts & vehicle logs",
    text: "Visualize 30-day habit heatmaps, auto-build grocery lists from weekly meals, log lifts with live BMI, and track PUC/insurance expiry.",
    cta: "Open Daily Life & Health",
    href: "/management/habit-routine",
    tone: "management",
    icon: Dumbbell,
    context: "Management · Daily Life & Health",
  },
];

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
    title: "Advertise on Pryzkit",
    text: "Native ad space between the tools people use most. Reach them right when they need you.",
    cta: "Get in touch",
    href: ADS_CONTACT,
    tone: "brand",
    icon: Megaphone,
    external: true,
  },
  managementSpotlight: {
    id: "promo:management-suite",
    kind: "new",
    title: "New: 16 All-in-One Management Workspaces Live!",
    text: "Plan weddings & vacations, track budgets & subscriptions, organize freelance invoices, study plans, habits, meals, workouts & vehicles.",
    cta: "Explore Management",
    href: "/management/wedding-planning",
    tone: "management",
    icon: ClipboardList,
    context: "Utilities · Management Suite",
  },
} satisfies Record<string, Promotion>;

/** Slides for the home page carousel: launches first, then promos, then the ad. */
export const carouselPromotions: Promotion[] = [
  ...managementPromotions,
  ...newToolPromotions,
  ...featuredPromotions,
  sponsoredSlots.carousel,
];

export const kindLabel: Record<PromotionKind, string> = {
  new: "New tool",
  featured: "Featured",
  sponsored: "Sponsored",
};
