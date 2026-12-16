"use client";

import { useEffect, useState } from "react";
import { Cake } from "lucide-react";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Notice, Panel, ToolHeader } from "../shared/ui";

function formatDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function DobCalculatorTool() {
  const [dob, setDob] = useState("2000-01-15");
  const [target, setTarget] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setTarget((prev) => prev || formatDateInput(new Date()));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const birthDate = parseDateOnly(dob);
  const targetDate = parseDateOnly(target);
  const valid = Boolean(birthDate && targetDate && targetDate >= birthDate);

  let years = 0;
  let months = 0;
  let days = 0;
  let totalDays = 0;
  let totalWeeks = 0;
  let totalMonths = 0;
  let totalHours = 0;
  let nextBirthdayDays = 0;
  let bornWeekday = "";

  if (birthDate && targetDate && targetDate >= birthDate) {
    years = targetDate.getFullYear() - birthDate.getFullYear();
    months = targetDate.getMonth() - birthDate.getMonth();
    days = targetDate.getDate() - birthDate.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(targetDate.getFullYear(), targetDate.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const ms = targetDate.getTime() - birthDate.getTime();
    totalDays = Math.floor(ms / 86_400_000);
    totalWeeks = Math.floor(totalDays / 7);
    totalMonths = years * 12 + months;
    totalHours = totalDays * 24;
    bornWeekday = birthDate.toLocaleDateString(undefined, { weekday: "long" });

    let next = new Date(targetDate.getFullYear(), birthDate.getMonth(), birthDate.getDate());
    if (next < targetDate) {
      next = new Date(targetDate.getFullYear() + 1, birthDate.getMonth(), birthDate.getDate());
    }
    nextBirthdayDays = Math.ceil((next.getTime() - targetDate.getTime()) / 86_400_000);
  }

  const summary = valid
    ? `${years} years, ${months} months, ${days} days (${totalDays.toLocaleString()} total days)`
    : "";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Cake}
        tone="calculator"
        title="DOB Calculator"
        description="Calculate exact age in years, months, days, total days lived, and next birthday countdown."
        privacyNote={null}
      />

      <Panel className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dob-input" className="text-sm font-medium text-sidebar-fg-strong">
            Date of birth
          </label>
          <input
            id="dob-input"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className={toolInputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dob-target" className="text-sm font-medium text-sidebar-fg-strong">
            Calculate age on
          </label>
          <input
            id="dob-target"
            type="date"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={toolInputClass}
          />
        </div>
      </Panel>

      {!valid ? (
        <Notice tone="warn">Select a valid date of birth on or before the target date.</Notice>
      ) : (
        <Panel className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">Exact age</p>
              <p className="mt-1 text-2xl font-semibold text-sidebar-fg-strong sm:text-3xl">
                {years} years, {months} months, {days} days
              </p>
            </div>
            <CopyButton text={summary} label="Copy summary" />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Total months", value: totalMonths.toLocaleString() },
              { label: "Total weeks", value: totalWeeks.toLocaleString() },
              { label: "Total days", value: totalDays.toLocaleString() },
              { label: "Total hours", value: totalHours.toLocaleString() },
              { label: "Born on", value: bornWeekday },
              {
                label: "Next birthday",
                value: nextBirthdayDays === 0 ? "Today!" : `${nextBirthdayDays} days`,
              },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3.5">
                <p className="text-xs text-sidebar-fg">{stat.label}</p>
                <p className="mt-1 text-lg font-semibold text-sidebar-fg-strong tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
