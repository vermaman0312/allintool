"use client";

import { useState } from "react";
import { Check, Hammer, Phone, Plus, Trash2 } from "lucide-react";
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

type Trade = "Electrical" | "Plumbing" | "Painting" | "Carpentry" | "Flooring";
type RenoTask = { id: string; room: string; trade: Trade; task: string; status: "Pending" | "In Progress" | "Done" };
type CostEntry = { id: string; kind: "Material" | "Labor"; trade: Trade; item: string; room: string; cost: number; paid: boolean };
type Contractor = { id: string; name: string; trade: Trade; phone: string; rateNote: string };
type Milestone = { id: string; phase: string; targetDate: string; done: boolean };

type RenoState = {
  projectName: string;
  budgetCap: number;
  currency: string;
  tasks: RenoTask[];
  costs: CostEntry[];
  contractors: Contractor[];
  milestones: Milestone[];
};

const TRADES: Trade[] = ["Electrical", "Plumbing", "Painting", "Carpentry", "Flooring"];
const ROOMS = ["Living Room", "Kitchen", "Master Bedroom", "Bathroom", "Balcony", "Whole Home"];

const DEFAULT_RENO: RenoState = {
  projectName: "3BHK Home Refresh",
  budgetCap: 350000,
  currency: "₹",
  tasks: [
    { id: "rn1", room: "Kitchen", trade: "Plumbing", task: "Install RO line & dual sink mixer", status: "Done" },
    { id: "rn2", room: "Living Room", trade: "Electrical", task: "Rewire false ceiling warm LED coves", status: "In Progress" },
    { id: "rn3", room: "Master Bedroom", trade: "Carpentry", task: "Build floor-to-ceiling sliding wardrobe", status: "In Progress" },
    { id: "rn4", room: "Whole Home", trade: "Painting", task: "2 coats primer + washable emulsion", status: "Pending" },
  ],
  costs: [
    { id: "rc1", kind: "Material", trade: "Carpentry", item: "BWP Plywood & Laminates (28 sheets)", room: "Master Bedroom", cost: 86000, paid: true },
    { id: "rc2", kind: "Labor", trade: "Carpentry", item: "Wardrobe carpentry advance", room: "Master Bedroom", cost: 35000, paid: true },
    { id: "rc3", kind: "Material", trade: "Electrical", item: "Modular switches & Havells FR cables", room: "Living Room", cost: 24500, paid: false },
    { id: "rc4", kind: "Material", trade: "Painting", item: "Asian Paints Royale 40L + putty", room: "Whole Home", cost: 32000, paid: false },
  ],
  contractors: [
    { id: "ct1", name: "Ramesh Vishwakarma", trade: "Carpentry", phone: "+91 98221 55430", rateNote: "₹1,450 / sq.ft turnkey" },
    { id: "ct2", name: "Suresh Electric Works", trade: "Electrical", phone: "+91 98199 33210", rateNote: "₹250 per point + DB panel" },
    { id: "ct3", name: "Imran Paint Crew", trade: "Painting", phone: "+91 97654 22190", rateNote: "₹28 / sq.ft labor" },
  ],
  milestones: [
    { id: "ms1", phase: "Civil, Plumbing & Concealed Wiring Sign-off", targetDate: "2026-12-20", done: true },
    { id: "ms2", phase: "False Ceiling & Wardrobe Carcass Complete", targetDate: "2026-12-28", done: false },
    { id: "ms3", phase: "Final Paint Coat, Lights & Deep Clean", targetDate: "2027-01-05", done: false },
  ],
};

type Tab = "tasks" | "costs" | "contractors" | "milestones";

export function HomeRenovationTool() {
  const { data, setData, resetData } = useManagementState("home-renovation", DEFAULT_RENO);
  const [tab, setTab] = useState<Tab>("tasks");
  const [roomFilter, setRoomFilter] = useState("All");

  const [tRoom, setTRoom] = useState("Living Room");
  const [tTrade, setTTrade] = useState<Trade>("Electrical");
  const [tTitle, setTTitle] = useState("");

  const [cKind, setCKind] = useState<CostEntry["kind"]>("Material");
  const [cTrade, setCTrade] = useState<Trade>("Painting");
  const [cItem, setCItem] = useState("");
  const [cRoom, setCRoom] = useState("Whole Home");
  const [cCost, setCCost] = useState("");

  const [conName, setConName] = useState("");
  const [conTrade, setConTrade] = useState<Trade>("Plumbing");
  const [conPhone, setConPhone] = useState("");
  const [conRate, setConRate] = useState("");

  const [msPhase, setMsPhase] = useState("");
  const [msDate, setMsDate] = useState("2027-01-10");

  const totalMaterial = data.costs.filter((c) => c.kind === "Material").reduce((s, c) => s + c.cost, 0);
  const totalLabor = data.costs.filter((c) => c.kind === "Labor").reduce((s, c) => s + c.cost, 0);
  const totalSpend = totalMaterial + totalLabor;
  const tasksDone = data.tasks.filter((t) => t.status === "Done").length;
  const msDone = data.milestones.filter((m) => m.done).length;

  const visibleTasks = roomFilter === "All" ? data.tasks : data.tasks.filter((t) => t.room === roomFilter);

  return (
    <ManagementShell
      icon={Hammer}
      title="Home Renovation Manager"
      description="Coordinate room-by-room electrical, plumbing, painting & carpentry work, track material vs labor costs and contractor contacts."
      onReset={() => resetData(DEFAULT_RENO)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-3">
        <Field label="Project Name">
          <input className={mgmtInputClass} value={data.projectName} onChange={(e) => setData((d) => ({ ...d, projectName: e.target.value }))} />
        </Field>
        <Field label={`Total Budget (${data.currency})`}>
          <input type="number" className={mgmtInputClass} value={data.budgetCap} onChange={(e) => setData((d) => ({ ...d, budgetCap: Math.max(0, Number(e.target.value) || 0) }))} />
        </Field>
        <Field label="Currency">
          <select className={mgmtSelectClass} value={data.currency} onChange={(e) => setData((d) => ({ ...d, currency: e.target.value }))}>
            <option value="₹">INR (₹)</option>
            <option value="$">USD ($)</option>
            <option value="€">EUR (€)</option>
          </select>
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Room Tasks Done", value: `${tasksDone}/${data.tasks.length}`, hint: `${data.tasks.filter((t) => t.status === "In Progress").length} in progress`, tone: "primary" },
          { label: "Materials + Labor", value: formatCurrency(totalSpend, data.currency), hint: `Mat ${formatCurrency(totalMaterial, data.currency)} · Lab ${formatCurrency(totalLabor, data.currency)}`, tone: totalSpend > data.budgetCap ? "danger" : "default" },
          { label: "Contractors", value: `${data.contractors.length}`, hint: "Saved trade contacts", tone: "default" },
          { label: "Milestones", value: `${msDone}/${data.milestones.length}`, hint: "Project phases", tone: msDone === data.milestones.length ? "success" : "warn" },
        ]}
      />

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4">
        <ProgressMeter
          label="Renovation Budget Consumption"
          value={totalSpend}
          max={Math.max(1, data.budgetCap)}
          rightText={`${formatCurrency(totalSpend, data.currency)} / ${formatCurrency(data.budgetCap, data.currency)}`}
          tone={totalSpend > data.budgetCap ? "danger" : "success"}
        />
      </div>

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "tasks", label: "Room Task Tracker", count: data.tasks.length },
          { value: "costs", label: "Material & Labor Log", count: data.costs.length },
          { value: "contractors", label: "Contractors", count: data.contractors.length },
          { value: "milestones", label: "Milestones", count: `${msDone}/${data.milestones.length}` },
        ]}
      />

      {tab === "tasks" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["All", ...ROOMS].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoomFilter(r)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                  roomFilter === r ? "border-primary bg-primary-soft text-primary" : "border-sidebar-border text-sidebar-fg hover:border-primary/40"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tTitle.trim()) return;
              setData((d) => ({ ...d, tasks: [...d.tasks, { id: uid("rn"), room: tRoom, trade: tTrade, task: tTitle.trim(), status: "Pending" }] }));
              setTTitle("");
            }}
            className="grid gap-2 sm:grid-cols-[150px_140px_1.6fr_auto]"
          >
            <select className={mgmtSelectClass} value={tRoom} onChange={(e) => setTRoom(e.target.value)}>
              {ROOMS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select className={mgmtSelectClass} value={tTrade} onChange={(e) => setTTrade(e.target.value as Trade)}>
              {TRADES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Task details (e.g., Concealed copper piping)" value={tTitle} onChange={(e) => setTTitle(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Task
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {visibleTasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusPill tone="primary">{t.trade}</StatusPill>
                    <span className="text-xs font-semibold text-sidebar-fg">{t.room}</span>
                  </div>
                  <p className={cn("mt-1 text-sm font-medium text-sidebar-fg-strong", t.status === "Done" && "line-through opacity-60")}>{t.task}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="h-8 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold"
                    value={t.status}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, status: e.target.value as RenoTask["status"] } : x)),
                      }))
                    }
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Done">Done</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Remove task"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "costs" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!cItem.trim()) return;
              setData((d) => ({
                ...d,
                costs: [...d.costs, { id: uid("rc"), kind: cKind, trade: cTrade, item: cItem.trim(), room: cRoom, cost: Math.max(0, Number(cCost) || 0), paid: false }],
              }));
              setCItem("");
              setCCost("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[120px_130px_1.5fr_140px_115px_auto]"
          >
            <select className={mgmtSelectClass} value={cKind} onChange={(e) => setCKind(e.target.value as CostEntry["kind"])}>
              <option value="Material">Material</option>
              <option value="Labor">Labor</option>
            </select>
            <select className={mgmtSelectClass} value={cTrade} onChange={(e) => setCTrade(e.target.value as Trade)}>
              {TRADES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Item / Labor description" value={cItem} onChange={(e) => setCItem(e.target.value)} />
            <select className={mgmtSelectClass} value={cRoom} onChange={(e) => setCRoom(e.target.value)}>
              {ROOMS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <input type="number" className={mgmtInputClass} placeholder="Cost" value={cCost} onChange={(e) => setCCost(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Type / Trade</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Room</th>
                  <th className="py-2 pr-3">Cost</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.costs.map((c) => (
                  <tr key={c.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3">
                      <StatusPill tone={c.kind === "Material" ? "primary" : "warn"}>{c.kind}</StatusPill>{" "}
                      <span className="text-xs text-sidebar-fg">{c.trade}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{c.item}</td>
                    <td className="py-2.5 pr-3 text-xs text-sidebar-fg">{c.room}</td>
                    <td className="py-2.5 pr-3 font-semibold tabular-nums">{formatCurrency(c.cost, data.currency)}</td>
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() =>
                          setData((d) => ({
                            ...d,
                            costs: d.costs.map((x) => (x.id === c.id ? { ...x, paid: !x.paid } : x)),
                          }))
                        }
                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          c.paid ? "bg-success-soft text-success" : "bg-warn-soft text-warn"
                        }`}
                      >
                        {c.paid ? "Paid" : "Pending"}
                      </button>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setData((d) => ({ ...d, costs: d.costs.filter((x) => x.id !== c.id) }))}
                        className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                        aria-label="Delete cost entry"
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

      {tab === "contractors" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!conName.trim()) return;
              setData((d) => ({
                ...d,
                contractors: [...d.contractors, { id: uid("ct"), name: conName.trim(), trade: conTrade, phone: conPhone.trim(), rateNote: conRate.trim() }],
              }));
              setConName("");
              setConPhone("");
              setConRate("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.3fr_130px_1fr_1.2fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Contractor name" value={conName} onChange={(e) => setConName(e.target.value)} />
            <select className={mgmtSelectClass} value={conTrade} onChange={(e) => setConTrade(e.target.value as Trade)}>
              {TRADES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Phone number" value={conPhone} onChange={(e) => setConPhone(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Agreed rate / terms" value={conRate} onChange={(e) => setConRate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Contact
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.contractors.map((c) => (
              <div key={c.id} className="flex flex-col justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div>
                  <StatusPill tone="primary">{c.trade}</StatusPill>
                  <p className="mt-2 font-semibold text-sidebar-fg-strong">{c.name}</p>
                  <p className="text-xs text-sidebar-fg">{c.rateNote || "Rate TBD"}</p>
                </div>
                <div className="flex items-center justify-between pt-2">
                  {c.phone ? (
                    <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                      <Phone className="size-3.5" aria-hidden />
                      {c.phone}
                    </a>
                  ) : (
                    <span className="text-xs text-sidebar-fg">No phone</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, contractors: d.contractors.filter((x) => x.id !== c.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Remove contractor"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "milestones" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!msPhase.trim()) return;
              setData((d) => ({ ...d, milestones: [...d.milestones, { id: uid("ms"), phase: msPhase.trim(), targetDate: msDate, done: false }] }));
              setMsPhase("");
            }}
            className="grid gap-2 sm:grid-cols-[1.7fr_150px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Milestone phase sign-off..." value={msPhase} onChange={(e) => setMsPhase(e.target.value)} />
            <input type="date" className={mgmtInputClass} value={msDate} onChange={(e) => setMsDate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Milestone
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.milestones.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      milestones: d.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    m.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {m.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium", m.done && "line-through opacity-60")}>{m.phase}</p>
                  <p className="text-xs text-sidebar-fg">Target: {m.targetDate}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, milestones: d.milestones.filter((x) => x.id !== m.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove milestone"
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
