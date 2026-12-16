import type { LudoColor } from "./ludo-types";

export const LUDO_COLORS: readonly LudoColor[] = ["red", "green", "yellow", "blue"] as const;

export const COLOR_OFFSET: Record<LudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/** 8 safe outer-track squares (4 starting squares + 4 star squares). */
export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

export const STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

export const START_TRACK_COLOR: Record<number, LudoColor> = {
  0: "red",
  13: "green",
  26: "yellow",
  39: "blue",
};

export const COLOR_STYLE: Record<
  LudoColor,
  { label: string; fill: string; soft: string; border: string; text: string }
> = {
  red: { label: "Red", fill: "#e11d48", soft: "#ffe4e6", border: "#be123c", text: "#ffffff" },
  green: { label: "Green", fill: "#16a34a", soft: "#dcfce7", border: "#15803d", text: "#ffffff" },
  yellow: { label: "Yellow", fill: "#eab308", soft: "#fef9c3", border: "#ca8a04", text: "#1f2937" },
  blue: { label: "Blue", fill: "#2563eb", soft: "#dbeafe", border: "#1d4ed8", text: "#ffffff" },
};

/** Active colors for 2, 3, or 4 players (2P uses opposite corners). */
export function colorsForCount(count: number): LudoColor[] {
  if (count <= 2) return ["red", "yellow"];
  if (count === 3) return ["red", "green", "yellow"];
  return ["red", "green", "yellow", "blue"];
}

/**
 * 52 outer-track coordinates `[row, col]` in a 15×15 grid (0-indexed), clockwise:
 * Red starts at index 0 -> Green 13 -> Yellow 26 -> Blue 39.
 */
export const OUTER_TRACK_COORDS: readonly [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0],
];

/** 5-cell colored home column + center home triangle tip (index 5 = progress 56). */
export const HOME_STRETCH_COORDS: Record<LudoColor, readonly [number, number][]> = {
  red: [
    [7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6.35],
  ],
  green: [
    [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6.35, 7],
  ],
  yellow: [
    [7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 7.65],
  ],
  blue: [
    [13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [7.65, 7],
  ],
};

/** 4 token pad positions inside each color's 6×6 corner yard. */
export const YARD_SLOT_COORDS: Record<LudoColor, readonly [number, number][]> = {
  red: [
    [1.65, 1.65], [1.65, 3.35], [3.35, 1.65], [3.35, 3.35],
  ],
  green: [
    [1.65, 10.65], [1.65, 12.35], [3.35, 10.65], [3.35, 12.35],
  ],
  yellow: [
    [10.65, 10.65], [10.65, 12.35], [12.35, 10.65], [12.35, 12.35],
  ],
  blue: [
    [10.65, 1.65], [10.65, 3.35], [12.35, 1.65], [12.35, 3.35],
  ],
};

/** Converts player color + progress (0..50) into global outer-track index (0..51). */
export function toGlobalTrackIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (COLOR_OFFSET[color] + progress) % 52;
}

/** Returns fractional `[row, col]` center coordinates in the 15×15 grid for any token state. */
export function getTokenGridCoord(color: LudoColor, progress: number, tokenIdx: number): [number, number] {
  if (progress < 0) {
    return YARD_SLOT_COORDS[color][tokenIdx % 4];
  }
  if (progress <= 50) {
    const idx = toGlobalTrackIndex(color, progress)!;
    return OUTER_TRACK_COORDS[idx];
  }
  const stretchIdx = Math.min(5, progress - 51);
  return HOME_STRETCH_COORDS[color][stretchIdx];
}
