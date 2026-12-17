import { useSyncExternalStore } from "react";

export type AiProvider = "gemini" | "openai";

export const AI_STORAGE_KEYS = {
  provider: "allintools:ai:provider",
  gemini: "allintools:ai:gemini-api-key",
  openai: "allintools:ai:openai-api-key",
} as const;

const CHANGE_EVENT = "allintools-ai-keys-change";

export interface SavedAiKeys {
  provider: AiProvider;
  geminiKey: string;
  openaiKey: string;
}

const DEFAULT_KEYS: SavedAiKeys = { provider: "gemini", geminiKey: "", openaiKey: "" };
let cachedRaw = "";
let cachedSnapshot: SavedAiKeys = DEFAULT_KEYS;

function readRawSnapshot(): SavedAiKeys {
  if (typeof window === "undefined") return DEFAULT_KEYS;
  try {
    const rawProvider = window.localStorage.getItem(AI_STORAGE_KEYS.provider) ?? "";
    const gemini = (window.localStorage.getItem(AI_STORAGE_KEYS.gemini) ?? "").trim();
    const openai = (window.localStorage.getItem(AI_STORAGE_KEYS.openai) ?? "").trim();
    const signature = `${rawProvider}\u0000${gemini}\u0000${openai}`;
    if (signature === cachedRaw) return cachedSnapshot;
    const provider: AiProvider = rawProvider === "openai" ? "openai" : "gemini";
    cachedRaw = signature;
    cachedSnapshot = { provider, geminiKey: gemini, openaiKey: openai };
    return cachedSnapshot;
  } catch {
    return DEFAULT_KEYS;
  }
}

export function getSavedAiKeys(): SavedAiKeys {
  return readRawSnapshot();
}

export function saveAiKeys(keys: Partial<SavedAiKeys>): boolean {
  try {
    if (keys.provider === "gemini" || keys.provider === "openai") {
      window.localStorage.setItem(AI_STORAGE_KEYS.provider, keys.provider);
    }
    if (keys.geminiKey !== undefined) {
      const clean = keys.geminiKey.trim();
      if (clean) window.localStorage.setItem(AI_STORAGE_KEYS.gemini, clean);
      else window.localStorage.removeItem(AI_STORAGE_KEYS.gemini);
    }
    if (keys.openaiKey !== undefined) {
      const clean = keys.openaiKey.trim();
      if (clean) window.localStorage.setItem(AI_STORAGE_KEYS.openai, clean);
      else window.localStorage.removeItem(AI_STORAGE_KEYS.openai);
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function clearAiKeys(): void {
  try {
    window.localStorage.removeItem(AI_STORAGE_KEYS.provider);
    window.localStorage.removeItem(AI_STORAGE_KEYS.gemini);
    window.localStorage.removeItem(AI_STORAGE_KEYS.openai);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // ignore
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Reactive client hook returning active AI provider + saved browser keys. */
export function useAiConfig(): SavedAiKeys {
  return useSyncExternalStore(subscribe, readRawSnapshot, () => DEFAULT_KEYS);
}

/** Resolves the active API key for the selected provider (if any). */
export function getActiveApiKey(config: SavedAiKeys): string {
  return config.provider === "gemini" ? config.geminiKey : config.openaiKey;
}
