"use client";

import { useState } from "react";
import { Check, Gift, Plus, Trash2 } from "lucide-react";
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
} from "./shared/mgmt-ui";
import { uid, useManagementState } from "./shared/use-local-state";

type PersonGift = { id: string; person: string; relation: string; giftIdea: string; budgetLimit: number; actualCost: number; status: "Planned" | "Bought" | "Wrapped" | "Given" };
type ShopItem = { id: string; item: string; category: string; bought: boolean };
type RitualItem = { id: string; date: string; time: string; ritual: string; supplies: string; done: boolean };
type MealPrepItem = { id: string; dish: string; servings: number; dietaryNote: string; ready: boolean };

type FestivalState = {
  festivalName: string;
  currency: string;
  gifts: PersonGift[];
  shopping: ShopItem[];
  rituals: RitualItem[];
  meals: MealPrepItem[];
};

const DEFAULT_FESTIVAL: FestivalState = {
  festivalName: "Diwali Family Celebration",
  currency: "₹",
  gifts: [
    { id: "gf1", person: "Mom & Dad", relation: "Parents", giftIdea: "Silver diya set & silk stole", budgetLimit: 5000, actualCost: 4600, status: "Wrapped" },
    { id: "gf2", person: "Neha (Sister)", relation: "Sibling", giftIdea: "Wireless earbuds", budgetLimit: 3000, actualCost: 2999, status: "Bought" },
    { id: "gf3", person: "Verma Neighbours", relation: "Friends", giftIdea: "Assorted dry-fruit hamper", budgetLimit: 1200, actualCost: 1150, status: "Planned" },
  ],
  shopping: [
    { id: "sh1", item: "Clay diyas (50 pcs) & cotton wicks", category: "Decor & Puja", bought: true },
    { id: "sh2", item: "Marigold & mango leaf toran", category: "Decor & Puja", bought: false },
    { id: "sh3", item: "Kaju katli & saffron pista boxes", category: "Sweets", bought: false },
  ],
  rituals: [
    { id: "rt1", date: "2026-11-08", time: "08:30", ritual: "Morning House Cleaning & Rangoli", supplies: "Rangoli colors, flowers", done: true },
    { id: "rt2", date: "2026-11-08", time: "18:45", ritual: "Lakshmi-Ganesh Puja & Aarti", supplies: "Incense, camphor, prasad, silver coins", done: false },
  ],
  meals: [
    { id: "ml1", dish: "Chole Bhature & Raita", servings: 14, dietaryNote: "Vegetarian", ready: false },
    { id: "ml2", dish: "Paneer Tikka Starters", servings: 14, dietaryNote: "High protein, mild spice for kids", ready: false },
    { id: "ml3", dish: "Masala Chai & Kheer", servings: 16, dietaryNote: "Low-sugar bowl for elders", ready: false },
  ],
};

type Tab = "gifts" | "shopping" | "rituals" | "meals";

export function FestivalGiftingTool() {
  const { data, setData, resetData } = useManagementState("festival-gifting", DEFAULT_FESTIVAL);
  const [tab, setTab] = useState<Tab>("gifts");

  const [pName, setPName] = useState("");
  const [pRel, setPRel] = useState("");
  const [pGift, setPGift] = useState("");
  const [pLimit, setPLimit] = useState("");
  const [pActual, setPActual] = useState("");

  const [sItem, setSItem] = useState("");
  const [sCat, setSCat] = useState("Decor & Puja");

  const [rDate, setRDate] = useState("2026-11-08");
  const [rTime, setRTime] = useState("18:30");
  const [rName, setRName] = useState("");
  const [rSup, setRSup] = useState("");

  const [mDish, setMDish] = useState("");
  const [mServ, setMServ] = useState(10);
  const [mNote, setMNote] = useState("");

  const totalGiftBudget = data.gifts.reduce((s, g) => s + g.budgetLimit, 0);
  const totalGiftSpent = data.gifts.reduce((s, g) => s + g.actualCost, 0);
  const shopDone = data.shopping.filter((s) => s.bought).length;
  const ritualsDone = data.rituals.filter((r) => r.done).length;
  const mealsDone = data.meals.filter((m) => m.ready).length;

  return (
    <ManagementShell
      icon={Gift}
      title="Festival & Gifting Manager"
      description="Manage per-person gifts with budget limits, shopping checklists, ritual schedules and guest meal prep."
      onReset={() => resetData(DEFAULT_FESTIVAL)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2">
        <Field label="Festival / Occasion">
          <input className={mgmtInputClass} value={data.festivalName} onChange={(e) => setData((d) => ({ ...d, festivalName: e.target.value }))} />
        </Field>
        <Field label="Currency">
          <input className={mgmtInputClass} value={data.currency} onChange={(e) => setData((d) => ({ ...d, currency: e.target.value || "₹" }))} />
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Gift Spend vs Limit", value: formatCurrency(totalGiftSpent, data.currency), hint: `Limit ${formatCurrency(totalGiftBudget, data.currency)}`, tone: totalGiftSpent > totalGiftBudget ? "danger" : "success" },
          { label: "Shopping Bought", value: `${shopDone}/${data.shopping.length}`, hint: "Festival supplies", tone: "primary" },
          { label: "Rituals Ready", value: `${ritualsDone}/${data.rituals.length}`, hint: "Scheduled events", tone: "default" },
          { label: "Guest Dishes Prepped", value: `${mealsDone}/${data.meals.length}`, hint: "Meal prep list", tone: "warn" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "gifts", label: "Gift List & Budgets", count: data.gifts.length },
          { value: "shopping", label: "Shopping Checklist", count: `${shopDone}/${data.shopping.length}` },
          { value: "rituals", label: "Ritual Schedule", count: data.rituals.length },
          { value: "meals", label: "Guest Meal Prep", count: data.meals.length },
        ]}
      />

      {tab === "gifts" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <ProgressMeter
            label="Total Gifting Budget"
            value={totalGiftSpent}
            max={Math.max(1, totalGiftBudget)}
            rightText={`${formatCurrency(totalGiftSpent, data.currency)} / ${formatCurrency(totalGiftBudget, data.currency)}`}
            tone={totalGiftSpent > totalGiftBudget ? "danger" : "success"}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pName.trim() || !pGift.trim()) return;
              setData((d) => ({
                ...d,
                gifts: [...d.gifts, { id: uid("gf"), person: pName.trim(), relation: pRel.trim() || "Family", giftIdea: pGift.trim(), budgetLimit: Math.max(0, Number(pLimit) || 0), actualCost: Math.max(0, Number(pActual) || 0), status: "Planned" }],
              }));
              setPName("");
              setPRel("");
              setPGift("");
              setPLimit("");
              setPActual("");
            }}
            className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1.4fr_110px_110px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Person name" value={pName} onChange={(e) => setPName(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Relation / Group" value={pRel} onChange={(e) => setPRel(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Gift idea" value={pGift} onChange={(e) => setPGift(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Budget limit" value={pLimit} onChange={(e) => setPLimit(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Actual cost" value={pActual} onChange={(e) => setPActual(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Gift
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.gifts.map((g) => {
              const over = g.actualCost > g.budgetLimit && g.budgetLimit > 0;
              return (
                <div key={g.id} className="flex flex-col gap-2.5 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sidebar-fg-strong">{g.person}</p>
                      <p className="text-xs text-sidebar-fg">{g.relation} · {g.giftIdea}</p>
                    </div>
                    <StatusPill tone={over ? "danger" : "success"}>
                      {formatCurrency(g.actualCost, data.currency)} / {formatCurrency(g.budgetLimit, data.currency)}
                    </StatusPill>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      className="h-8 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold"
                      value={g.status}
                      onChange={(e) =>
                        setData((d) => ({
                          ...d,
                          gifts: d.gifts.map((x) => (x.id === g.id ? { ...x, status: e.target.value as PersonGift["status"] } : x)),
                        }))
                      }
                    >
                      <option value="Planned">Planned</option>
                      <option value="Bought">Bought</option>
                      <option value="Wrapped">Wrapped</option>
                      <option value="Given">Given</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, gifts: d.gifts.filter((x) => x.id !== g.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete gift entry"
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

      {tab === "shopping" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!sItem.trim()) return;
              setData((d) => ({ ...d, shopping: [...d.shopping, { id: uid("sh"), item: sItem.trim(), category: sCat.trim() || "General", bought: false }] }));
              setSItem("");
            }}
            className="grid gap-2 sm:grid-cols-[1.5fr_180px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Shopping item (diyas, sweets, flowers...)" value={sItem} onChange={(e) => setSItem(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Category" value={sCat} onChange={(e) => setSCat(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.shopping.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      shopping: d.shopping.map((x) => (x.id === s.id ? { ...x, bought: !x.bought } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    s.bought ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {s.bought && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium", s.bought && "line-through opacity-60")}>{s.item}</p>
                  <p className="text-xs text-sidebar-fg">{s.category}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, shopping: d.shopping.filter((x) => x.id !== s.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove item"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "rituals" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rName.trim()) return;
              setData((d) => ({
                ...d,
                rituals: [...d.rituals, { id: uid("rt"), date: rDate, time: rTime, ritual: rName.trim(), supplies: rSup.trim(), done: false }]
                  .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
              }));
              setRName("");
              setRSup("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[140px_110px_1.4fr_1.2fr_auto]"
          >
            <input type="date" className={mgmtInputClass} value={rDate} onChange={(e) => setRDate(e.target.value)} />
            <input type="time" className={mgmtInputClass} value={rTime} onChange={(e) => setRTime(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Ritual / Ceremony" value={rName} onChange={(e) => setRName(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Samagri / Supplies needed" value={rSup} onChange={(e) => setRSup(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.rituals.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      rituals: d.rituals.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    r.done ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {r.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-semibold text-sidebar-fg-strong", r.done && "line-through opacity-60")}>{r.ritual}</p>
                  <p className="text-xs text-sidebar-fg">{r.date} · {r.time} {r.supplies ? `· Items: ${r.supplies}` : ""}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, rituals: d.rituals.filter((x) => x.id !== r.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove ritual"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "meals" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mDish.trim()) return;
              setData((d) => ({
                ...d,
                meals: [...d.meals, { id: uid("ml"), dish: mDish.trim(), servings: Math.max(1, mServ), dietaryNote: mNote.trim(), ready: false }],
              }));
              setMDish("");
              setMNote("");
            }}
            className="grid gap-2 sm:grid-cols-[1.5fr_100px_1.2fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Dish name" value={mDish} onChange={(e) => setMDish(e.target.value)} />
            <input type="number" min={1} className={mgmtInputClass} value={mServ} onChange={(e) => setMServ(Number(e.target.value) || 1)} title="Servings" />
            <input className={mgmtInputClass} placeholder="Dietary note (Jain, sugar-free...)" value={mNote} onChange={(e) => setMNote(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Dish
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.meals.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      meals: d.meals.map((x) => (x.id === m.id ? { ...x, ready: !x.ready } : x)),
                    }))
                  }
                  className={cn(
                    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    m.ready ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                  )}
                >
                  {m.ready && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium", m.ready && "line-through opacity-60")}>{m.dish}</p>
                  <p className="text-xs text-sidebar-fg">Servings: {m.servings} {m.dietaryNote ? `· ${m.dietaryNote}` : ""}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Delete meal"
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
