import { useSyncExternalStore } from "react";

// The visitor's display name. Asked for once, on the first visit, and kept in
// localStorage so it shows in the sidebar on every page after that.

export const USER_NAME_KEY = "user:name";
export const USER_NAME_MAX = 24;
const CHANGE_EVENT = "user-name-change";

// Used when localStorage is unavailable (e.g. blocked by the browser), so the
// name still sticks for the current visit.
let memoryName = "";

export function cleanUserName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, USER_NAME_MAX);
}

export function readUserName(): string {
  try {
    return cleanUserName(window.localStorage.getItem(USER_NAME_KEY) ?? "") || memoryName;
  } catch {
    return memoryName;
  }
}

export function saveUserName(value: string) {
  const name = cleanUserName(value);
  memoryName = name;
  try {
    window.localStorage.setItem(USER_NAME_KEY, name);
  } catch {
    // Storage blocked: keep the in-memory copy.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * The saved name, `""` when there is none yet, or `undefined` while the page
 * is still being rendered on the server / hydrating (storage not read yet).
 */
export function useUserName(): string | undefined {
  return useSyncExternalStore(subscribe, readUserName, () => undefined);
}

/** "Aman Verma" → "AV", "aman" → "A". */
export function initialsOf(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
