"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, BellRing, Kanban, Plus, Trash2 } from "lucide-react";
import { Button, Notice } from "../shared/ui";
import {
  EmptyBox,
  ManagementShell,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { diffDaysIso, uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type Stage = "Wishlist" | "Applied" | "Interview" | "Offer";
const STAGES: Stage[] = ["Wishlist", "Applied", "Interview", "Offer"];

type JobApp = {
  id: string;
  company: string;
  role: string;
  stage: Stage;
  resumeVersion: string;
  recruiterName: string;
  recruiterContact: string;
  followUpDate: string;
  notes: string;
};

type JobState = {
  jobs: JobApp[];
};

const DEFAULT_JOBS: JobState = {
  jobs: [
    {
      id: "jb1",
      company: "Linear Systems",
      role: "Senior Frontend Engineer",
      stage: "Interview",
      resumeVersion: "v4.2-Frontend-Systems.pdf",
      recruiterName: "Meera Nair",
      recruiterContact: "meera@linear-ex.com",
      followUpDate: "2026-12-19",
      notes: "System design round next week; prepare state sync architecture",
    },
    {
      id: "jb2",
      company: "CloudScale AI",
      role: "Full-Stack TypeScript Dev",
      stage: "Applied",
      resumeVersion: "v4.0-NextJS-Fullstack.pdf",
      recruiterName: "Rahul Verma",
      recruiterContact: "+91 98110 22990",
      followUpDate: "2026-12-22",
      notes: "Referral submitted via alumni network",
    },
    {
      id: "jb3",
      company: "PixelCraft Labs",
      role: "Product Engineer",
      stage: "Wishlist",
      resumeVersion: "Tailor UI portfolio link",
      recruiterName: "TBD",
      recruiterContact: "",
      followUpDate: "2026-12-24",
      notes: "Update Next.js case studies before applying",
    },
    {
      id: "jb4",
      company: "FinEdge Tech",
      role: "Lead UI Engineer",
      stage: "Offer",
      resumeVersion: "v4.2-Frontend-Systems.pdf",
      recruiterName: "Ananya Sen",
      recruiterContact: "ananya@finedge.example",
      followUpDate: "2026-12-20",
      notes: "Offer letter received; review compensation breakdown",
    },
  ],
};

export function JobTrackerTool() {
  const { data, setData, resetData } = useManagementState("job-tracker", DEFAULT_JOBS);
  const todayIso = useTodayIso();
  const [search, setSearch] = useState("");
  const [mobileStage, setMobileStage] = useState<Stage | "All">("All");

  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [stage, setStage] = useState<Stage>("Wishlist");
  const [resumeVersion, setResumeVersion] = useState("v4.2-General.pdf");
  const [recName, setRecName] = useState("");
  const [recContact, setRecContact] = useState("");
  const [followUp, setFollowUp] = useState("2026-12-24");
  const [notes, setNotes] = useState("");

  const dueFollowUps = data.jobs.filter((j) => {
    const diff = diffDaysIso(todayIso, j.followUpDate);
    return diff !== null && diff <= 3 && j.stage !== "Offer";
  });

  const moveStage = (id: string, delta: -1 | 1) => {
    setData((d) => ({
      ...d,
      jobs: d.jobs.map((j) => {
        if (j.id !== id) return j;
        const idx = STAGES.indexOf(j.stage);
        const nextIdx = Math.min(STAGES.length - 1, Math.max(0, idx + delta));
        return { ...j, stage: STAGES[nextIdx] };
      }),
    }));
  };

  const q = search.trim().toLowerCase();
  const filteredJobs = data.jobs.filter(
    (j) =>
      (!q || j.company.toLowerCase().includes(q) || j.role.toLowerCase().includes(q) || j.recruiterName.toLowerCase().includes(q)) &&
      (mobileStage === "All" || j.stage === mobileStage),
  );

  return (
    <ManagementShell
      icon={Kanban}
      title="Job Application Tracker"
      description="Kanban pipeline from Wishlist to Offer with resume version notes, recruiter contacts and follow-up date reminders."
      onReset={() => resetData(DEFAULT_JOBS)}
    >
      <StatGrid
        items={[
          { label: "Total Applications", value: `${data.jobs.length}`, hint: `${data.jobs.filter((j) => j.stage === "Wishlist").length} in wishlist`, tone: "default" },
          { label: "Active Interviews", value: `${data.jobs.filter((j) => j.stage === "Interview").length}`, hint: "Prepare & follow up", tone: "primary" },
          { label: "Offers Received", value: `${data.jobs.filter((j) => j.stage === "Offer").length}`, hint: "Compare terms", tone: "success" },
          { label: "Follow-ups Due ≤3d", value: `${dueFollowUps.length}`, hint: dueFollowUps[0]?.company ?? "All caught up", tone: dueFollowUps.length > 0 ? "warn" : "success" },
        ]}
      />

      {dueFollowUps.length > 0 && (
        <Notice tone="warn">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>Follow-up reminders:</strong>{" "}
              {dueFollowUps.map((j) => `${j.company} (${j.followUpDate})`).join(" · ")}
            </span>
          </div>
        </Notice>
      )}

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-sidebar-fg-strong">Add Job Application</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!company.trim() || !role.trim()) return;
            setData((d) => ({
              ...d,
              jobs: [
                {
                  id: uid("jb"),
                  company: company.trim(),
                  role: role.trim(),
                  stage,
                  resumeVersion: resumeVersion.trim() || "Default",
                  recruiterName: recName.trim() || "Hiring Team",
                  recruiterContact: recContact.trim(),
                  followUpDate: followUp || todayIso || "2026-12-24",
                  notes: notes.trim(),
                },
                ...d.jobs,
              ],
            }));
            setCompany("");
            setRole("");
            setRecName("");
            setRecContact("");
            setNotes("");
          }}
          className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input className={mgmtInputClass} placeholder="Company name" value={company} onChange={(e) => setCompany(e.target.value)} />
          <input className={mgmtInputClass} placeholder="Job role / title" value={role} onChange={(e) => setRole(e.target.value)} />
          <select className={mgmtSelectClass} value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input className={mgmtInputClass} placeholder="Resume version (v4.2.pdf)" value={resumeVersion} onChange={(e) => setResumeVersion(e.target.value)} />
          <input className={mgmtInputClass} placeholder="Recruiter name" value={recName} onChange={(e) => setRecName(e.target.value)} />
          <input className={mgmtInputClass} placeholder="Recruiter email / phone" value={recContact} onChange={(e) => setRecContact(e.target.value)} />
          <input type="date" className={mgmtInputClass} value={followUp} onChange={(e) => setFollowUp(e.target.value)} title="Follow-up reminder date" />
          <div className="flex gap-2">
            <input className={mgmtInputClass} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </div>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["All", ...STAGES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setMobileStage(s)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                mobileStage === s ? "border-primary bg-primary-soft text-primary" : "border-sidebar-border bg-sidebar text-sidebar-fg"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <input className={`${mgmtInputClass} sm:w-64`} placeholder="Filter company, role, recruiter..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.filter((s) => mobileStage === "All" || s === mobileStage).map((col) => {
          const cards = filteredJobs.filter((j) => j.stage === col);
          return (
            <section key={col} className="flex flex-col gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-3.5">
              <header className="flex items-center justify-between border-b border-sidebar-border pb-2.5">
                <h3 className="text-sm font-semibold text-sidebar-fg-strong">{col}</h3>
                <StatusPill tone={col === "Offer" ? "success" : col === "Interview" ? "primary" : "neutral"}>{cards.length}</StatusPill>
              </header>

              {cards.length === 0 ? (
                <EmptyBox text={`No jobs in ${col}`} />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {cards.map((job) => {
                    const diff = diffDaysIso(todayIso, job.followUpDate);
                    const isDue = diff !== null && diff <= 3 && job.stage !== "Offer";
                    return (
                      <article key={job.id} className="flex flex-col gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-sidebar-fg-strong">{job.company}</p>
                            <p className="text-xs font-medium text-primary">{job.role}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setData((d) => ({ ...d, jobs: d.jobs.filter((x) => x.id !== job.id) }))}
                            className="cursor-pointer rounded p-1 text-sidebar-fg hover:text-danger"
                            aria-label="Delete application"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>

                        <p className="text-[11px] text-sidebar-fg">Resume: <strong className="text-sidebar-fg-strong">{job.resumeVersion}</strong></p>
                        <p className="text-[11px] text-sidebar-fg">
                          Recruiter: {job.recruiterName} {job.recruiterContact ? `(${job.recruiterContact})` : ""}
                        </p>
                        {job.notes && <p className="rounded-lg bg-sidebar p-2 text-xs text-sidebar-fg">{job.notes}</p>}

                        <div className="flex items-center justify-between pt-1">
                          <StatusPill tone={isDue ? "warn" : "neutral"}>Follow up: {job.followUpDate}</StatusPill>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={col === "Wishlist"}
                              onClick={() => moveStage(job.id, -1)}
                              className="cursor-pointer rounded-lg border border-sidebar-border bg-sidebar p-1 text-sidebar-fg hover:text-primary disabled:opacity-35"
                              aria-label="Move back"
                            >
                              <ArrowLeft className="size-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              disabled={col === "Offer"}
                              onClick={() => moveStage(job.id, 1)}
                              className="cursor-pointer rounded-lg border border-sidebar-border bg-sidebar p-1 text-sidebar-fg hover:text-primary disabled:opacity-35"
                              aria-label="Move forward"
                            >
                              <ArrowRight className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </ManagementShell>
  );
}
