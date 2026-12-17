import type { CSSProperties } from "react";
import type { Tone } from "./nav-data";

/**
 * Sets `--tone` on an element so its children can use `text-(--tone)`,
 * `bg-(--tone)/12` and so on. The value follows the light/dark theme.
 */
export function toneStyle(tone: Tone): CSSProperties {
  return { "--tone": `var(--tone-${tone})` } as CSSProperties;
}

/**
 * Deep gradients for banners with white text. They are the same in both
 * themes, dark enough for white text, and bright enough to pop on charcoal.
 */
export const toneGradient: Record<Tone, string> = {
  brand: "from-[#4256e6] to-[#26309a]",
  video: "from-[#e11d58] to-[#8a1036]",
  audio: "from-[#7c3aed] to-[#3f1d8f]",
  pdf: "from-[#dc4a0c] to-[#8f2a07]",
  image: "from-[#0784a3] to-[#0b4a73]",
  ai: "from-[#a21caf] to-[#4c1d95]",
  games: "from-[#15803d] to-[#0b5560]",
  calculator: "from-[#2563eb] to-[#1e3a8a]",
  convertor: "from-[#0d9488] to-[#134e4a]",
  generator: "from-[#d97706] to-[#78350f]",
  management: "from-[#4f46e5] to-[#1e1b4b]",
};
