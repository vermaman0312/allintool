"use client";

import { useState } from "react";
import { Check, PartyPopper, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import { formatCurrency } from "./shared/export-helpers";
import {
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

type PartyGuest = { id: string; name: string; status: "Invited" | "Confirmed" | "Maybe" | "Declined"; adults: number; kids: number };
type DecorItem = { id: string; name: string; cost: number; bought: boolean };
type FoodItem = { id: string; name: string; perGuestQty: number; unit: string; manualQty: number | null; estCost: number };
type PartyTask = { id: string; task: string; assignee: string; dueTime: string; done: boolean };

type PartyState = {
  partyTitle: string;
  partyDate: string;
  theme: string;
  currency: string;
  budgetCap: number;
  guests: PartyGuest[];
  decor: DecorItem[];
  food: FoodItem[];
  tasks: PartyTask[];
};

const DEFAULT_PARTY: PartyState = {
  partyTitle: "Kittu's 6th Birthday Bash",
  partyDate: "2026-12-28",
  theme: "Space & Galaxy",
  currency: "₹",
  budgetCap: 25000,
  guests: [
    { id: "pg1", name: "Rohan & Family", status: "Confirmed", adults: 2, kids: 2 },
    { id: "pg2", name: "Meera Kapoor", status: "Confirmed", adults: 2, kids: 1 },
    { id: "pg3", name: "Arjun Sharma", status: "Maybe", adults: 1, kids: 1 },
    { id: "pg4", name: "Neha & Kabir", status: "Invited", adults: 2, kids: 1 },
  ],
  decor: [
    { id: "dc1", name: "Galaxy balloon arch kit", cost: 1400, bought: true },
    { id: "dc2", name: "LED neon Happy Birthday sign", cost: 1200, bought: false },
    { id: "dc3", name: "Paper plates, cups & return gift bags (25 pcs)", cost: 2200, bought: false },
  ],
  food: [
    { id: "fd1", name: "Pizza slices", perGuestQty: 2.5, unit: "slices", manualQty: null, estCost: 4800 },
    { id: "fd2", name: "Soft drinks / mocktails", perGuestQty: 2, unit: "glasses", manualQty: null, estCost: 1800 },
    { id: "fd3", name: "Birthday theme cake (kg)", perGuestQty: 0.15, unit: "kg", manualQty: 3, estCost: 3500 },
  ],
  tasks: [
    { id: "pt1", task: "Pick up cake before 4:00 PM", assignee: "Aman", dueTime: "16:00", done: false },
    { id: "pt2", task: "Set up photo booth backdrop & speaker", assignee: "Priya", dueTime: "17:00", done: true },
    { id: "pt3", task: "Pack return gift hampers for kids", assignee: "Riya", dueTime: "15:30", done: false },
  ],
};

type Tab = "guests" | "decor" | "food" | "tasks";

export function BirthdayPartyTool() {
  const { data, setData, resetData } = useManagementState("birthday-party", DEFAULT_PARTY);
  const [tab, setTab] = useState<Tab>("guests");

  const [gName, setGName] = useState("");
  const [gStatus, setGStatus] = useState<PartyGuest["status"]>("Invited");
  const [gAdults, setGAdults] = useState(2);
  const [gKids, setGKids] = useState(1);

  const [dName, setDName] = useState("");
  const [dCost, setDCost] = useState("");

  const [fName, setFName] = useState("");
  const [fPerGuest, setFPerGuest] = useState("2");
  const [fUnit, setFUnit] = useState("servings");
  const [fCost, setFCost] = useState("");

  const [tTask, setTTask] = useState("");
  const [tAssignee, setTAssignee] = useState("");
  const [tDue, setTDue] = useState("17:00");

  const confirmedHeads = data.guests
    .filter((g) => g.status === "Confirmed")
    .reduce((s, g) => s + g.adults + g.kids, 0);
  const totalInvited = data.guests.reduce((s, g) => s + g.adults + g.kids, 0);
  const decorCost = data.decor.reduce((s, i) => s + i.cost, 0);
  const foodCost = data.food.reduce((s, i) => s + i.estCost, 0);
  const totalEstimated = decorCost + foodCost;
  const doneTasks = data.tasks.filter((t) => t.done).length;

  return (
    <ManagementShell
      icon={PartyPopper}
      title="Birthday & Party Manager"
      description="Coordinate guest headcount & invites, theme decor shopping, auto-scaled food & drinks, task assignments and party budget."
      onReset={() => resetData(DEFAULT_PARTY)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Party Title">
          <input className={mgmtInputClass} value={data.partyTitle} onChange={(e) => setData((d) => ({ ...d, partyTitle: e.target.value }))} />
        </Field>
        <Field label="Theme">
          <input className={mgmtInputClass} value={data.theme} onChange={(e) => setData((d) => ({ ...d, theme: e.target.value }))} />
        </Field>
        <Field label="Date">
          <input type="date" className={mgmtInputClass} value={data.partyDate} onChange={(e) => setData((d) => ({ ...d, partyDate: e.target.value }))} />
        </Field>
        <Field label={`Budget Cap (${data.currency})`}>
          <input type="number" className={mgmtInputClass} value={data.budgetCap} onChange={(e) => setData((d) => ({ ...d, budgetCap: Math.max(0, Number(e.target.value) || 0) }))} />
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Confirmed Headcount", value: `${confirmedHeads}`, hint: `${totalInvited} total invited`, tone: "primary" },
          { label: "Decor & Shopping", value: formatCurrency(decorCost, data.currency), hint: `${data.decor.filter((d) => d.bought).length}/${data.decor.length} bought`, tone: "default" },
          { label: "Tasks Done", value: `${doneTasks}/${data.tasks.length}`, hint: `${data.theme} theme`, tone: doneTasks === data.tasks.length ? "success" : "warn" },
          {
            label: "Budget Summary",
            value: formatCurrency(totalEstimated, data.currency),
            hint: `of ${formatCurrency(data.budgetCap, data.currency)} cap`,
            tone: totalEstimated > data.budgetCap ? "danger" : "success",
          },
        ]}
      />

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4">
        <ProgressMeter
          label="Party Budget Usage (Decor + Food & Drinks)"
          value={totalEstimated}
          max={Math.max(1, data.budgetCap)}
          rightText={`${formatCurrency(totalEstimated, data.currency)} / ${formatCurrency(data.budgetCap, data.currency)}`}
          tone={totalEstimated > data.budgetCap ? "danger" : "success"}
        />
      </div>

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "guests", label: "Guests & Headcount", count: confirmedHeads },
          { value: "decor", label: "Theme & Decor List", count: data.decor.length },
          { value: "food", label: "Food & Drink Planner", count: data.food.length },
          { value: "tasks", label: "Task Assignments", count: data.tasks.length },
        ]}
      />

      {tab === "guests" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!gName.trim()) return;
              setData((d) => ({
                ...d,
                guests: [...d.guests, { id: uid("pg"), name: gName.trim(), status: gStatus, adults: Math.max(0, gAdults), kids: Math.max(0, gKids) }],
              }));
              setGName("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_140px_100px_100px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Guest / Family name" value={gName} onChange={(e) => setGName(e.target.value)} />
            <select className={mgmtSelectClass} value={gStatus} onChange={(e) => setGStatus(e.target.value as PartyGuest["status"])}>
              <option value="Invited">Invited</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Maybe">Maybe</option>
              <option value="Declined">Declined</option>
            </select>
            <input type="number" min={0} className={mgmtInputClass} value={gAdults} onChange={(e) => setGAdults(Number(e.target.value) || 0)} title="Adults" placeholder="Adults" />
            <input type="number" min={0} className={mgmtInputClass} value={gKids} onChange={(e) => setGKids(Number(e.target.value) || 0)} title="Kids" placeholder="Kids" />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Guest
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Guest</th>
                  <th className="py-2 pr-3">Adults</th>
                  <th className="py-2 pr-3">Kids</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.guests.map((g) => (
                  <tr key={g.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3 font-medium text-sidebar-fg-strong">{g.name}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{g.adults}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{g.kids}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        className="h-8 rounded-lg border border-sidebar-border bg-sidebar-accent px-2 text-xs font-semibold"
                        value={g.status}
                        onChange={(e) =>
                          setData((d) => ({
                            ...d,
                            guests: d.guests.map((x) => (x.id === g.id ? { ...x, status: e.target.value as PartyGuest["status"] } : x)),
                          }))
                        }
                      >
                        <option value="Invited">Invited</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Maybe">Maybe</option>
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

      {tab === "decor" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!dName.trim()) return;
              setData((d) => ({
                ...d,
                decor: [...d.decor, { id: uid("dc"), name: dName.trim(), cost: Math.max(0, Number(dCost) || 0), bought: false }],
              }));
              setDName("");
              setDCost("");
            }}
            className="grid gap-2 sm:grid-cols-[1.6fr_140px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Decor / Return gift / Supply item" value={dName} onChange={(e) => setDName(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Estimated cost" value={dCost} onChange={(e) => setDCost(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Item
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.decor.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      decor: d.decor.map((x) => (x.id === item.id ? { ...x, bought: !x.bought } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    item.bought ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {item.bought && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <span className={cn("flex-1 text-sm font-medium", item.bought && "line-through opacity-60")}>{item.name}</span>
                <StatusPill tone={item.bought ? "success" : "neutral"}>{formatCurrency(item.cost, data.currency)}</StatusPill>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, decor: d.decor.filter((x) => x.id !== item.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove decor item"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "food" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <p className="mb-3 text-xs text-sidebar-fg">
            Suggested quantities scale automatically for <strong>{confirmedHeads} confirmed guests</strong> (you can override manually anytime).
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!fName.trim()) return;
              setData((d) => ({
                ...d,
                food: [...d.food, { id: uid("fd"), name: fName.trim(), perGuestQty: Math.max(0.1, Number(fPerGuest) || 1), unit: fUnit.trim() || "pcs", manualQty: null, estCost: Math.max(0, Number(fCost) || 0) }],
              }));
              setFName("");
              setFCost("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_110px_110px_120px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Dish or beverage" value={fName} onChange={(e) => setFName(e.target.value)} />
            <input type="number" step="0.1" className={mgmtInputClass} placeholder="Per guest" value={fPerGuest} onChange={(e) => setFPerGuest(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Unit (slices, L)" value={fUnit} onChange={(e) => setFUnit(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Est. cost" value={fCost} onChange={(e) => setFCost(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Menu
            </Button>
          </form>

          <div className="mt-4 flex flex-col gap-2.5">
            {data.food.map((f) => {
              const suggested = Math.ceil(f.perGuestQty * Math.max(1, confirmedHeads));
              const qty = f.manualQty ?? suggested;
              return (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                  <div>
                    <p className="font-semibold text-sidebar-fg-strong">{f.name}</p>
                    <p className="text-xs text-sidebar-fg">
                      {f.perGuestQty} {f.unit}/guest → Auto-suggested: <strong>{suggested} {f.unit}</strong> · Cost: {formatCurrency(f.estCost, data.currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-sidebar-fg">Order qty:</span>
                    <input
                      type="number"
                      className="h-8 w-20 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold tabular-nums"
                      value={qty}
                      onChange={(e) =>
                        setData((d) => ({
                          ...d,
                          food: d.food.map((x) => (x.id === f.id ? { ...x, manualQty: Math.max(0, Number(e.target.value) || 0) } : x)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, food: d.food.filter((x) => x.id !== f.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete food item"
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

      {tab === "tasks" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tTask.trim()) return;
              setData((d) => ({
                ...d,
                tasks: [...d.tasks, { id: uid("pt"), task: tTask.trim(), assignee: tAssignee.trim() || "Host", dueTime: tDue, done: false }],
              }));
              setTTask("");
              setTAssignee("");
            }}
            className="grid gap-2 sm:grid-cols-[1.6fr_160px_110px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Task description" value={tTask} onChange={(e) => setTTask(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Assigned to" value={tAssignee} onChange={(e) => setTAssignee(e.target.value)} />
            <input type="time" className={mgmtInputClass} value={tDue} onChange={(e) => setTDue(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Assign
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    t.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {t.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium", t.done && "line-through opacity-60")}>{t.task}</p>
                  <p className="text-xs text-sidebar-fg">Assignee: {t.assignee} · By {t.dueTime}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Delete task"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ManagementShell>
  );
}
