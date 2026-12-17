"use client";

import { useMemo, useState } from "react";
import { Check, Plane, Plus, Sparkles, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import { formatCurrency } from "./shared/export-helpers";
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

type TripType = "Beach" | "Hill Station" | "Business" | "International";
type ItineraryStop = { id: string; day: number; time: string; place: string; notes: string };
type Booking = { id: string; kind: "Flight" | "Hotel" | "Train" | "Cab"; title: string; refCode: string; date: string; cost: number };
type PackingItem = { id: string; label: string; category: string; packed: boolean };
type BudgetLine = { id: string; category: string; planned: number; spent: number };
type SharedExpense = { id: string; title: string; paidBy: string; amount: number };

type VacationState = {
  tripName: string;
  tripType: TripType;
  currency: string;
  travelers: string[];
  itinerary: ItineraryStop[];
  bookings: Booking[];
  packing: PackingItem[];
  budget: BudgetLine[];
  sharedExpenses: SharedExpense[];
};

const PACKING_TEMPLATES: Record<TripType, Omit<PackingItem, "id">[]> = {
  Beach: [
    { label: "SPF 50 sunscreen & aloe gel", category: "Toiletries", packed: false },
    { label: "Swimwear, flip-flops & beach towel", category: "Clothing", packed: false },
    { label: "Sunglasses & wide-brim hat", category: "Accessories", packed: false },
    { label: "Waterproof phone pouch", category: "Tech", packed: false },
  ],
  "Hill Station": [
    { label: "Thermal base layers & fleece jacket", category: "Clothing", packed: false },
    { label: "Grip hiking shoes & warm socks", category: "Footwear", packed: false },
    { label: "Power bank & charging cables", category: "Tech", packed: false },
    { label: "Lip balm, motion sickness tabs", category: "Health", packed: false },
  ],
  Business: [
    { label: "Blazer / formal shirts & dress shoes", category: "Clothing", packed: false },
    { label: "Laptop, charger & presentation adapter", category: "Tech", packed: false },
    { label: "Company ID, badge & business cards", category: "Documents", packed: false },
  ],
  International: [
    { label: "Passport, visa printout & travel insurance", category: "Documents", packed: false },
    { label: "Universal power adapter & forex card", category: "Tech & Money", packed: false },
    { label: "Prescriptions & first-aid pouch", category: "Health", packed: false },
  ],
};

const DEFAULT_VACATION: VacationState = {
  tripName: "Goa Long Weekend",
  tripType: "Beach",
  currency: "₹",
  travelers: ["Aman", "Priya", "Rohan"],
  itinerary: [
    { id: "it1", day: 1, time: "14:00", place: "Hotel Check-in & Baga Beach Sunset", notes: "Rent scooters near gate" },
    { id: "it2", day: 2, time: "10:00", place: "Fort Aguada & Candolim Water Sports", notes: "Carry dry bag" },
    { id: "it3", day: 3, time: "11:00", place: "Fontainhas Latin Quarter Walk & Cafe", notes: "Souvenir shopping" },
  ],
  bookings: [
    { id: "bk1", kind: "Flight", title: "DEL → GOI Indigo 6E-412", refCode: "PNR X9K2L", date: "2026-12-24", cost: 18400 },
    { id: "bk2", kind: "Hotel", title: "Seabreeze Resort (3 Nights)", refCode: "RES-8842", date: "2026-12-24", cost: 21000 },
  ],
  packing: PACKING_TEMPLATES.Beach.map((p, idx) => ({ ...p, id: `pk_${idx}`, packed: idx === 0 })),
  budget: [
    { id: "vb1", category: "Flights & Trains", planned: 20000, spent: 18400 },
    { id: "vb2", category: "Stay", planned: 22000, spent: 21000 },
    { id: "vb3", category: "Food & Activities", planned: 15000, spent: 7200 },
  ],
  sharedExpenses: [
    { id: "se1", title: "Resort booking deposit", paidBy: "Aman", amount: 21000 },
    { id: "se2", title: "Airport cabs & scooter rental", paidBy: "Priya", amount: 4500 },
    { id: "se3", title: "Beach shack dinner", paidBy: "Rohan", amount: 3600 },
  ],
};

function computeSettlements(travelers: string[], expenses: SharedExpense[]) {
  if (travelers.length === 0) return { perPerson: 0, total: 0, balances: [] as { name: string; net: number }[], transfers: [] as { from: string; to: string; amount: number }[] };
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const perPerson = total / travelers.length;
  const paidMap = new Map<string, number>(travelers.map((t) => [t, 0]));
  for (const e of expenses) {
    paidMap.set(e.paidBy, (paidMap.get(e.paidBy) ?? 0) + e.amount);
  }
  const balances = travelers.map((name) => ({
    name,
    net: Number(((paidMap.get(name) ?? 0) - perPerson).toFixed(2)),
  }));
  const debtors = balances.filter((b) => b.net < -0.5).map((b) => ({ name: b.name, amt: -b.net })).sort((a, b) => b.amt - a.amt);
  const creditors = balances.filter((b) => b.net > 0.5).map((b) => ({ name: b.name, amt: b.net })).sort((a, b) => b.amt - a.amt);

  const transfers: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay > 0.5) {
      transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(pay) });
    }
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt <= 0.5) i++;
    if (creditors[j].amt <= 0.5) j++;
  }
  return { perPerson, total, balances, transfers };
}

type Tab = "itinerary" | "bookings" | "packing" | "budget" | "splitter";

export function VacationPlanningTool() {
  const { data, setData, resetData } = useManagementState("vacation-planning", DEFAULT_VACATION);
  const [tab, setTab] = useState<Tab>("itinerary");

  const [dayNum, setDayNum] = useState(1);
  const [stopTime, setStopTime] = useState("09:00");
  const [stopPlace, setStopPlace] = useState("");
  const [stopNotes, setStopNotes] = useState("");

  const [bkKind, setBkKind] = useState<Booking["kind"]>("Hotel");
  const [bkTitle, setBkTitle] = useState("");
  const [bkRef, setBkRef] = useState("");
  const [bkDate, setBkDate] = useState("2026-12-24");
  const [bkCost, setBkCost] = useState("");

  const [packLabel, setPackLabel] = useState("");
  const [packCat, setPackCat] = useState("Clothing");

  const [bgCat, setBgCat] = useState("");
  const [bgPlan, setBgPlan] = useState("");
  const [bgSpent, setBgSpent] = useState("");

  const [newTraveler, setNewTraveler] = useState("");
  const [expTitle, setExpTitle] = useState("");
  const [expPaidBy, setExpPaidBy] = useState("Aman");
  const [expAmt, setExpAmt] = useState("");

  const totalPlanned = data.budget.reduce((s, b) => s + b.planned, 0);
  const totalSpent = data.budget.reduce((s, b) => s + b.spent, 0);
  const packedCount = data.packing.filter((p) => p.packed).length;
  const split = useMemo(() => computeSettlements(data.travelers, data.sharedExpenses), [data.travelers, data.sharedExpenses]);

  const applyPackingTemplate = (type: TripType) => {
    setData((d) => {
      const existing = new Set(d.packing.map((p) => p.label.toLowerCase()));
      const additions = PACKING_TEMPLATES[type]
        .filter((t) => !existing.has(t.label.toLowerCase()))
        .map((t) => ({ ...t, id: uid("pk") }));
      return { ...d, tripType: type, packing: [...d.packing, ...additions] };
    });
  };

  return (
    <ManagementShell
      icon={Plane}
      title="Vacation Planning Management"
      description="Build day-by-day itineraries, log travel bookings, pack smart by trip type, track trip budget and split group expenses."
      onReset={() => resetData(DEFAULT_VACATION)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-3">
        <Field label="Trip Title">
          <input className={mgmtInputClass} value={data.tripName} onChange={(e) => setData((d) => ({ ...d, tripName: e.target.value }))} />
        </Field>
        <Field label="Trip Type (Smart Packing)">
          <select
            className={mgmtSelectClass}
            value={data.tripType}
            onChange={(e) => applyPackingTemplate(e.target.value as TripType)}
          >
            {(Object.keys(PACKING_TEMPLATES) as TripType[]).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Currency">
          <select className={mgmtSelectClass} value={data.currency} onChange={(e) => setData((d) => ({ ...d, currency: e.target.value }))}>
            <option value="₹">INR (₹)</option>
            <option value="$">USD ($)</option>
            <option value="€">EUR (€)</option>
            <option value="£">GBP (£)</option>
          </select>
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Itinerary Stops", value: `${data.itinerary.length}`, hint: `${data.bookings.length} bookings logged`, tone: "primary" },
          { label: "Packing Ready", value: `${packedCount}/${data.packing.length}`, hint: `${data.tripType} checklist`, tone: packedCount === data.packing.length && data.packing.length > 0 ? "success" : "default" },
          { label: "Trip Spent", value: formatCurrency(totalSpent, data.currency), hint: `of ${formatCurrency(totalPlanned, data.currency)} budget`, tone: totalSpent > totalPlanned ? "danger" : "success" },
          { label: "Group Split / Person", value: formatCurrency(split.perPerson, data.currency), hint: `${data.travelers.length} travelers · ${split.transfers.length} transfers`, tone: "warn" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "itinerary", label: "Day-by-Day Itinerary", count: data.itinerary.length },
          { value: "bookings", label: "Bookings Log", count: data.bookings.length },
          { value: "packing", label: "Smart Packing", count: `${packedCount}/${data.packing.length}` },
          { value: "budget", label: "Trip Budget", count: data.budget.length },
          { value: "splitter", label: "Group Expense Splitter", count: split.transfers.length },
        ]}
      />

      {tab === "itinerary" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!stopPlace.trim()) return;
              setData((d) => ({
                ...d,
                itinerary: [...d.itinerary, { id: uid("it"), day: Math.max(1, dayNum), time: stopTime, place: stopPlace.trim(), notes: stopNotes.trim() }]
                  .sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)),
              }));
              setStopPlace("");
              setStopNotes("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[90px_110px_1.4fr_1.2fr_auto]"
          >
            <input type="number" min={1} className={mgmtInputClass} value={dayNum} onChange={(e) => setDayNum(Number(e.target.value) || 1)} title="Day #" />
            <input type="time" className={mgmtInputClass} value={stopTime} onChange={(e) => setStopTime(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Activity / Destination" value={stopPlace} onChange={(e) => setStopPlace(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Notes / Address" value={stopNotes} onChange={(e) => setStopNotes(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Stop
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2.5">
            {data.itinerary.length === 0 ? (
              <EmptyBox text="Add your Day 1 stops above to build the itinerary." />
            ) : (
              data.itinerary.map((stop) => (
                <li key={stop.id} className="flex items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusPill tone="primary">Day {stop.day}</StatusPill>
                    <span className="text-xs font-semibold text-sidebar-fg tabular-nums">{stop.time}</span>
                    <div>
                      <p className="font-semibold text-sidebar-fg-strong">{stop.place}</p>
                      {stop.notes && <p className="text-xs text-sidebar-fg">{stop.notes}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, itinerary: d.itinerary.filter((x) => x.id !== stop.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete stop"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      {tab === "bookings" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!bkTitle.trim()) return;
              setData((d) => ({
                ...d,
                bookings: [...d.bookings, { id: uid("bk"), kind: bkKind, title: bkTitle.trim(), refCode: bkRef.trim(), date: bkDate, cost: Math.max(0, Number(bkCost) || 0) }],
              }));
              setBkTitle("");
              setBkRef("");
              setBkCost("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[110px_1.5fr_1fr_140px_110px_auto]"
          >
            <select className={mgmtSelectClass} value={bkKind} onChange={(e) => setBkKind(e.target.value as Booking["kind"])}>
              <option value="Flight">Flight</option>
              <option value="Hotel">Hotel</option>
              <option value="Train">Train</option>
              <option value="Cab">Cab / Car</option>
            </select>
            <input className={mgmtInputClass} placeholder="Booking details" value={bkTitle} onChange={(e) => setBkTitle(e.target.value)} />
            <input className={mgmtInputClass} placeholder="PNR / Ref #" value={bkRef} onChange={(e) => setBkRef(e.target.value)} />
            <input type="date" className={mgmtInputClass} value={bkDate} onChange={(e) => setBkDate(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Cost" value={bkCost} onChange={(e) => setBkCost(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.bookings.map((b) => (
              <div key={b.id} className="flex items-start justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusPill tone="primary">{b.kind}</StatusPill>
                    <span className="text-xs text-sidebar-fg">{b.date}</span>
                  </div>
                  <p className="mt-1.5 font-semibold text-sidebar-fg-strong">{b.title}</p>
                  <p className="text-xs text-sidebar-fg">Ref: {b.refCode || "—"} · {formatCurrency(b.cost, data.currency)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, bookings: d.bookings.filter((x) => x.id !== b.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove booking"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "packing" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[200px]">
              <ProgressMeter label={`${data.tripType} Packing Checklist`} value={packedCount} max={Math.max(1, data.packing.length)} rightText={`${packedCount} / ${data.packing.length}`} tone="success" />
            </div>
            <Button size="sm" variant="soft" onClick={() => applyPackingTemplate(data.tripType)}>
              <Sparkles className="size-3.5" aria-hidden />
              Add {data.tripType} Essentials
            </Button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!packLabel.trim()) return;
              setData((d) => ({
                ...d,
                packing: [...d.packing, { id: uid("pk"), label: packLabel.trim(), category: packCat, packed: false }],
              }));
              setPackLabel("");
            }}
            className="grid gap-2 sm:grid-cols-[1.5fr_160px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Add item to pack..." value={packLabel} onChange={(e) => setPackLabel(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Category" value={packCat} onChange={(e) => setPackCat(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Item
            </Button>
          </form>

          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {data.packing.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      packing: d.packing.map((x) => (x.id === item.id ? { ...x, packed: !x.packed } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    item.packed ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {item.packed && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium text-sidebar-fg-strong", item.packed && "line-through opacity-60")}>{item.label}</p>
                  <p className="text-xs text-sidebar-fg">{item.category}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, packing: d.packing.filter((x) => x.id !== item.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove packing item"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "budget" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <ProgressMeter
            label="Trip Budget Spent"
            value={totalSpent}
            max={Math.max(1, totalPlanned)}
            rightText={`${formatCurrency(totalSpent, data.currency)} / ${formatCurrency(totalPlanned, data.currency)}`}
            tone={totalSpent > totalPlanned ? "danger" : "success"}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!bgCat.trim()) return;
              setData((d) => ({
                ...d,
                budget: [...d.budget, { id: uid("vb"), category: bgCat.trim(), planned: Math.max(0, Number(bgPlan) || 0), spent: Math.max(0, Number(bgSpent) || 0) }],
              }));
              setBgCat("");
              setBgPlan("");
              setBgSpent("");
            }}
            className="mt-4 grid gap-2 sm:grid-cols-[1.5fr_140px_140px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Category (Food, Souvenirs...)" value={bgCat} onChange={(e) => setBgCat(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Planned" value={bgPlan} onChange={(e) => setBgPlan(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Spent" value={bgSpent} onChange={(e) => setBgSpent(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <div className="mt-4 flex flex-col gap-3">
            {data.budget.map((b) => (
              <div key={b.id} className="flex flex-col gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1">
                  <ProgressMeter
                    label={b.category}
                    value={b.spent}
                    max={Math.max(1, b.planned)}
                    rightText={`${formatCurrency(b.spent, data.currency)} / ${formatCurrency(b.planned, data.currency)}`}
                    tone={b.spent > b.planned ? "danger" : "primary"}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    className="h-8 w-28 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold"
                    value={b.spent}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        budget: d.budget.map((x) => (x.id === b.id ? { ...x, spent: Math.max(0, Number(e.target.value) || 0) } : x)),
                      }))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, budget: d.budget.filter((x) => x.id !== b.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Remove budget line"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "splitter" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">Travelers & Shared Bills</h3>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {data.travelers.map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar-accent px-3 py-1 text-xs font-semibold">
                  {t}
                  {data.travelers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, travelers: d.travelers.filter((x) => x !== t) }))}
                      className="cursor-pointer text-sidebar-fg hover:text-danger"
                      aria-label={`Remove ${t}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newTraveler.trim();
                  if (!clean || data.travelers.includes(clean)) return;
                  setData((d) => ({ ...d, travelers: [...d.travelers, clean] }));
                  setNewTraveler("");
                }}
                className="flex items-center gap-1.5"
              >
                <input className="h-8 w-32 rounded-full border border-sidebar-border bg-sidebar px-3 text-xs" placeholder="+ Traveler" value={newTraveler} onChange={(e) => setNewTraveler(e.target.value)} />
                <Button type="submit" size="sm" variant="soft">Add</Button>
              </form>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!expTitle.trim()) return;
                const payer = data.travelers.includes(expPaidBy) ? expPaidBy : data.travelers[0] ?? "Aman";
                setData((d) => ({
                  ...d,
                  sharedExpenses: [...d.sharedExpenses, { id: uid("se"), title: expTitle.trim(), paidBy: payer, amount: Math.max(0, Number(expAmt) || 0) }],
                }));
                setExpTitle("");
                setExpAmt("");
              }}
              className="mt-4 grid gap-2 sm:grid-cols-[1.4fr_110px_110px_auto]"
            >
              <input className={mgmtInputClass} placeholder="Expense (Dinner, Cab...)" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} />
              <select className={mgmtSelectClass} value={data.travelers.includes(expPaidBy) ? expPaidBy : data.travelers[0]} onChange={(e) => setExpPaidBy(e.target.value)}>
                {data.travelers.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input type="number" className={mgmtInputClass} placeholder="Amount" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} />
              <Button type="submit" size="md">
                <Plus className="size-4" aria-hidden />
                Log
              </Button>
            </form>

            <ul className="mt-4 flex flex-col gap-2">
              {data.sharedExpenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-sidebar-fg-strong">{e.title}</p>
                    <p className="text-xs text-sidebar-fg">Paid by <strong className="text-primary">{e.paidBy}</strong></p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{formatCurrency(e.amount, data.currency)}</span>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, sharedExpenses: d.sharedExpenses.filter((x) => x.id !== e.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete shared expense"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">Who Owes Whom</h3>
            <p className="mt-1 text-xs text-sidebar-fg">
              Total shared pool: <strong>{formatCurrency(split.total, data.currency)}</strong> · Equal share:{" "}
              <strong>{formatCurrency(split.perPerson, data.currency)}</strong> / person
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {split.balances.map((b) => (
                <div key={b.name} className="flex items-center justify-between rounded-xl bg-sidebar-accent/50 px-3 py-2 text-sm">
                  <span className="font-medium">{b.name}</span>
                  <StatusPill tone={b.net >= 0 ? "success" : "danger"}>
                    {b.net >= 0 ? `Gets back ${formatCurrency(b.net, data.currency)}` : `Owes ${formatCurrency(-b.net, data.currency)}`}
                  </StatusPill>
                </div>
              ))}
            </div>

            <h4 className="mt-5 text-xs font-semibold tracking-wider text-sidebar-label uppercase">Recommended Transfers</h4>
            <div className="mt-2 flex flex-col gap-2">
              {split.transfers.length === 0 ? (
                <EmptyBox text="Everyone is settled up!" />
              ) : (
                split.transfers.map((tr, idx) => (
                  <div key={`${tr.from}-${tr.to}-${idx}`} className="flex items-center justify-between rounded-2xl border border-primary/25 bg-primary-soft/50 px-4 py-3 text-sm">
                    <span>
                      <strong>{tr.from}</strong> pays <strong>{tr.to}</strong>
                    </span>
                    <span className="font-bold text-primary tabular-nums">{formatCurrency(tr.amount, data.currency)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
