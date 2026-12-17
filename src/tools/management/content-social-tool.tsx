"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "../shared/ui";
import {
  EmptyBox,
  ManagementShell,
  MgmtTabs,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { uid, useManagementState } from "./shared/use-local-state";

type Platform = "YouTube" | "Instagram" | "Blog";
type ContentStage = "Idea" | "Script" | "Shoot" | "Edit" | "Posted";
type Weekday = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

const CONTENT_STAGES: ContentStage[] = ["Idea", "Script", "Shoot", "Edit", "Posted"];
const WEEKDAYS: Weekday[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type IdeaNote = { id: string; title: string; platform: Platform; hook: string };
type ContentCard = { id: string; title: string; platform: Platform; stage: ContentStage; day: Weekday; notes: string };

type ContentState = {
  ideas: IdeaNote[];
  posts: ContentCard[];
};

const DEFAULT_CONTENT: ContentState = {
  ideas: [
    { id: "id1", title: "5 Browser Tools That Save Hours Every Week", platform: "YouTube", hook: "Stop paying for 5 subscriptions when your browser does it locally" },
    { id: "id2", title: "Behind the Scenes: Cozy Desk Setup 2027", platform: "Instagram", hook: "Quick 30s transition reel with warm lighting" },
  ],
  posts: [
    { id: "ps1", title: "Pryzkit Management Suite Walkthrough", platform: "YouTube", stage: "Edit", day: "Fri", notes: "Add chapter timestamps & thumbnail A/B" },
    { id: "ps2", title: "Zero-Login Privacy First Workflow Guide", platform: "Blog", stage: "Script", day: "Wed", notes: "Outline sections + screenshots" },
    { id: "ps3", title: "Lofi Mix Reel Challenge", platform: "Instagram", stage: "Shoot", day: "Tue", notes: "Record audio waveform transition" },
    { id: "ps4", title: "Monthly Budget Template Breakdown", platform: "Instagram", stage: "Posted", day: "Mon", notes: "Live carousel with link in bio" },
  ],
};

type Tab = "board" | "calendar" | "ideas";

export function ContentSocialTool() {
  const { data, setData, resetData } = useManagementState("content-social", DEFAULT_CONTENT);
  const [tab, setTab] = useState<Tab>("board");
  const [platFilter, setPlatFilter] = useState<Platform | "All">("All");

  const [pTitle, setPTitle] = useState("");
  const [pPlat, setPPlat] = useState<Platform>("YouTube");
  const [pStage, setPStage] = useState<ContentStage>("Idea");
  const [pDay, setPDay] = useState<Weekday>("Wed");
  const [pNotes, setPNotes] = useState("");

  const [iTitle, setITitle] = useState("");
  const [iPlat, setIPlat] = useState<Platform>("Instagram");
  const [iHook, setIHook] = useState("");

  const moveStage = (id: string, delta: -1 | 1) => {
    setData((d) => ({
      ...d,
      posts: d.posts.map((p) => {
        if (p.id !== id) return p;
        const idx = CONTENT_STAGES.indexOf(p.stage);
        const nextIdx = Math.min(CONTENT_STAGES.length - 1, Math.max(0, idx + delta));
        return { ...p, stage: CONTENT_STAGES[nextIdx] };
      }),
    }));
  };

  const visiblePosts = platFilter === "All" ? data.posts : data.posts.filter((p) => p.platform === platFilter);

  const platformBadgeTone = (p: Platform) => (p === "YouTube" ? "danger" : p === "Instagram" ? "primary" : "success");

  return (
    <ManagementShell
      icon={CalendarDays}
      title="Content & Social Media Planner"
      description="Capture hooks in your Idea Bank, track production from Idea → Script → Shoot → Edit → Posted and schedule your weekly calendar."
      onReset={() => resetData(DEFAULT_CONTENT)}
    >
      <StatGrid
        items={[
          { label: "Idea Bank", value: `${data.ideas.length}`, hint: "Ready to promote", tone: "default" },
          { label: "In Production", value: `${data.posts.filter((p) => p.stage !== "Posted").length}`, hint: "Script / Shoot / Edit", tone: "primary" },
          { label: "Posted", value: `${data.posts.filter((p) => p.stage === "Posted").length}`, hint: "Completed items", tone: "success" },
          { label: "Weekly Slots", value: `${data.posts.length}`, hint: "YouTube, IG & Blogs", tone: "warn" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MgmtTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "board", label: "Status Board (5 Stages)", count: data.posts.length },
            { value: "calendar", label: "Weekly Posting Calendar", count: 7 },
            { value: "ideas", label: "Idea Bank", count: data.ideas.length },
          ]}
        />
        <div className="flex flex-wrap gap-1.5">
          {(["All", "YouTube", "Instagram", "Blog"] as const).map((pl) => (
            <button
              key={pl}
              type="button"
              onClick={() => setPlatFilter(pl)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                platFilter === pl ? "border-primary bg-primary-soft text-primary" : "border-sidebar-border bg-sidebar text-sidebar-fg"
              }`}
            >
              {pl}
            </button>
          ))}
        </div>
      </div>

      {tab === "board" && (
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pTitle.trim()) return;
                setData((d) => ({
                  ...d,
                  posts: [...d.posts, { id: uid("ps"), title: pTitle.trim(), platform: pPlat, stage: pStage, day: pDay, notes: pNotes.trim() }],
                }));
                setPTitle("");
                setPNotes("");
              }}
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_120px_115px_100px_1.2fr_auto]"
            >
              <input className={mgmtInputClass} placeholder="Video / Reel / Blog title" value={pTitle} onChange={(e) => setPTitle(e.target.value)} />
              <select className={mgmtSelectClass} value={pPlat} onChange={(e) => setPPlat(e.target.value as Platform)}>
                <option value="YouTube">YouTube</option>
                <option value="Instagram">Instagram</option>
                <option value="Blog">Blog</option>
              </select>
              <select className={mgmtSelectClass} value={pStage} onChange={(e) => setPStage(e.target.value as ContentStage)}>
                {CONTENT_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <select className={mgmtSelectClass} value={pDay} onChange={(e) => setPDay(e.target.value as Weekday)}>
                {WEEKDAYS.map((wd) => (
                  <option key={wd} value={wd}>{wd}</option>
                ))}
              </select>
              <input className={mgmtInputClass} placeholder="Script / caption notes" value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
              <Button type="submit" size="md">
                <Plus className="size-4" aria-hidden />
                Add
              </Button>
            </form>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {CONTENT_STAGES.map((st) => {
              const items = visiblePosts.filter((p) => p.stage === st);
              return (
                <section key={st} className="flex flex-col gap-2.5 rounded-3xl border border-sidebar-border bg-sidebar p-3">
                  <header className="flex items-center justify-between border-b border-sidebar-border pb-2">
                    <h3 className="text-sm font-semibold text-sidebar-fg-strong">{st}</h3>
                    <StatusPill tone={st === "Posted" ? "success" : "neutral"}>{items.length}</StatusPill>
                  </header>
                  {items.length === 0 ? (
                    <EmptyBox text="Empty" />
                  ) : (
                    items.map((item) => (
                      <article key={item.id} className="flex flex-col gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-3">
                        <div className="flex items-center justify-between gap-1">
                          <StatusPill tone={platformBadgeTone(item.platform)}>{item.platform}</StatusPill>
                          <span className="text-[11px] font-semibold text-sidebar-fg">{item.day}</span>
                        </div>
                        <p className="text-sm font-semibold text-sidebar-fg-strong">{item.title}</p>
                        {item.notes && <p className="text-xs text-sidebar-fg">{item.notes}</p>}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => setData((d) => ({ ...d, posts: d.posts.filter((x) => x.id !== item.id) }))}
                            className="cursor-pointer rounded p-1 text-sidebar-fg hover:text-danger"
                            aria-label="Delete content card"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              disabled={st === "Idea"}
                              onClick={() => moveStage(item.id, -1)}
                              className="cursor-pointer rounded-lg border border-sidebar-border bg-sidebar p-1 text-sidebar-fg hover:text-primary disabled:opacity-35"
                              aria-label="Previous stage"
                            >
                              <ArrowLeft className="size-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              disabled={st === "Posted"}
                              onClick={() => moveStage(item.id, 1)}
                              className="cursor-pointer rounded-lg border border-sidebar-border bg-sidebar p-1 text-sidebar-fg hover:text-primary disabled:opacity-35"
                              aria-label="Next stage"
                            >
                              <ArrowRight className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {tab === "calendar" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {WEEKDAYS.map((wd) => {
            const dayPosts = visiblePosts.filter((p) => p.day === wd);
            return (
              <section key={wd} className="flex flex-col gap-2.5 rounded-3xl border border-sidebar-border bg-sidebar p-3.5">
                <header className="flex items-center justify-between border-b border-sidebar-border pb-2">
                  <h3 className="text-sm font-bold text-sidebar-fg-strong">{wd}</h3>
                  <span className="text-xs text-sidebar-fg">{dayPosts.length}</span>
                </header>
                {dayPosts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-sidebar-label">No posts</p>
                ) : (
                  dayPosts.map((p) => (
                    <div key={p.id} className="flex flex-col gap-1.5 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-2.5">
                      <StatusPill tone={platformBadgeTone(p.platform)}>{p.platform}</StatusPill>
                      <p className="text-xs font-semibold text-sidebar-fg-strong">{p.title}</p>
                      <span className="text-[10px] font-medium text-sidebar-fg">Stage: {p.stage}</span>
                    </div>
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      {tab === "ideas" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!iTitle.trim()) return;
              setData((d) => ({ ...d, ideas: [{ id: uid("id"), title: iTitle.trim(), platform: iPlat, hook: iHook.trim() }, ...d.ideas] }));
              setITitle("");
              setIHook("");
            }}
            className="grid gap-2 sm:grid-cols-[1.4fr_130px_1.4fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Content idea headline..." value={iTitle} onChange={(e) => setITitle(e.target.value)} />
            <select className={mgmtSelectClass} value={iPlat} onChange={(e) => setIPlat(e.target.value as Platform)}>
              <option value="YouTube">YouTube</option>
              <option value="Instagram">Instagram</option>
              <option value="Blog">Blog</option>
            </select>
            <input className={mgmtInputClass} placeholder="Opening hook / angle" value={iHook} onChange={(e) => setIHook(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Save Idea
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.ideas.map((idea) => (
              <div key={idea.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div>
                  <StatusPill tone={platformBadgeTone(idea.platform)}>{idea.platform}</StatusPill>
                  <p className="mt-2 font-semibold text-sidebar-fg-strong">{idea.title}</p>
                  <p className="mt-1 text-xs text-sidebar-fg">{idea.hook || "No hook note yet"}</p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      setData((d) => ({
                        ideas: d.ideas.filter((x) => x.id !== idea.id),
                        posts: [{ id: uid("ps"), title: idea.title, platform: idea.platform, stage: "Script", day: "Wed", notes: idea.hook }, ...d.posts],
                      }));
                      setTab("board");
                    }}
                  >
                    <Sparkles className="size-3.5" aria-hidden />
                    Move to Script Board
                  </Button>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, ideas: d.ideas.filter((x) => x.id !== idea.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete idea"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
