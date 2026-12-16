"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Notice, OptionGroup, Panel, ToolHeader } from "../shared/ui";

type Mode = "duration" | "diff";

function formatDuration(totalSeconds: number) {
  const sign = totalSeconds < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(totalSeconds));
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;
  return {
    sign,
    days,
    hours,
    minutes,
    seconds,
    formatted: `${sign}${days ? `${days}d ` : ""}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    totalHours: (totalSeconds / 3600).toFixed(2),
    totalMinutes: (totalSeconds / 60).toFixed(1),
  };
}

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TimeCalculatorTool() {
  const [mode, setMode] = useState<Mode>("duration");
  const [op, setOp] = useState<"add" | "sub">("add");

  const [a, setA] = useState({ d: 0, h: 2, m: 45, s: 0 });
  const [b, setB] = useState({ d: 0, h: 1, m: 30, s: 15 });

  const [startIso, setStartIso] = useState("");
  const [endIso, setEndIso] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const now = Date.now();
      setStartIso((prev) => prev || toLocalDateTimeInput(new Date(now)));
      setEndIso((prev) => prev || toLocalDateTimeInput(new Date(now + 3_600_000 * 5)));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const toSeconds = (x: typeof a) => x.d * 86400 + x.h * 3600 + x.m * 60 + x.s;
  const durationResult = formatDuration(op === "add" ? toSeconds(a) + toSeconds(b) : toSeconds(a) - toSeconds(b));

  const startMs = startIso ? new Date(startIso).getTime() : NaN;
  const endMs = endIso ? new Date(endIso).getTime() : NaN;
  const diffValid = Number.isFinite(startMs) && Number.isFinite(endMs);
  const diffResult = diffValid ? formatDuration(Math.round((endMs - startMs) / 1000)) : null;

  const activeResult = mode === "duration" ? durationResult : diffResult;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Clock}
        tone="calculator"
        title="Time Calculator"
        description="Add or subtract days, hours, minutes, and seconds, or find the exact gap between two dates."
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <OptionGroup
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "duration", label: "Add / Subtract Time" },
            { value: "diff", label: "Difference Between Dates" },
          ]}
        />

        {mode === "duration" ? (
          <div className="flex flex-col gap-4">
            <OptionGroup
              label="Operation"
              value={op}
              onChange={setOp}
              options={[
                { value: "add", label: "Add (+)" },
                { value: "sub", label: "Subtract (-)" },
              ]}
            />
            {[
              { label: "First duration", state: a, set: setA },
              { label: "Second duration", state: b, set: setB },
            ].map((row) => (
              <div key={row.label} className="flex flex-col gap-2">
                <p className="text-sm font-medium text-sidebar-fg-strong">{row.label}</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      { key: "d", label: "Days" },
                      { key: "h", label: "Hours" },
                      { key: "m", label: "Minutes" },
                      { key: "s", label: "Seconds" },
                    ] as const
                  ).map(({ key, label }) => (
                    <label key={key} className="flex flex-col gap-1 text-xs text-sidebar-fg">
                      {label}
                      <input
                        type="number"
                        min={0}
                        value={row.state[key]}
                        onChange={(e) => row.set({ ...row.state, [key]: Math.max(0, Number(e.target.value) || 0) })}
                        className={toolInputClass}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Start date & time
              <input
                type="datetime-local"
                value={startIso}
                onChange={(e) => setStartIso(e.target.value)}
                className={toolInputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              End date & time
              <input
                type="datetime-local"
                value={endIso}
                onChange={(e) => setEndIso(e.target.value)}
                className={toolInputClass}
              />
            </label>
          </div>
        )}
      </Panel>

      {!activeResult ? (
        <Notice tone="warn">Enter valid start and end dates.</Notice>
      ) : (
        <Panel className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">Result</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-sidebar-fg-strong tabular-nums">
                {activeResult.formatted}
              </p>
            </div>
            <CopyButton text={activeResult.formatted} label="Copy result" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3">
              <p className="text-xs text-sidebar-fg">Breakdown</p>
              <p className="mt-1 text-base font-semibold text-sidebar-fg-strong">
                {activeResult.sign}
                {activeResult.days}d {activeResult.hours}h {activeResult.minutes}m {activeResult.seconds}s
              </p>
            </div>
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3">
              <p className="text-xs text-sidebar-fg">Total hours</p>
              <p className="mt-1 text-base font-semibold text-sidebar-fg-strong tabular-nums">
                {activeResult.totalHours} h
              </p>
            </div>
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3">
              <p className="text-xs text-sidebar-fg">Total minutes</p>
              <p className="mt-1 text-base font-semibold text-sidebar-fg-strong tabular-nums">
                {activeResult.totalMinutes} min
              </p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
