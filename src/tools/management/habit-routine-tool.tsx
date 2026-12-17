"use client";

import { useState } from "react";
import { Check, Flame, ListChecks, Plus, RotateCcw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import {
  ManagementShell,
  MgmtTabs,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { addDaysIso, uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type RoutineSlot = "Morning" | "Evening";
type Habit = { id: string; name: string; targetDaysPerWeek: number; completedDates: string[] };
type RoutineStep = { id: string; period: RoutineSlot; title: string; done: boolean };

type HabitState = {
  habits: Habit[];
  routines: RoutineStep[];
};

const DEFAULT_HABITS: HabitState = {
  habits: [
    { id: "hb1", name: "Drink 3L Water", targetDaysPerWeek: 7, completedDates: ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"] },
    { id: "hb2", name: "30m Workout / Walk", targetDaysPerWeek: 5, completedDates: ["2026-12-12", "2026-12-14", "2026-12-16"] },
    { id: "hb3", name: "Read 20 Pages", targetDaysPerWeek: 6, completedDates: ["2026-12-10", "2026-12-13", "2026-12-15", "2026-12-16"] },
  ],
  routines: [
    { id: "rt1", period: "Morning", title: "Hydrate + 5 min sunlight & stretching", done: true },
    { id: "rt2", period: "Morning", title: "Plan top 3 priorities before checking messages", done: false },
    { id: "rt3", period: "Evening", title: "Zero screens 30 mins before sleep", done: false },
    { id: "rt4", period: "Evening", title: "Prepare clothes & workspace for tomorrow", done: false },
  ],
};

function computeStreak(dates: string[], anchorIso: string): number {
  if (!anchorIso) return 0;
  const set = new Set(dates);
  let cursor = set.has(anchorIso) ? anchorIso : addDaysIso(anchorIso, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

type Tab = "habits" | "routines" | "heatmap";

export function HabitRoutineTool() {
  const { data, setData, resetData } = useManagementState("habit-routine", DEFAULT_HABITS);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("habits");
  const [heatmapWindow, setHeatmapWindow] = useState<7 | 28>(28);

  const [newHabit, setNewHabit] = useState("");
  const [newTarget, setNewTarget] = useState(6);

  const [rPeriod, setRPeriod] = useState<RoutineSlot>("Morning");
  const [rTitle, setRTitle] = useState("");

  const activeAnchor = todayIso || "2026-12-17";
  const calendarDays = Array.from({ length: heatmapWindow }, (_, idx) =>
    addDaysIso(activeAnchor, -(heatmapWindow - 1 - idx)),
  );

  const completedToday = data.habits.filter((h) => todayIso && h.completedDates.includes(todayIso)).length;
  const bestStreak = data.habits.reduce((best, h) => Math.max(best, computeStreak(h.completedDates, todayIso)), 0);
  const morningDone = data.routines.filter((r) => r.period === "Morning" && r.done).length;
  const morningTotal = data.routines.filter((r) => r.period === "Morning").length;
  const eveningDone = data.routines.filter((r) => r.period === "Evening" && r.done).length;
  const eveningTotal = data.routines.filter((r) => r.period === "Evening").length;

  const toggleDate = (habitId: string, dateIso: string) => {
    if (!dateIso) return;
    setData((d) => ({
      ...d,
      habits: d.habits.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateIso);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((dt) => dt !== dateIso)
            : [...h.completedDates, dateIso].sort(),
        };
      }),
    }));
  };

  return (
    <ManagementShell
      icon={ListChecks}
      title="Habit & Routine Manager"
      description="Build daily habit streaks, run morning & evening routine checklists and review weekly/monthly consistency heatmaps."
      onReset={() => resetData(DEFAULT_HABITS)}
    >
      <StatGrid
        items={[
          { label: "Checked Today", value: `${completedToday}/${data.habits.length}`, hint: todayIso || "Loading date...", tone: "primary" },
          { label: "Best Active Streak", value: `${bestStreak}d`, hint: "Consecutive days", tone: "success" },
          { label: "Morning Routine", value: `${morningDone}/${morningTotal}`, hint: "Start strong", tone: "warn" },
          { label: "Evening Routine", value: `${eveningDone}/${eveningTotal}`, hint: "Wind down clean", tone: "default" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "habits", label: "Daily Habits & Streaks", count: data.habits.length },
          { value: "routines", label: "Morning & Evening Routines", count: data.routines.length },
          { value: "heatmap", label: "Consistency Heatmap", count: `${heatmapWindow}d` },
        ]}
      />

      {tab === "habits" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newHabit.trim()) return;
              setData((d) => ({
                ...d,
                habits: [...d.habits, { id: uid("hb"), name: newHabit.trim(), targetDaysPerWeek: Math.min(7, Math.max(1, newTarget)), completedDates: [] }],
              }));
              setNewHabit("");
            }}
            className="grid gap-2 sm:grid-cols-[1.6fr_130px_auto]"
          >
            <input className={mgmtInputClass} placeholder="New daily habit (Meditation, Walk 8k steps...)" value={newHabit} onChange={(e) => setNewHabit(e.target.value)} />
            <input type="number" min={1} max={7} className={mgmtInputClass} value={newTarget} onChange={(e) => setNewTarget(Number(e.target.value) || 5)} title="Days/week goal" />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Habit
            </Button>
          </form>

          <div className="mt-4 flex flex-col gap-3">
            {data.habits.map((h) => {
              const doneToday = Boolean(todayIso && h.completedDates.includes(todayIso));
              const streak = computeStreak(h.completedDates, todayIso);
              const last7 = Array.from({ length: 7 }, (_, i) => addDaysIso(activeAnchor, -(6 - i)));
              return (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleDate(h.id, todayIso)}
                      className={cn(
                        "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border font-semibold transition-colors",
                        doneToday ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar hover:border-primary",
                      )}
                      aria-label={`Mark ${h.name} today`}
                    >
                      <Check className="size-4" strokeWidth={2.5} aria-hidden />
                    </button>
                    <div>
                      <p className="font-semibold text-sidebar-fg-strong">{h.name}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-sidebar-fg">
                        <span className="inline-flex items-center gap-1 font-semibold text-warn">
                          <Flame className="size-3.5" aria-hidden />
                          {streak}d streak
                        </span>
                        <span>· Goal {h.targetDaysPerWeek}/wk</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      {last7.map((dIso) => {
                        const hit = h.completedDates.includes(dIso);
                        return (
                          <button
                            key={dIso}
                            type="button"
                            title={dIso}
                            onClick={() => toggleDate(h.id, dIso)}
                            className={cn(
                              "size-7 cursor-pointer rounded-lg border text-[10px] font-bold transition-colors",
                              hit ? "border-primary bg-primary text-primary-fg" : "border-sidebar-border bg-sidebar text-sidebar-fg hover:border-primary/40",
                            )}
                          >
                            {dIso.slice(8)}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete habit"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "routines" && (
        <div className="flex flex-col gap-4 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rTitle.trim()) return;
                setData((d) => ({ ...d, routines: [...d.routines, { id: uid("rt"), period: rPeriod, title: rTitle.trim(), done: false }] }));
                setRTitle("");
              }}
              className="grid flex-1 gap-2 sm:grid-cols-[130px_1fr_auto]"
            >
              <select className={mgmtSelectClass} value={rPeriod} onChange={(e) => setRPeriod(e.target.value as RoutineSlot)}>
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
              </select>
              <input className={mgmtInputClass} placeholder="Routine step..." value={rTitle} onChange={(e) => setRTitle(e.target.value)} />
              <Button type="submit" size="md">
                <Plus className="size-4" aria-hidden />
                Add Step
              </Button>
            </form>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setData((d) => ({ ...d, routines: d.routines.map((r) => ({ ...r, done: false })) }))}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Uncheck All for New Day
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(["Morning", "Evening"] as RoutineSlot[]).map((slot) => (
              <section key={slot} className="rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <h3 className="mb-3 text-sm font-semibold text-sidebar-fg-strong">{slot} Routine</h3>
                <ul className="flex flex-col gap-2">
                  {data.routines
                    .filter((r) => r.period === slot)
                    .map((r) => (
                      <li key={r.id} className="flex items-center gap-3 rounded-xl bg-sidebar px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setData((d) => ({
                              ...d,
                              routines: d.routines.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)),
                            }))
                          }
                          className={cn(
                            "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border",
                            r.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                          )}
                        >
                          {r.done && <Check className="size-3" strokeWidth={3} aria-hidden />}
                        </button>
                        <span className={cn("flex-1 text-sm", r.done && "line-through opacity-60")}>{r.title}</span>
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== r.id) }))}
                          className="cursor-pointer rounded p-1 text-sidebar-fg hover:text-danger"
                          aria-label="Remove routine step"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      {tab === "heatmap" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-sidebar-fg-strong">Consistency Heatmap</h3>
              <p className="text-xs text-sidebar-fg">Darker cells show more habits completed on that calendar day.</p>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" variant={heatmapWindow === 7 ? "primary" : "soft"} onClick={() => setHeatmapWindow(7)}>
                Weekly (7d)
              </Button>
              <Button size="sm" variant={heatmapWindow === 28 ? "primary" : "soft"} onClick={() => setHeatmapWindow(28)}>
                Monthly (28d)
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((dayIso) => {
              const total = Math.max(1, data.habits.length);
              const hits = data.habits.filter((h) => h.completedDates.includes(dayIso)).length;
              const ratio = hits / total;
              return (
                <div
                  key={dayIso}
                  title={`${dayIso}: ${hits}/${data.habits.length} habits`}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-xl border p-2 text-center transition-colors",
                    ratio === 0 && "border-sidebar-border bg-sidebar-accent/40 text-sidebar-fg",
                    ratio > 0 && ratio < 0.5 && "border-primary/25 bg-primary/15 text-sidebar-fg-strong",
                    ratio >= 0.5 && ratio < 1 && "border-primary/50 bg-primary/45 text-sidebar-fg-strong",
                    ratio >= 1 && "border-primary bg-primary text-primary-fg",
                  )}
                >
                  <span className="text-[11px] font-semibold tabular-nums">{dayIso.slice(5)}</span>
                  <span className="text-[10px] opacity-85">{hits}/{data.habits.length}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <StatusPill tone="neutral">0%: Rest / Missed</StatusPill>
            <StatusPill tone="primary">1–99%: Partial</StatusPill>
            <StatusPill tone="success">100%: All Habits Done</StatusPill>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
