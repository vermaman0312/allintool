"use client";

import { useMemo, useState } from "react";
import { Check, Plus, RefreshCw, Trash2, Utensils } from "lucide-react";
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

type Weekday = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
const DAYS: Weekday[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type MealType = "breakfast" | "lunch" | "dinner";

type DayPlan = {
  breakfast: { meal: string; ingredients: string };
  lunch: { meal: string; ingredients: string };
  dinner: { meal: string; ingredients: string };
};

type ExtraGrocery = { id: string; name: string; bought: boolean; cost: number };

type MealState = {
  weeklyBudget: number;
  currency: string;
  meals: Record<Weekday, DayPlan>;
  boughtIngredients: string[];
  ingredientCosts: Record<string, number>;
  extras: ExtraGrocery[];
};

const EMPTY_DAY: DayPlan = {
  breakfast: { meal: "", ingredients: "" },
  lunch: { meal: "", ingredients: "" },
  dinner: { meal: "", ingredients: "" },
};

const DEFAULT_MEALS: MealState = {
  weeklyBudget: 3500,
  currency: "₹",
  meals: {
    Mon: {
      breakfast: { meal: "Oats & Banana Bowl", ingredients: "Rolled oats, Milk, Bananas" },
      lunch: { meal: "Dal Tadka & Jeera Rice", ingredients: "Toor dal, Basmati rice, Tomatoes, Onion" },
      dinner: { meal: "Paneer Bhurji & Roti", ingredients: "Paneer, Whole wheat flour, Capsicum, Onion" },
    },
    Tue: {
      breakfast: { meal: "Poha & Peanuts", ingredients: "Flattened rice (Poha), Peanuts, Onion, Lemon" },
      lunch: { meal: "Rajma Chawal", ingredients: "Kidney beans, Basmati rice, Tomatoes" },
      dinner: { meal: "Veg Khichdi & Curd", ingredients: "Moong dal, Basmati rice, Curd" },
    },
    Wed: {
      breakfast: { meal: "Moong Dal Chilla", ingredients: "Moong dal, Ginger, Green chillies" },
      lunch: { meal: "Palak Paneer & Roti", ingredients: "Spinach, Paneer, Whole wheat flour" },
      dinner: { meal: "Grilled Veg Sandwich", ingredients: "Whole wheat bread, Cucumber, Tomatoes, Cheese" },
    },
    Thu: { ...EMPTY_DAY, breakfast: { meal: "Idli & Sambar", ingredients: "Idli batter, Vegetables, Curry leaves" } },
    Fri: { ...EMPTY_DAY, lunch: { meal: "Chole & Rice", ingredients: "Chickpeas, Basmati rice, Onion, Tomatoes" } },
    Sat: { ...EMPTY_DAY, dinner: { meal: "Homemade Margherita Pizza", ingredients: "Pizza base, Mozzarella cheese, Tomatoes" } },
    Sun: { ...EMPTY_DAY, breakfast: { meal: "Aloo Paratha & Curd", ingredients: "Potatoes, Whole wheat flour, Curd, Butter" } },
  },
  boughtIngredients: ["Basmati rice", "Milk"],
  ingredientCosts: { Paneer: 220, Spinach: 60, "Basmati rice": 320, Milk: 180 },
  extras: [
    { id: "ex1", name: "Cold-pressed olive oil (500ml)", bought: false, cost: 520 },
    { id: "ex2", name: "Green tea & coffee beans", bought: true, cost: 450 },
  ],
};

type Tab = "schedule" | "grocery";

export function MealGroceryTool() {
  const { data, setData, resetData } = useManagementState("meal-grocery", DEFAULT_MEALS);
  const [tab, setTab] = useState<Tab>("schedule");
  const [activeDay, setActiveDay] = useState<Weekday>("Mon");

  const [extraName, setExtraName] = useState("");
  const [extraCost, setExtraCost] = useState("");

  // Auto-built ingredient list across all 7 days with meal count
  const autoList = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const day of DAYS) {
      const plan = data.meals[day];
      (["breakfast", "lunch", "dinner"] as MealType[]).forEach((slot) => {
        const raw = plan?.[slot]?.ingredients ?? "";
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((ing) => {
            const key = ing.toLowerCase();
            const existing = map.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              map.set(key, { label: ing, count: 1 });
            }
          });
      });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [data.meals]);

  const autoCost = autoList.reduce((s, item) => s + (data.ingredientCosts[item.label] ?? 0), 0);
  const extraSpend = data.extras.reduce((s, e) => s + e.cost, 0);
  const totalSpend = autoCost + extraSpend;

  const boughtAuto = autoList.filter((i) => data.boughtIngredients.includes(i.label)).length;
  const boughtExtra = data.extras.filter((e) => e.bought).length;

  const updateMealField = (day: Weekday, slot: MealType, field: "meal" | "ingredients", value: string) => {
    setData((d) => ({
      ...d,
      meals: {
        ...d.meals,
        [day]: {
          ...d.meals[day],
          [slot]: { ...d.meals[day][slot], [field]: value },
        },
      },
    }));
  };

  return (
    <ManagementShell
      icon={Utensils}
      title="Meal & Grocery Planner"
      description="Plan Breakfast, Lunch & Dinner for all 7 days, auto-generate your grocery shopping list and stay inside your weekly budget."
      onReset={() => resetData(DEFAULT_MEALS)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2">
        <Field label={`Weekly Grocery Budget (${data.currency})`}>
          <input type="number" className={mgmtInputClass} value={data.weeklyBudget} onChange={(e) => setData((d) => ({ ...d, weeklyBudget: Math.max(0, Number(e.target.value) || 0) }))} />
        </Field>
        <Field label="Currency">
          <input className={mgmtInputClass} value={data.currency} onChange={(e) => setData((d) => ({ ...d, currency: e.target.value || "₹" }))} />
        </Field>
      </div>

      <StatGrid
        items={[
          { label: "Meals Planned", value: `${DAYS.reduce((c, d) => c + (["breakfast", "lunch", "dinner"] as MealType[]).filter((s) => data.meals[d][s].meal.trim()).length, 0)}/21`, hint: "7-day menu", tone: "primary" },
          { label: "Auto Ingredients", value: `${autoList.length}`, hint: `${boughtAuto} in cart`, tone: "default" },
          { label: "Total Items Bought", value: `${boughtAuto + boughtExtra}/${autoList.length + data.extras.length}`, hint: "Cart progress", tone: "success" },
          { label: "Grocery Spend", value: formatCurrency(totalSpend, data.currency), hint: `of ${formatCurrency(data.weeklyBudget, data.currency)} budget`, tone: totalSpend > data.weeklyBudget ? "danger" : "warn" },
        ]}
      />

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4">
        <ProgressMeter
          label="Weekly Grocery Budget"
          value={totalSpend}
          max={Math.max(1, data.weeklyBudget)}
          rightText={`${formatCurrency(totalSpend, data.currency)} / ${formatCurrency(data.weeklyBudget, data.currency)}`}
          tone={totalSpend > data.weeklyBudget ? "danger" : "success"}
        />
      </div>

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "schedule", label: "7-Day Meal Schedule", count: 7 },
          { value: "grocery", label: "Auto-Built Grocery List", count: autoList.length + data.extras.length },
        ]}
      />

      {tab === "schedule" && (
        <div className="flex flex-col gap-4 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setActiveDay(day)}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold sm:text-sm ${
                  activeDay === day ? "border-primary bg-primary text-primary-fg" : "border-sidebar-border bg-sidebar-accent text-sidebar-fg hover:border-primary/40"
                }`}
              >
                {day}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                { slot: "breakfast" as const, title: "Breakfast" },
                { slot: "lunch" as const, title: "Lunch" },
                { slot: "dinner" as const, title: "Dinner" },
              ]
            ).map(({ slot, title }) => (
              <div key={slot} className="flex flex-col gap-2.5 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <StatusPill tone="primary">{activeDay} · {title}</StatusPill>
                <Field label="Dish / Meal">
                  <input
                    className={mgmtInputClass}
                    placeholder={`Enter ${title.toLowerCase()}...`}
                    value={data.meals[activeDay][slot].meal}
                    onChange={(e) => updateMealField(activeDay, slot, "meal", e.target.value)}
                  />
                </Field>
                <Field label="Ingredients (comma separated → auto-adds to Grocery)">
                  <input
                    className={mgmtInputClass}
                    placeholder="e.g., Paneer, Spinach, Tomatoes"
                    value={data.meals[activeDay][slot].ingredients}
                    onChange={(e) => updateMealField(activeDay, slot, "ingredients", e.target.value)}
                  />
                </Field>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "grocery" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-sidebar-fg-strong">Auto-Built from Meal Plan</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setData((d) => ({ ...d, boughtIngredients: [] }))}
              >
                <RefreshCw className="size-3.5" aria-hidden />
                Uncheck All
              </Button>
            </div>
            <ul className="flex flex-col gap-2">
              {autoList.map((item) => {
                const bought = data.boughtIngredients.includes(item.label);
                return (
                  <li key={item.label} className="flex items-center gap-2.5 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-3 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          boughtIngredients: bought
                            ? d.boughtIngredients.filter((x) => x !== item.label)
                            : [...d.boughtIngredients, item.label],
                        }))
                      }
                      className={cn(
                        "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border",
                        bought ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                      )}
                    >
                      {bought && <Check className="size-3" strokeWidth={3} aria-hidden />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm font-medium", bought && "line-through opacity-60")}>{item.label}</p>
                      <p className="text-[11px] text-sidebar-fg">Used in {item.count} meal{item.count > 1 ? "s" : ""}</p>
                    </div>
                    <input
                      type="number"
                      className="h-8 w-24 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold tabular-nums"
                      placeholder="Cost"
                      value={data.ingredientCosts[item.label] ?? ""}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setData((d) => ({ ...d, ingredientCosts: { ...d.ingredientCosts, [item.label]: val } }));
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-sidebar-fg-strong">Extra Household Items</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!extraName.trim()) return;
                setData((d) => ({
                  ...d,
                  extras: [...d.extras, { id: uid("ex"), name: extraName.trim(), bought: false, cost: Math.max(0, Number(extraCost) || 0) }],
                }));
                setExtraName("");
                setExtraCost("");
              }}
              className="mt-3 grid gap-2 sm:grid-cols-[1.5fr_100px_auto]"
            >
              <input className={mgmtInputClass} placeholder="Oil, coffee, spices..." value={extraName} onChange={(e) => setExtraName(e.target.value)} />
              <input type="number" className={mgmtInputClass} placeholder="Cost" value={extraCost} onChange={(e) => setExtraCost(e.target.value)} />
              <Button type="submit" size="md">
                <Plus className="size-4" aria-hidden />
                Add
              </Button>
            </form>

            <ul className="mt-4 flex flex-col gap-2">
              {data.extras.map((item) => (
                <li key={item.id} className="flex items-center gap-2.5 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-3 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setData((d) => ({
                        ...d,
                        extras: d.extras.map((x) => (x.id === item.id ? { ...x, bought: !x.bought } : x)),
                      }))
                    }
                    className={cn(
                      "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border",
                      item.bought ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                    )}
                  >
                    {item.bought && <Check className="size-3" strokeWidth={3} aria-hidden />}
                  </button>
                  <span className={cn("flex-1 text-sm font-medium", item.bought && "line-through opacity-60")}>{item.name}</span>
                  <StatusPill tone="neutral">{formatCurrency(item.cost, data.currency)}</StatusPill>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, extras: d.extras.filter((x) => x.id !== item.id) }))}
                    className="cursor-pointer rounded p-1 text-sidebar-fg hover:text-danger"
                    aria-label="Remove item"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ManagementShell>
  );
}
