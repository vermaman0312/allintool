// Validation for every incoming Socket.IO payload. Never trust the client.

export class GameError extends Error {}

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g;

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function requireObject(v: unknown): Record<string, unknown> {
  if (!isObject(v)) throw new GameError("Invalid request.");
  return v;
}

/** Trimmed, single-line text without control characters. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function requireText(v: unknown, max: number, label: string): string {
  const text = cleanText(v, max);
  if (!text) throw new GameError(`${label} is required.`);
  return text;
}

export function requireInt(v: unknown, min: number, max: number, label: string): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new GameError(`${label} must be between ${min} and ${max}.`);
  }
  return v;
}

export function optionalString(v: unknown, max: number): string | undefined {
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : undefined;
}

export function requireLetter(v: unknown): string {
  if (typeof v !== "string" || !/^[A-Za-z]$/.test(v)) throw new GameError("Pick a letter from A to Z.");
  return v.toUpperCase();
}
