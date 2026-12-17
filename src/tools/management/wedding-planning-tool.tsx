"use client";

import { useState } from "react";
import { Check, Download, Heart, Plus, Printer, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import { downloadTablePdf, formatCurrency } from "./shared/export-helpers";
import {
  EmptyBox,
  Field,
  ManagementShell,
  MgmtTabs,
  ProgressMeter,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { uid, useManagementState } from "./shared/use-local-state";

type Ceremony = "Haldi" | "Mehendi" | "Sangeet" | "Wedding" | "Reception";
const CEREMONIES: Ceremony[] = ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"];

type ChecklistItem = { id: string; ceremony: Ceremony; title: string; owner: string; done: boolean };
type Guest = { id: string; name: string; side: "Bride" | "Groom" | "Common"; rsvp: "Pending" | "Confirmed" | "Declined"; count: number };
type Vendor = { id: string; name: string; category: string; phone: string; totalFee: number; advancePaid: number };
type BudgetItem = { id: string; category: string; budgeted: number; actual: number; notes: string };
type TimelineItem = { id: string; ceremony: Ceremony; date: string; time: string; activity: string; venue: string; coordinator: string };

type WeddingState = {
  coupleName: string;
  weddingDate: string;
  currency: string;
  checklist: ChecklistItem[];
  guests: Guest[];
  vendors: Vendor[];
  budget: BudgetItem[];
  timeline: TimelineItem[];
};

const DEFAULT_WEDDING: WeddingState = {
  coupleName: "Aarav & Ananya",
  weddingDate: "2026-12-20",
  currency: "₹",
  checklist: [
    { id: "c1", ceremony: "Haldi", title: "Book floral marigold backdrop & seating", owner: "Riya", done: true },
    { id: "c2", ceremony: "Haldi", title: "Order yellow outfit & kurta sets", owner: "Aarav", done: false },
    { id: "c3", ceremony: "Mehendi", title: "Confirm 3 bridal & guest henna artists", owner: "Neha", done: true },
    { id: "c4", ceremony: "Mehendi", title: "Prepare folk playlist & welcome favors", owner: "Ananya", done: false },
    { id: "c5", ceremony: "Sangeet", title: "Finalize family dance medley cue sheet", owner: "Karan", done: false },
    { id: "c6", ceremony: "Sangeet", title: "Soundcheck DJ & wireless mics", owner: "Rohan", done: false },
    { id: "c7", ceremony: "Wedding", title: "Confirm Pandit ji & samagri kit", owner: "Dad", done: true },
    { id: "c8", ceremony: "Wedding", title: "Finalize baraat horse / vintage car booking", owner: "Karan", done: false },
    { id: "c9", ceremony: "Reception", title: "Confirm stage lighting & welcome board", owner: "Ananya", done: false },
  ],
  guests: [
    { id: "g1", name: "Sharma Family", side: "Bride", rsvp: "Confirmed", count: 4 },
    { id: "g2", name: "Verma Uncle & Aunt", side: "Groom", rsvp: "Confirmed", count: 2 },
    { id: "g3", name: "Priya Kapoor", side: "Common", rsvp: "Pending", count: 2 },
    { id: "g4", name: "Siddharth Rao", side: "Groom", rsvp: "Declined", count: 1 },
  ],
  vendors: [
    { id: "v1", name: "Royal Palace Banquets", category: "Venue & Catering", phone: "+91 98200 11223", totalFee: 650000, advancePaid: 250000 },
    { id: "v2", name: "LensCraft Studios", category: "Photo & Video", phone: "+91 98111 44556", totalFee: 140000, advancePaid: 60000 },
    { id: "v3", name: "Petal & Loom Decor", category: "Decor & Mandap", phone: "+91 99000 77889", totalFee: 180000, advancePaid: 80000 },
  ],
  budget: [
    { id: "b1", category: "Venue & Catering", budgeted: 700000, actual: 650000, notes: "Includes 300 plates" },
    { id: "b2", category: "Decor & Flowers", budgeted: 180000, actual: 192000, notes: "Added Haldi floral canopy" },
    { id: "b3", category: "Photography", budgeted: 150000, actual: 140000, notes: "2-day candid + drone" },
    { id: "b4", category: "Attire & Jewellery", budgeted: 250000, actual: 225000, notes: "Bridal & groom sets" },
  ],
  timeline: [
    { id: "t1", ceremony: "Haldi", date: "2026-12-18", time: "10:30", activity: "Haldi Courtyard Ritual & Lunch", venue: "Lotus Lawn", coordinator: "Riya (98200-11223)" },
    { id: "t2", ceremony: "Mehendi", date: "2026-12-18", time: "16:30", activity: "Mehendi Lounge & High Tea", venue: "Poolside Veranda", coordinator: "Neha" },
    { id: "t3", ceremony: "Sangeet", date: "2026-12-19", time: "19:30", activity: "Sangeet Performances & Gala Dinner", venue: "Crystal Ballroom", coordinator: "Karan" },
    { id: "t4", ceremony: "Wedding", date: "2026-12-20", time: "18:00", activity: "Baraat Arrival, Varmala & Pheras", venue: "Main Mandap", coordinator: "Rohan" },
    { id: "t5", ceremony: "Reception", date: "2026-12-21", time: "20:00", activity: "Grand Reception & Dinner", venue: "Grand Hall", coordinator: "Ananya" },
  ],
};

type Tab = "checklists" | "guests" | "vendors" | "budget" | "timeline";

export function WeddingPlanningTool() {
  const { data, setData, resetData } = useManagementState("wedding-planning", DEFAULT_WEDDING);
  const [tab, setTab] = useState<Tab>("checklists");
  const [activeCeremony, setActiveCeremony] = useState<Ceremony>("Haldi");

  // Draft forms
  const [taskTitle, setTaskTitle] = useState("");
  const [taskOwner, setTaskOwner] = useState("");

  const [guestSearch, setGuestSearch] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestSide, setGuestSide] = useState<Guest["side"]>("Bride");
  const [guestRsvp, setGuestRsvp] = useState<Guest["rsvp"]>("Pending");
  const [guestCount, setGuestCount] = useState(2);

  const [vendorName, setVendorName] = useState("");
  const [vendorCat, setVendorCat] = useState("Decor");
  const [vendorPhone, setVendorPhone] = useState("");
  const [vendorTotal, setVendorTotal] = useState("");
  const [vendorAdv, setVendorAdv] = useState("");

  const [budgetCat, setBudgetCat] = useState("");
  const [budgetPlanned, setBudgetPlanned] = useState("");
  const [budgetActual, setBudgetActual] = useState("");
  const [budgetNote, setBudgetNote] = useState("");

  const [tlCeremony, setTlCeremony] = useState<Ceremony>("Wedding");
  const [tlDate, setTlDate] = useState("2026-12-20");
  const [tlTime, setTlTime] = useState("18:00");
  const [tlActivity, setTlActivity] = useState("");
  const [tlVenue, setTlVenue] = useState("");
  const [tlCoord, setTlCoord] = useState("");

  const totalTasks = data.checklist.length;
  const doneTasks = data.checklist.filter((c) => c.done).length;
  const confirmedHeads = data.guests.filter((g) => g.rsvp === "Confirmed").reduce((s, g) => s + g.count, 0);
  const pendingHeads = data.guests.filter((g) => g.rsvp === "Pending").reduce((s, g) => s + g.count, 0);
  const declinedHeads = data.guests.filter((g) => g.rsvp === "Declined").reduce((s, g) => s + g.count, 0);
  const vendorBalance = data.vendors.reduce((s, v) => s + Math.max(0, v.totalFee - v.advancePaid), 0);
  const totalBudgeted = data.budget.reduce((s, b) => s + b.budgeted, 0);
  const totalActual = data.budget.reduce((s, b) => s + b.actual, 0);

  const ceremonyItems = data.checklist.filter((c) => c.ceremony === activeCeremony);
  const ceremonyDone = ceremonyItems.filter((c) => c.done).length;

  const filteredGuests = data.guests.filter((g) =>
    g.name.toLowerCase().includes(guestSearch.trim().toLowerCase()),
  );

  const addChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setData((d) => ({
      ...d,
      checklist: [
        ...d.checklist,
        { id: uid("chk"), ceremony: activeCeremony, title: taskTitle.trim(), owner: taskOwner.trim() || "Unassigned", done: false },
      ],
    }));
    setTaskTitle("");
    setTaskOwner("");
  };

  const addGuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    setData((d) => ({
      ...d,
      guests: [
        ...d.guests,
        { id: uid("gst"), name: guestName.trim(), side: guestSide, rsvp: guestRsvp, count: Math.max(1, guestCount) },
      ],
    }));
    setGuestName("");
    setGuestCount(2);
  };

  const addVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim()) return;
    setData((d) => ({
      ...d,
      vendors: [
        ...d.vendors,
        {
          id: uid("vnd"),
          name: vendorName.trim(),
          category: vendorCat.trim() || "Other",
          phone: vendorPhone.trim(),
          totalFee: Math.max(0, Number(vendorTotal) || 0),
          advancePaid: Math.max(0, Number(vendorAdv) || 0),
        },
      ],
    }));
    setVendorName("");
    setVendorPhone("");
    setVendorTotal("");
    setVendorAdv("");
  };

  const addBudgetRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetCat.trim()) return;
    setData((d) => ({
      ...d,
      budget: [
        ...d.budget,
        {
          id: uid("bdg"),
          category: budgetCat.trim(),
          budgeted: Math.max(0, Number(budgetPlanned) || 0),
          actual: Math.max(0, Number(budgetActual) || 0),
          notes: budgetNote.trim(),
        },
      ],
    }));
    setBudgetCat("");
    setBudgetPlanned("");
    setBudgetActual("");
    setBudgetNote("");
  };

  const addTimeline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tlActivity.trim()) return;
    setData((d) => ({
      ...d,
      timeline: [...d.timeline, { id: uid("tl"), ceremony: tlCeremony, date: tlDate, time: tlTime, activity: tlActivity.trim(), venue: tlVenue.trim(), coordinator: tlCoord.trim() }]
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    }));
    setTlActivity("");
    setTlVenue("");
    setTlCoord("");
  };

  const exportTimelinePdf = () => {
    void downloadTablePdf("wedding-timeline.pdf", {
      title: `${data.coupleName} — Wedding Timeline`,
      subtitle: `Wedding Date: ${data.weddingDate} | Confirmed Guests: ${confirmedHeads}`,
      columns: ["Ceremony", "Date", "Time", "Activity", "Venue / Coord"],
      rows: data.timeline.map((t) => [t.ceremony, t.date, t.time, t.activity, [t.venue, t.coordinator].filter(Boolean).join(" / ")]),
    });
  };

  return (
    <ManagementShell
      icon={Heart}
      title="Wedding Planning Management"
      description="Organize Haldi, Mehendi, Sangeet, Wedding & Reception checklists, RSVPs, vendor balances, budgets and a printable timeline."
      onReset={() => resetData(DEFAULT_WEDDING)}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="size-3.5" aria-hidden />
            Print Timeline
          </Button>
          <Button size="sm" variant="soft" onClick={exportTimelinePdf}>
            <Download className="size-3.5" aria-hidden />
            Timeline PDF
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-3">
        <Field label="Couple / Event Name">
          <input
            className={mgmtInputClass}
            value={data.coupleName}
            onChange={(e) => setData((d) => ({ ...d, coupleName: e.target.value }))}
          />
        </Field>
        <Field label="Wedding Date">
          <input
            type="date"
            className={mgmtInputClass}
            value={data.weddingDate}
            onChange={(e) => setData((d) => ({ ...d, weddingDate: e.target.value }))}
          />
        </Field>
        <Field label="Currency">
          <select
            className={mgmtSelectClass}
            value={data.currency}
            onChange={(e) => setData((d) => ({ ...d, currency: e.target.value }))}
          >
            <option value="₹">INR (₹)</option>
            <option value="$">USD ($)</option>
            <option value="€">EUR (€)</option>
            <option value="£">GBP (£)</option>
          </select>
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Checklists Done", value: `${doneTasks}/${totalTasks}`, hint: `${totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0}% ready`, tone: "primary" },
          { label: "Confirmed Guests", value: `${confirmedHeads}`, hint: `${pendingHeads} pending · ${declinedHeads} declined`, tone: "success" },
          { label: "Vendor Balance Due", value: formatCurrency(vendorBalance, data.currency), hint: `${data.vendors.length} vendors booked`, tone: vendorBalance > 0 ? "warn" : "success" },
          {
            label: "Budget vs Actual",
            value: formatCurrency(totalActual, data.currency),
            hint: `of ${formatCurrency(totalBudgeted, data.currency)} planned`,
            tone: totalActual > totalBudgeted ? "danger" : "default",
          },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "checklists", label: "Ceremony Checklists", count: totalTasks },
          { value: "guests", label: "Guests & RSVP", count: confirmedHeads },
          { value: "vendors", label: "Vendors & Balances", count: data.vendors.length },
          { value: "budget", label: "Budget Tracker", count: data.budget.length },
          { value: "timeline", label: "Printable Timeline", count: data.timeline.length },
        ]}
      />

      {tab === "checklists" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {CEREMONIES.map((ceremony) => {
              const items = data.checklist.filter((c) => c.ceremony === ceremony);
              const done = items.filter((c) => c.done).length;
              const active = activeCeremony === ceremony;
              return (
                <button
                  key={ceremony}
                  type="button"
                  onClick={() => setActiveCeremony(ceremony)}
                  className={cn(
                    "cursor-pointer rounded-2xl border px-3.5 py-2 text-left text-xs transition-colors sm:text-sm",
                    active ? "border-primary bg-primary-soft text-primary" : "border-sidebar-border bg-sidebar text-sidebar-fg hover:border-primary/40",
                  )}
                >
                  <span className="font-semibold">{ceremony}</span>{" "}
                  <span className="opacity-75 tabular-nums">({done}/{items.length})</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <ProgressMeter
              label={`${activeCeremony} Preparation`}
              value={ceremonyDone}
              max={ceremonyItems.length}
              rightText={`${ceremonyDone} of ${ceremonyItems.length} tasks`}
              tone={ceremonyDone === ceremonyItems.length && ceremonyItems.length > 0 ? "success" : "primary"}
            />

            <form onSubmit={addChecklist} className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_auto]">
              <input
                className={mgmtInputClass}
                placeholder={`Add ${activeCeremony} task...`}
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
              />
              <input
                className={mgmtInputClass}
                placeholder="Assigned to (optional)"
                value={taskOwner}
                onChange={(e) => setTaskOwner(e.target.value)}
              />
              <Button type="submit" size="md">
                <Plus className="size-4" aria-hidden />
                Add Task
              </Button>
            </form>

            <ul className="mt-4 flex flex-col gap-2">
              {ceremonyItems.length === 0 ? (
                <EmptyBox text={`No tasks added for ${activeCeremony} yet.`} />
              ) : (
                ceremonyItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          checklist: d.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)),
                        }))
                      }
                      aria-label={`Toggle ${item.title}`}
                      className={cn(
                        "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                        item.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                      )}
                    >
                      {item.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm font-medium text-sidebar-fg-strong", item.done && "line-through opacity-60")}>
                        {item.title}
                      </p>
                      <p className="text-xs text-sidebar-fg">Owner: {item.owner}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, checklist: d.checklist.filter((c) => c.id !== item.id) }))}
                      aria-label="Delete task"
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}

      {tab === "guests" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="success">Confirmed: {confirmedHeads}</StatusPill>
              <StatusPill tone="warn">Pending: {pendingHeads}</StatusPill>
              <StatusPill tone="danger">Declined: {declinedHeads}</StatusPill>
            </div>
            <input
              className={cn(mgmtInputClass, "sm:w-64")}
              placeholder="Search guest or family..."
              value={guestSearch}
              onChange={(e) => setGuestSearch(e.target.value)}
            />
          </div>

          <form onSubmit={addGuest} className="grid gap-2 border-t border-sidebar-border pt-4 sm:grid-cols-[1.5fr_1fr_1fr_90px_auto]">
            <input className={mgmtInputClass} placeholder="Guest / Family name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            <select className={mgmtSelectClass} value={guestSide} onChange={(e) => setGuestSide(e.target.value as Guest["side"])}>
              <option value="Bride">Bride Side</option>
              <option value="Groom">Groom Side</option>
              <option value="Common">Common Friend</option>
            </select>
            <select className={mgmtSelectClass} value={guestRsvp} onChange={(e) => setGuestRsvp(e.target.value as Guest["rsvp"])}>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Declined">Declined</option>
            </select>
            <input type="number" min={1} max={50} className={mgmtInputClass} value={guestCount} onChange={(e) => setGuestCount(Number(e.target.value) || 1)} title="Party size" />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Guest
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Guest / Family</th>
                  <th className="py-2 pr-3">Side</th>
                  <th className="py-2 pr-3">Seats</th>
                  <th className="py-2 pr-3">RSVP Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredGuests.map((g) => (
                  <tr key={g.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3 font-medium text-sidebar-fg-strong">{g.name}</td>
                    <td className="py-2.5 pr-3 text-sidebar-fg">{g.side}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{g.count}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        className="h-8 rounded-lg border border-sidebar-border bg-sidebar-accent px-2 text-xs font-semibold text-sidebar-fg-strong"
                        value={g.rsvp}
                        onChange={(e) =>
                          setData((d) => ({
                            ...d,
                            guests: d.guests.map((x) => (x.id === g.id ? { ...x, rsvp: e.target.value as Guest["rsvp"] } : x)),
                          }))
                        }
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Pending">Pending</option>
                        <option value="Declined">Declined</option>
                      </select>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setData((d) => ({ ...d, guests: d.guests.filter((x) => x.id !== g.id) }))}
                        className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                        aria-label="Remove guest"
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

      {tab === "vendors" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form onSubmit={addVendor} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_120px_120px_auto]">
            <input className={mgmtInputClass} placeholder="Vendor name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Service (Decor, DJ...)" value={vendorCat} onChange={(e) => setVendorCat(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Phone" value={vendorPhone} onChange={(e) => setVendorPhone(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Total fee" value={vendorTotal} onChange={(e) => setVendorTotal(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Advance paid" value={vendorAdv} onChange={(e) => setVendorAdv(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Vendor
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.vendors.map((v) => {
              const balance = Math.max(0, v.totalFee - v.advancePaid);
              return (
                <div key={v.id} className="flex flex-col gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sidebar-fg-strong">{v.name}</p>
                      <p className="text-xs text-sidebar-fg">
                        {v.category} {v.phone ? `· ${v.phone}` : ""}
                      </p>
                    </div>
                    <StatusPill tone={balance === 0 ? "success" : "warn"}>
                      {balance === 0 ? "Settled" : `Due ${formatCurrency(balance, data.currency)}`}
                    </StatusPill>
                  </div>
                  <ProgressMeter
                    label={`Advance Paid: ${formatCurrency(v.advancePaid, data.currency)} / ${formatCurrency(v.totalFee, data.currency)}`}
                    value={v.advancePaid}
                    max={Math.max(1, v.totalFee)}
                    tone={balance === 0 ? "success" : "primary"}
                  />
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-sidebar-fg">Paid:</span>
                      <input
                        type="number"
                        className="h-8 w-28 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold text-sidebar-fg-strong"
                        value={v.advancePaid}
                        onChange={(e) =>
                          setData((d) => ({
                            ...d,
                            vendors: d.vendors.map((x) => (x.id === v.id ? { ...x, advancePaid: Math.max(0, Number(e.target.value) || 0) } : x)),
                          }))
                        }
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, vendors: d.vendors.filter((x) => x.id !== v.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete vendor"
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

      {tab === "budget" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <ProgressMeter
            label="Overall Budget Utilization"
            value={totalActual}
            max={Math.max(1, totalBudgeted)}
            rightText={`${formatCurrency(totalActual, data.currency)} / ${formatCurrency(totalBudgeted, data.currency)}`}
            tone={totalActual > totalBudgeted ? "danger" : "success"}
          />

          <form onSubmit={addBudgetRow} className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.3fr_130px_130px_1.2fr_auto]">
            <input className={mgmtInputClass} placeholder="Expense category" value={budgetCat} onChange={(e) => setBudgetCat(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Budgeted" value={budgetPlanned} onChange={(e) => setBudgetPlanned(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Actual spent" value={budgetActual} onChange={(e) => setBudgetActual(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Notes" value={budgetNote} onChange={(e) => setBudgetNote(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Row
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Budgeted</th>
                  <th className="py-2 pr-3">Actual</th>
                  <th className="py-2 pr-3">Variance</th>
                  <th className="py-2 pr-3">Notes</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.budget.map((b) => {
                  const diff = b.budgeted - b.actual;
                  return (
                    <tr key={b.id} className="border-b border-sidebar-border/60">
                      <td className="py-2.5 pr-3 font-medium text-sidebar-fg-strong">{b.category}</td>
                      <td className="py-2.5 pr-3 tabular-nums">{formatCurrency(b.budgeted, data.currency)}</td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          className="h-8 w-28 rounded-lg border border-sidebar-border bg-sidebar-accent px-2 text-xs font-semibold tabular-nums"
                          value={b.actual}
                          onChange={(e) =>
                            setData((d) => ({
                              ...d,
                              budget: d.budget.map((x) => (x.id === b.id ? { ...x, actual: Math.max(0, Number(e.target.value) || 0) } : x)),
                            }))
                          }
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusPill tone={diff >= 0 ? "success" : "danger"}>
                          {diff >= 0 ? `+${formatCurrency(diff, data.currency)}` : formatCurrency(diff, data.currency)}
                        </StatusPill>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-sidebar-fg">{b.notes || "—"}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, budget: d.budget.filter((x) => x.id !== b.id) }))}
                          className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                          aria-label="Delete budget line"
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

      {tab === "timeline" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="hidden print:block pb-4">
            <h1 className="text-2xl font-bold">{data.coupleName} — Wedding Event Timeline</h1>
            <p className="text-sm text-sidebar-fg">Wedding Date: {data.weddingDate} · Confirmed Guests: {confirmedHeads}</p>
          </div>

          <form onSubmit={addTimeline} className="grid gap-2 print:hidden sm:grid-cols-2 lg:grid-cols-[130px_145px_110px_1.3fr_1fr_1fr_auto]">
            <select className={mgmtSelectClass} value={tlCeremony} onChange={(e) => setTlCeremony(e.target.value as Ceremony)}>
              {CEREMONIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="date" className={mgmtInputClass} value={tlDate} onChange={(e) => setTlDate(e.target.value)} />
            <input type="time" className={mgmtInputClass} value={tlTime} onChange={(e) => setTlTime(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Ceremony / event activity" value={tlActivity} onChange={(e) => setTlActivity(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Venue / Lawn" value={tlVenue} onChange={(e) => setTlVenue(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Coordinator" value={tlCoord} onChange={(e) => setTlCoord(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <ol className="mt-5 flex flex-col gap-3">
            {data.timeline.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <StatusPill tone="primary">{item.ceremony}</StatusPill>
                  <span className="text-xs font-semibold text-sidebar-fg tabular-nums">{item.date} · {item.time}</span>
                  <div>
                    <p className="font-semibold text-sidebar-fg-strong">{item.activity}</p>
                    <p className="text-xs text-sidebar-fg">
                      {item.venue || "TBD Venue"} {item.coordinator ? `· Lead: ${item.coordinator}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, timeline: d.timeline.filter((x) => x.id !== item.id) }))}
                  className="cursor-pointer self-end rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger print:hidden sm:self-center"
                  aria-label="Remove timeline event"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </ManagementShell>
  );
}
