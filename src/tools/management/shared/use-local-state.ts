"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_PREFIX = "pryzkit:mgmt:";

/** Generates a compact unique ID safe in all browser contexts. */
export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** LocalStorage-backed state hook with safe SSR & React-Compiler-friendly hydration. */
export function useManagementState<T>(key: string, defaultValue: T) {
  const fullKey = `${STORAGE_PREFIX}${key}:v1`;
  const [data, setDataState] = useState<T>(defaultValue);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(fullKey);
        if (raw) {
          const parsed = JSON.parse(raw) as T;
          setDataState(parsed);
        }
      } catch {
        // Ignore corrupt localStorage entries
      }
      setHydrated(true);
    });
    return () => cancelAnimationFrame(id);
  }, [fullKey]);

  const setData = useCallback(
    (updater: T | ((prev: T) => T)) => {
      setDataState((prev) => {
        const next = typeof updater === "function" ? (updater as (p: T) => T)(prev) : updater;
        try {
          localStorage.setItem(fullKey, JSON.stringify(next));
        } catch {
          // Storage full or unavailable
        }
        return next;
      });
    },
    [fullKey],
  );

  const resetData = useCallback(
    (nextValue?: T) => {
      const value = nextValue ?? defaultValue;
      setDataState(value);
      try {
        localStorage.removeItem(fullKey);
      } catch {
        // ignore
      }
    },
    [defaultValue, fullKey],
  );

  return { data, setData, resetData, hydrated };
}

/** Returns current YYYY-MM-DD in local time after client mount (avoids SSR clock issues). */
export function useTodayIso(): string {
  const [today, setToday] = useState("");
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      setToday(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return today;
}

/** Difference in whole calendar days: (toIso - fromIso). Returns null if either is empty/invalid. */
export function diffDaysIso(fromIso: string, toIso: string): number | null {
  if (!fromIso || !toIso) return null;
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/** Adds `days` to an ISO YYYY-MM-DD string in UTC and returns YYYY-MM-DD. */
export function addDaysIso(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}
