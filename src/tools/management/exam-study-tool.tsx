"use client";

import { useState } from "react";
import { Check, GraduationCap, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import {
  EmptyBox,
  ManagementShell,
  MgmtTabs,
  ProgressMeter,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type Chapter = { id: string; subject: string; topic: string; done: boolean };
type StudySlot = { id: string; timeRange: string; subject: string; goal: string; done: boolean };
type RevisionEntry = { id: string; subject: string; topic: string; round: "R1" | "R2" | "R3"; revisedDate: string };
type MockScore = { id: string; label: string; date: string; scored: number; outOf: number };

type StudyState = {
  examName: string;
  examDate: string;
  chapters: Chapter[];
  timetable: StudySlot[];
  revisions: RevisionEntry[];
  mocks: MockScore[];
};

const DEFAULT_STUDY: StudyState = {
  examName: "Final Competitive Exam 2027",
  examDate: "2027-03-15",
  chapters: [
    { id: "ch1", subject: "Mathematics", topic: "Linear Algebra & Matrices", done: true },
    { id: "ch2", subject: "Mathematics", topic: "Probability & Distributions", done: false },
    { id: "ch3", subject: "Physics", topic: "Electrostatics & Capacitance", done: true },
    { id: "ch4", subject: "Physics", topic: "Optics & Wave Interference", done: false },
    { id: "ch5", subject: "Computer Science", topic: "Data Structures & Graph Algorithms", done: true },
  ],
  timetable: [
    { id: "tt1", timeRange: "06:30 – 08:30", subject: "Mathematics", goal: "Solve 30 PYQs", done: true },
    { id: "tt2", timeRange: "10:00 – 12:00", subject: "Physics", goal: "Optics numericals", done: false },
    { id: "tt3", timeRange: "17:00 – 18:30", subject: "Computer Science", goal: "Revision flashcards", done: false },
  ],
  revisions: [
    { id: "rv1", subject: "Mathematics", topic: "Linear Algebra Formulas", round: "R2", revisedDate: "2026-12-12" },
    { id: "rv2", subject: "Computer Science", topic: "Shortest Path DP Notes", round: "R1", revisedDate: "2026-12-15" },
  ],
  mocks: [
    { id: "mk1", label: "Mock #1", date: "2026-11-15", scored: 112, outOf: 200 },
    { id: "mk2", label: "Mock #2", date: "2026-11-26", scored: 134, outOf: 200 },
    { id: "mk3", label: "Mock #3", date: "2026-12-05", scored: 148, outOf: 200 },
    { id: "mk4", label: "Mock #4", date: "2026-12-14", scored: 162, outOf: 200 },
  ],
};

type Tab = "syllabus" | "timetable" | "revisions" | "mocks";

export function ExamStudyTool() {
  const { data, setData, resetData } = useManagementState("exam-study", DEFAULT_STUDY);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("syllabus");

  const [subName, setSubName] = useState("");
  const [topicName, setTopicName] = useState("");

  const [slotTime, setSlotTime] = useState("19:00 – 20:30");
  const [slotSub, setSlotSub] = useState("");
  const [slotGoal, setSlotGoal] = useState("");

  const [revSub, setRevSub] = useState("");
  const [revTopic, setRevTopic] = useState("");
  const [revRound, setRevRound] = useState<RevisionEntry["round"]>("R1");
  const [revDate, setRevDate] = useState("");

  const [mkLabel, setMkLabel] = useState("");
  const [mkDate, setMkDate] = useState("");
  const [mkScore, setMkScore] = useState("");
  const [mkTotal, setMkTotal] = useState("200");

  const subjects = Array.from(new Set(data.chapters.map((c) => c.subject)));
  const doneChapters = data.chapters.filter((c) => c.done).length;
  const syllabusPct = data.chapters.length ? Math.round((doneChapters / data.chapters.length) * 100) : 0;
  const mockPcts = data.mocks.map((m) => (m.outOf > 0 ? Math.round((m.scored / m.outOf) * 100) : 0));
  const bestMockPct = mockPcts.length ? Math.max(...mockPcts) : 0;

  return (
    <ManagementShell
      icon={GraduationCap}
      title="Exam & Study Manager"
      description="Track subject-wise syllabus completion %, daily study timetable, spaced revision rounds and mock test progress charts."
      onReset={() => resetData(DEFAULT_STUDY)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-sidebar-fg">
          Target Exam Name
          <input className={mgmtInputClass} value={data.examName} onChange={(e) => setData((d) => ({ ...d, examName: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-sidebar-fg">
          Exam Date
          <input type="date" className={mgmtInputClass} value={data.examDate} onChange={(e) => setData((d) => ({ ...d, examDate: e.target.value }))} />
        </label>
      </div>

      <StatGrid
        items={[
          { label: "Syllabus Complete", value: `${syllabusPct}%`, hint: `${doneChapters}/${data.chapters.length} chapters`, tone: "primary" },
          { label: "Today's Slots", value: `${data.timetable.filter((t) => t.done).length}/${data.timetable.length}`, hint: "Study timetable", tone: "success" },
          { label: "Revisions Logged", value: `${data.revisions.length}`, hint: "Spaced repetition", tone: "default" },
          { label: "Best Mock Score", value: `${bestMockPct}%`, hint: `${data.mocks.length} mocks taken`, tone: "warn" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "syllabus", label: "Syllabus Tracker", count: `${syllabusPct}%` },
          { value: "timetable", label: "Daily Timetable", count: data.timetable.length },
          { value: "revisions", label: "Revision Log", count: data.revisions.length },
          { value: "mocks", label: "Mock Progress Chart", count: data.mocks.length },
        ]}
      />

      {tab === "syllabus" && (
        <div className="flex flex-col gap-4 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!subName.trim() || !topicName.trim()) return;
              setData((d) => ({ ...d, chapters: [...d.chapters, { id: uid("ch"), subject: subName.trim(), topic: topicName.trim(), done: false }] }));
              setTopicName("");
            }}
            className="grid gap-2 sm:grid-cols-[190px_1fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Subject (Physics, Math...)" value={subName} onChange={(e) => setSubName(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Chapter / Topic name" value={topicName} onChange={(e) => setTopicName(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Chapter
            </Button>
          </form>

          <div className="grid gap-4 sm:grid-cols-2">
            {subjects.map((subj) => {
              const items = data.chapters.filter((c) => c.subject === subj);
              const done = items.filter((c) => c.done).length;
              return (
                <div key={subj} className="flex flex-col gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                  <ProgressMeter label={subj} value={done} max={items.length} rightText={`${done}/${items.length}`} tone={done === items.length ? "success" : "primary"} />
                  <ul className="flex flex-col gap-1.5">
                    {items.map((c) => (
                      <li key={c.id} className="flex items-center gap-2.5 text-sm">
                        <button
                          type="button"
                          onClick={() =>
                            setData((d) => ({
                              ...d,
                              chapters: d.chapters.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)),
                            }))
                          }
                          className={cn(
                            "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border",
                            c.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                          )}
                        >
                          {c.done && <Check className="size-3" strokeWidth={3} aria-hidden />}
                        </button>
                        <span className={cn("flex-1", c.done && "line-through opacity-60")}>{c.topic}</span>
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, chapters: d.chapters.filter((x) => x.id !== c.id) }))}
                          className="cursor-pointer rounded p-1 text-sidebar-fg hover:text-danger"
                          aria-label="Delete chapter"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "timetable" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!slotSub.trim()) return;
              setData((d) => ({ ...d, timetable: [...d.timetable, { id: uid("tt"), timeRange: slotTime, subject: slotSub.trim(), goal: slotGoal.trim(), done: false }] }));
              setSlotSub("");
              setSlotGoal("");
            }}
            className="grid gap-2 sm:grid-cols-[150px_180px_1.4fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="06:30 – 08:30" value={slotTime} onChange={(e) => setSlotTime(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Subject" value={slotSub} onChange={(e) => setSlotSub(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Study target / Focus goal" value={slotGoal} onChange={(e) => setSlotGoal(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Slot
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.timetable.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      timetable: d.timetable.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    t.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {t.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <StatusPill tone="primary">{t.timeRange}</StatusPill>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-semibold", t.done && "line-through opacity-60")}>{t.subject}</p>
                  <p className="text-xs text-sidebar-fg">{t.goal || "Focus session"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, timetable: d.timetable.filter((x) => x.id !== t.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove slot"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "revisions" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!revTopic.trim()) return;
              setData((d) => ({
                ...d,
                revisions: [{ id: uid("rv"), subject: revSub.trim() || "General", topic: revTopic.trim(), round: revRound, revisedDate: revDate || todayIso || "2026-12-17" }, ...d.revisions],
              }));
              setRevTopic("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[150px_1.5fr_95px_145px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Subject" value={revSub} onChange={(e) => setRevSub(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Revised topic" value={revTopic} onChange={(e) => setRevTopic(e.target.value)} />
            <select className={mgmtSelectClass} value={revRound} onChange={(e) => setRevRound(e.target.value as RevisionEntry["round"])}>
              <option value="R1">R1</option>
              <option value="R2">R2</option>
              <option value="R3">R3</option>
            </select>
            <input type="date" className={mgmtInputClass} value={revDate || todayIso} onChange={(e) => setRevDate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.revisions.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusPill tone="success">{r.round}</StatusPill>
                  <span className="font-semibold text-sidebar-fg-strong">{r.topic}</span>
                  <span className="text-xs text-sidebar-fg">{r.subject} · {r.revisedDate}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, revisions: d.revisions.filter((x) => x.id !== r.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Delete revision log"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "mocks" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mkScore) return;
              const num = data.mocks.length + 1;
              setData((d) => ({
                ...d,
                mocks: [
                  ...d.mocks,
                  { id: uid("mk"), label: mkLabel.trim() || `Mock #${num}`, date: mkDate || todayIso || "2026-12-17", scored: Math.max(0, Number(mkScore) || 0), outOf: Math.max(1, Number(mkTotal) || 100) },
                ],
              }));
              setMkLabel("");
              setMkScore("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_145px_110px_110px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Test name (Mock #5)" value={mkLabel} onChange={(e) => setMkLabel(e.target.value)} />
            <input type="date" className={mgmtInputClass} value={mkDate || todayIso} onChange={(e) => setMkDate(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Score" value={mkScore} onChange={(e) => setMkScore(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Out of" value={mkTotal} onChange={(e) => setMkTotal(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log Score
            </Button>
          </form>

          {data.mocks.length === 0 ? (
            <EmptyBox text="Log mock test scores to plot your score trend." />
          ) : (
            <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
              <div className="rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/30 p-4">
                <h4 className="mb-3 text-xs font-semibold tracking-wider text-sidebar-label uppercase">Score % Trend Chart</h4>
                <svg viewBox="0 0 420 180" className="w-full overflow-visible" role="img" aria-label="Mock test percentage score chart">
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = 150 - (tick / 100) * 125;
                    return (
                      <g key={tick}>
                        <line x1="34" y1={y} x2="404" y2={y} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 3" />
                        <text x="6" y={y + 4} fontSize="10" fill="currentColor" opacity="0.6">{tick}%</text>
                      </g>
                    );
                  })}
                  {data.mocks.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={data.mocks
                        .map((m, idx) => {
                          const x = 44 + (idx / Math.max(1, data.mocks.length - 1)) * 346;
                          const pct = m.outOf > 0 ? (m.scored / m.outOf) * 100 : 0;
                          const y = 150 - (Math.min(100, pct) / 100) * 125;
                          return `${x},${y}`;
                        })
                        .join(" ")}
                    />
                  )}
                  {data.mocks.map((m, idx) => {
                    const x = data.mocks.length === 1 ? 210 : 44 + (idx / (data.mocks.length - 1)) * 346;
                    const pct = m.outOf > 0 ? Math.round((m.scored / m.outOf) * 100) : 0;
                    const y = 150 - (Math.min(100, pct) / 100) * 125;
                    return (
                      <g key={m.id}>
                        <circle cx={x} cy={y} r="5.5" fill="var(--primary)" />
                        <text x={x} y={y - 10} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--sidebar-fg-strong)">
                          {pct}%
                        </text>
                        <text x={x} y="170" textAnchor="middle" fontSize="9.5" fill="currentColor" opacity="0.7">
                          {m.label.slice(0, 10)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <ul className="flex flex-col gap-2">
                {data.mocks.map((m) => {
                  const pct = m.outOf > 0 ? Math.round((m.scored / m.outOf) * 100) : 0;
                  return (
                    <li key={m.id} className="flex items-center justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold text-sidebar-fg-strong">{m.label}</p>
                        <p className="text-xs text-sidebar-fg">{m.date} · {m.scored}/{m.outOf}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill tone={pct >= 75 ? "success" : pct >= 50 ? "primary" : "warn"}>{pct}%</StatusPill>
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, mocks: d.mocks.filter((x) => x.id !== m.id) }))}
                          className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                          aria-label="Delete mock test"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </ManagementShell>
  );
}
