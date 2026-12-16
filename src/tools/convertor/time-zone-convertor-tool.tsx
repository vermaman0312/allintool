"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Globe } from "lucide-react";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Button, Panel, ToolHeader } from "../shared/ui";

const FALLBACK_ZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const WORLD_BOARD = ["UTC", "America/New_York", "Europe/London", "Asia/Dubai", "Asia/Kolkata", "Asia/Tokyo"];

function getTimeZones(): string[] {
  try {
    const supported = Intl.supportedValuesOf?.("timeZone");
    if (Array.isArray(supported) && supported.length > 0) return supported;
  } catch {
    // ignore
  }
  return FALLBACK_ZONES;
}

function nowDateTimeLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Converts a wall-clock YYYY-MM-DDTHH:mm string in `timeZone` to a UTC Date. */
function zonedWallClockToUtc(localStr: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localStr);
  if (!m) return null;
  const [, y, mo, d, h, min] = m.map(Number);
  const utcGuess = Date.UTC(y, mo - 1, d, h, min);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(utcGuess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const zonedMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  const offset = zonedMs - utcGuess;
  return new Date(utcGuess - offset);
}

function formatInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function TimeZoneConvertorTool() {
  const [zones, setZones] = useState<string[]>(FALLBACK_ZONES);
  const [dateTime, setDateTime] = useState("");
  const [fromZone, setFromZone] = useState("UTC");
  const [toZone, setToZone] = useState("America/New_York");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const supported = getTimeZones();
      const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setZones(supported);
      setDateTime(nowDateTimeLocal());
      setFromZone(supported.includes(localZone) ? localZone : "UTC");
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const instant = dateTime ? zonedWallClockToUtc(dateTime, fromZone) : null;
  const converted = dateTime ? (instant ? formatInZone(instant, toZone) : "Invalid date") : "—";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Globe}
        tone="convertor"
        title="Time Zone Convertor"
        description="Convert any date and time across global IANA time zones with automatic daylight-saving support."
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="flex min-w-60 flex-1 flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Date & time in source zone
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className={toolInputClass}
            />
          </label>
          <Button variant="soft" onClick={() => setDateTime(nowDateTimeLocal())}>
            Set to Now
          </Button>
        </div>

        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            From time zone
            <select value={fromZone} onChange={(e) => setFromZone(e.target.value)} className={toolInputClass}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </label>

          <div className="flex justify-center pb-1">
            <Button
              size="icon"
              variant="outline"
              aria-label="Swap time zones"
              onClick={() => {
                setFromZone(toZone);
                setToZone(fromZone);
              }}
            >
              <ArrowLeftRight className="size-4" aria-hidden />
            </Button>
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            To time zone
            <select value={toZone} onChange={(e) => setToZone(e.target.value)} className={toolInputClass}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
          <div>
            <p className="text-xs text-sidebar-fg">{toZone}</p>
            <p className="mt-0.5 text-xl font-semibold text-sidebar-fg-strong">{converted}</p>
          </div>
          <CopyButton text={`${converted} (${toZone})`} label="Copy time" />
        </div>
      </Panel>

      {instant && (
        <Panel className="flex flex-col gap-3">
          <h3 className="text-base font-semibold text-sidebar-fg-strong">World comparison</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {WORLD_BOARD.map((z) => (
              <div key={z} className="rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-3">
                <p className="truncate text-xs text-sidebar-fg">{z}</p>
                <p className="mt-1 text-sm font-semibold text-sidebar-fg-strong">{formatInZone(instant, z)}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
