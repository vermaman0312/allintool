"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Dumbbell, Plus, Trash2 } from "lucide-react";
import { Button } from "../shared/ui";
import {
  Field,
  ManagementShell,
  MgmtTabs,
  StatGrid,
  StatusPill,
  mgmtInputClass,
} from "./shared/mgmt-ui";
import { uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type Weekday = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
const DAYS: Weekday[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type SplitDay = { focus: string; exercises: string };
type SetLog = { id: string; date: string; exercise: string; sets: number; reps: number; weightKg: number };
type BodyMetric = { id: string; date: string; weightKg: number; waistCm: number; bodyFatPct: number | null };

type WorkoutState = {
  heightCm: number;
  split: Record<Weekday, SplitDay>;
  logs: SetLog[];
  bodyLogs: BodyMetric[];
};

const DEFAULT_WORKOUT: WorkoutState = {
  heightCm: 174,
  split: {
    Mon: { focus: "Push (Chest, Shoulders, Triceps)", exercises: "Bench Press, Overhead Press, Lateral Raises, Tricep Pushdowns" },
    Tue: { focus: "Pull (Back, Biceps)", exercises: "Pull-ups, Barbell Row, Face Pulls, Hammer Curls" },
    Wed: { focus: "Legs & Core", exercises: "Back Squats, Romanian Deadlift, Calf Raises, Hanging Leg Raises" },
    Thu: { focus: "Active Recovery / Zone 2 Cardio", exercises: "35 min brisk walk or cycling + hip mobility" },
    Fri: { focus: "Upper Hypertrophy", exercises: "Incline DB Press, Seated Cable Row, Arnold Press, Bicep 21s" },
    Sat: { focus: "Lower & Conditioning", exercises: "Walking Lunges, Kettlebell Swings, Farmer Carry" },
    Sun: { focus: "Rest & Stretching", exercises: "Foam rolling + light walk" },
  },
  logs: [
    { id: "lg1", date: "2026-12-14", exercise: "Bench Press", sets: 4, reps: 8, weightKg: 65 },
    { id: "lg2", date: "2026-12-15", exercise: "Pull-ups", sets: 4, reps: 10, weightKg: 70 },
    { id: "lg3", date: "2026-12-16", exercise: "Back Squat", sets: 4, reps: 8, weightKg: 85 },
  ],
  bodyLogs: [
    { id: "bm1", date: "2026-11-15", weightKg: 73.2, waistCm: 84, bodyFatPct: 19.5 },
    { id: "bm2", date: "2026-12-01", weightKg: 72.1, waistCm: 82.5, bodyFatPct: 18.6 },
    { id: "bm3", date: "2026-12-15", weightKg: 71.0, waistCm: 81.0, bodyFatPct: 17.8 },
  ],
};

function bmiBadge(bmi: number): { label: string; tone: "warn" | "success" | "danger" } {
  if (bmi < 18.5) return { label: `${bmi.toFixed(1)} · Underweight`, tone: "warn" };
  if (bmi < 25) return { label: `${bmi.toFixed(1)} · Normal`, tone: "success" };
  if (bmi < 30) return { label: `${bmi.toFixed(1)} · Overweight`, tone: "warn" };
  return { label: `${bmi.toFixed(1)} · Obesity`, tone: "danger" };
}

type Tab = "split" | "logs" | "body";

export function WorkoutFitnessTool() {
  const { data, setData, resetData } = useManagementState("workout-fitness", DEFAULT_WORKOUT);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("split");

  const [exName, setExName] = useState("");
  const [exSets, setExSets] = useState(4);
  const [exReps, setExReps] = useState(10);
  const [exWeight, setExWeight] = useState(40);
  const [exDate, setExDate] = useState("");

  const [bmDate, setBmDate] = useState("");
  const [bmWeight, setBmWeight] = useState("70.5");
  const [bmWaist, setBmWaist] = useState("80");
  const [bmFat, setBmFat] = useState("17.5");

  const latestBody = data.bodyLogs[data.bodyLogs.length - 1];
  const heightM = data.heightCm / 100;
  const currentBmi = latestBody && heightM > 0 ? latestBody.weightKg / (heightM * heightM) : 0;
  const bmiStatus = bmiBadge(currentBmi);

  const totalVolume = data.logs.reduce((s, l) => s + l.sets * l.reps * l.weightKg, 0);

  return (
    <ManagementShell
      icon={Dumbbell}
      title="Workout & Fitness Manager"
      description="Organize your 7-day workout split, log sets/reps/weights and track body weight & BMI alongside the Pryzkit BMI Calculator."
      onReset={() => resetData(DEFAULT_WORKOUT)}
      actions={
        <Link
          href="/calculator/bmi-calculator"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-primary px-3.5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-fg"
        >
          <Activity className="size-3.5" aria-hidden />
          Open BMI Calculator
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      }
    >
      <StatGrid
        items={[
          { label: "Logged Sessions", value: `${data.logs.length}`, hint: "Exercise entries", tone: "primary" },
          { label: "Total Volume Lifted", value: `${totalVolume.toLocaleString()} kg`, hint: "Sets × Reps × Kg", tone: "default" },
          { label: "Latest Weight", value: latestBody ? `${latestBody.weightKg} kg` : "—", hint: latestBody ? `Waist ${latestBody.waistCm} cm` : "Add measurement", tone: "success" },
          { label: "Live BMI", value: currentBmi > 0 ? currentBmi.toFixed(1) : "—", hint: currentBmi > 0 ? bmiStatus.label : "Set height & weight", tone: bmiStatus.tone },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "split", label: "Weekly Workout Split", count: 7 },
          { value: "logs", label: "Sets / Reps / Weight Log", count: data.logs.length },
          { value: "body", label: "Body Progress & BMI", count: data.bodyLogs.length },
        ]}
      />

      {tab === "split" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((day) => (
            <div key={day} className="flex flex-col gap-2.5 rounded-3xl border border-sidebar-border bg-sidebar p-4">
              <div className="flex items-center justify-between">
                <StatusPill tone="primary">{day}</StatusPill>
              </div>
              <Field label="Muscle / Focus">
                <input
                  className={mgmtInputClass}
                  value={data.split[day].focus}
                  onChange={(e) =>
                    setData((d) => ({
                      ...d,
                      split: { ...d.split, [day]: { ...d.split[day], focus: e.target.value } },
                    }))
                  }
                />
              </Field>
              <Field label="Exercises">
                <textarea
                  rows={2}
                  className="w-full rounded-xl border border-sidebar-border bg-sidebar p-2.5 text-xs text-sidebar-fg-strong outline-none focus:border-primary"
                  value={data.split[day].exercises}
                  onChange={(e) =>
                    setData((d) => ({
                      ...d,
                      split: { ...d.split, [day]: { ...d.split[day], exercises: e.target.value } },
                    }))
                  }
                />
              </Field>
            </div>
          ))}
        </div>
      )}

      {tab === "logs" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!exName.trim()) return;
              setData((d) => ({
                ...d,
                logs: [
                  {
                    id: uid("lg"),
                    date: exDate || todayIso || "2026-12-17",
                    exercise: exName.trim(),
                    sets: Math.max(1, exSets),
                    reps: Math.max(1, exReps),
                    weightKg: Math.max(0, exWeight),
                  },
                  ...d.logs,
                ],
              }));
              setExName("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_90px_90px_100px_145px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Exercise (Bench Press, Squat...)" value={exName} onChange={(e) => setExName(e.target.value)} />
            <input type="number" min={1} className={mgmtInputClass} value={exSets} onChange={(e) => setExSets(Number(e.target.value) || 1)} title="Sets" placeholder="Sets" />
            <input type="number" min={1} className={mgmtInputClass} value={exReps} onChange={(e) => setExReps(Number(e.target.value) || 1)} title="Reps" placeholder="Reps" />
            <input type="number" min={0} className={mgmtInputClass} value={exWeight} onChange={(e) => setExWeight(Number(e.target.value) || 0)} title="Weight (kg)" placeholder="Kg" />
            <input type="date" className={mgmtInputClass} value={exDate || todayIso} onChange={(e) => setExDate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log Set
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Exercise</th>
                  <th className="py-2 pr-3">Sets × Reps</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2 pr-3">Volume</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((l) => (
                  <tr key={l.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3 text-xs text-sidebar-fg tabular-nums">{l.date}</td>
                    <td className="py-2.5 pr-3 font-semibold text-sidebar-fg-strong">{l.exercise}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{l.sets} × {l.reps}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{l.weightKg} kg</td>
                    <td className="py-2.5 pr-3">
                      <StatusPill tone="primary">{(l.sets * l.reps * l.weightKg).toLocaleString()} kg</StatusPill>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setData((d) => ({ ...d, logs: d.logs.filter((x) => x.id !== l.id) }))}
                        className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                        aria-label="Delete workout log"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "body" && (
        <div className="flex flex-col gap-4 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
            <Field label="Your Height (cm) for Automatic BMI" className="w-48">
              <input
                type="number"
                className={mgmtInputClass}
                value={data.heightCm}
                onChange={(e) => setData((d) => ({ ...d, heightCm: Math.max(80, Number(e.target.value) || 170) }))}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              {currentBmi > 0 && <StatusPill tone={bmiStatus.tone}>Current BMI: {bmiStatus.label}</StatusPill>}
              <Link href="/calculator/bmi-calculator" className="text-xs font-semibold text-primary hover:underline">
                Need Imperial / Healthy Range? Open BMI Calculator →
              </Link>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const w = Number(bmWeight);
              if (!Number.isFinite(w) || w <= 0) return;
              setData((d) => ({
                ...d,
                bodyLogs: [
                  ...d.bodyLogs,
                  {
                    id: uid("bm"),
                    date: bmDate || todayIso || "2026-12-17",
                    weightKg: w,
                    waistCm: Math.max(0, Number(bmWaist) || 0),
                    bodyFatPct: bmFat ? Number(bmFat) : null,
                  },
                ].sort((a, b) => a.date.localeCompare(b.date)),
              }));
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[150px_130px_130px_130px_auto]"
          >
            <input type="date" className={mgmtInputClass} value={bmDate || todayIso} onChange={(e) => setBmDate(e.target.value)} />
            <input type="number" step="0.1" className={mgmtInputClass} placeholder="Weight (kg)" value={bmWeight} onChange={(e) => setBmWeight(e.target.value)} />
            <input type="number" step="0.1" className={mgmtInputClass} placeholder="Waist (cm)" value={bmWaist} onChange={(e) => setBmWaist(e.target.value)} />
            <input type="number" step="0.1" className={mgmtInputClass} placeholder="Body fat %" value={bmFat} onChange={(e) => setBmFat(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log Check-in
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2 pr-3">Waist</th>
                  <th className="py-2 pr-3">Body Fat</th>
                  <th className="py-2 pr-3">Calculated BMI</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.bodyLogs.map((b) => {
                  const rowBmi = heightM > 0 ? b.weightKg / (heightM * heightM) : 0;
                  const badge = bmiBadge(rowBmi);
                  return (
                    <tr key={b.id} className="border-b border-sidebar-border/60">
                      <td className="py-2.5 pr-3 text-xs text-sidebar-fg tabular-nums">{b.date}</td>
                      <td className="py-2.5 pr-3 font-semibold tabular-nums">{b.weightKg} kg</td>
                      <td className="py-2.5 pr-3 tabular-nums">{b.waistCm} cm</td>
                      <td className="py-2.5 pr-3 tabular-nums">{b.bodyFatPct !== null ? `${b.bodyFatPct}%` : "—"}</td>
                      <td className="py-2.5 pr-3">
                        <StatusPill tone={badge.tone}>{badge.label}</StatusPill>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, bodyLogs: d.bodyLogs.filter((x) => x.id !== b.id) }))}
                          className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                          aria-label="Delete check-in"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
