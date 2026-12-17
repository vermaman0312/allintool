"use client";

import { useState } from "react";
import { BellRing, CreditCard, Plus, Trash2 } from "lucide-react";
import { Button, Notice } from "../shared/ui";
import { formatCurrency } from "./shared/export-helpers";
import {
  Field,
  ManagementShell,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { diffDaysIso, uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type SubCategory = "OTT" | "Wi-Fi" | "Gym" | "App / Cloud" | "Utility";
type BillingCycle = "Monthly" | "Yearly";

type Subscription = {
  id: string;
  name: string;
  category: SubCategory;
  cycle: BillingCycle;
  cost: number;
  nextRenewal: string;
  cancelReminder: boolean;
};

type SubState = {
  currency: string;
  items: Subscription[];
};

const DEFAULT_SUBS: SubState = {
  currency: "₹",
  items: [
    { id: "s1", name: "Netflix 4K", category: "OTT", cycle: "Monthly", cost: 649, nextRenewal: "2026-12-21", cancelReminder: true },
    { id: "s2", name: "Airtel Fiber 200Mbps", category: "Wi-Fi", cycle: "Monthly", cost: 999, nextRenewal: "2026-12-26", cancelReminder: false },
    { id: "s3", name: "Cult.fit Annual", category: "Gym", cycle: "Yearly", cost: 14990, nextRenewal: "2027-02-15", cancelReminder: false },
    { id: "s4", name: "Google One 2TB", category: "App / Cloud", cycle: "Yearly", cost: 7800, nextRenewal: "2027-01-05", cancelReminder: false },
    { id: "s5", name: "Spotify Duo", category: "OTT", cycle: "Monthly", cost: 149, nextRenewal: "2026-12-19", cancelReminder: true },
  ],
};

export function SubscriptionBillTool() {
  const { data, setData, resetData } = useManagementState("subscription-bill", DEFAULT_SUBS);
  const todayIso = useTodayIso();
  const [filterCat, setFilterCat] = useState<string>("All");

  const [name, setName] = useState("");
  const [cat, setCat] = useState<SubCategory>("OTT");
  const [cycle, setCycle] = useState<BillingCycle>("Monthly");
  const [cost, setCost] = useState("");
  const [renewal, setRenewal] = useState("2026-12-30");
  const [cancelFlag, setCancelFlag] = useState(false);

  const monthlyEquivalent = data.items.reduce((s, i) => s + (i.cycle === "Monthly" ? i.cost : i.cost / 12), 0);
  const yearlyEquivalent = monthlyEquivalent * 12;

  const cancelAlerts = data.items.filter((i) => i.cancelReminder);
  const urgentRenewals = data.items.filter((i) => {
    const days = diffDaysIso(todayIso, i.nextRenewal);
    return days !== null && days >= 0 && days <= 7;
  });

  const visibleItems = filterCat === "All" ? data.items : data.items.filter((i) => i.category === filterCat);

  return (
    <ManagementShell
      icon={CreditCard}
      title="Subscription & Bill Manager"
      description="Track OTT, Wi-Fi, gym and app subscriptions with live renewal countdowns, monthly/yearly totals and cancel-before-renewal alerts."
      onReset={() => resetData(DEFAULT_SUBS)}
    >
      <StatGrid
        items={[
          { label: "Monthly Total Spend", value: formatCurrency(Math.round(monthlyEquivalent), data.currency), hint: "Normalized monthly rate", tone: "primary" },
          { label: "Yearly Total Spend", value: formatCurrency(Math.round(yearlyEquivalent), data.currency), hint: `${data.items.length} active plans`, tone: "default" },
          { label: "Renewing ≤ 7 Days", value: `${urgentRenewals.length}`, hint: urgentRenewals.map((u) => u.name).slice(0, 2).join(", ") || "None imminent", tone: urgentRenewals.length > 0 ? "warn" : "success" },
          { label: "Cancel Reminders", value: `${cancelAlerts.length}`, hint: "Flagged to cancel", tone: cancelAlerts.length > 0 ? "danger" : "default" },
        ]}
      />

      {cancelAlerts.length > 0 && (
        <Notice tone="warn">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>Cancel-before-renewal reminders:</strong>{" "}
              {cancelAlerts
                .map((c) => {
                  const d = diffDaysIso(todayIso, c.nextRenewal);
                  return `${c.name} (${d === null ? c.nextRenewal : d <= 0 ? "due today/past" : `${d}d left`})`;
                })
                .join(" · ")}
            </span>
          </div>
        </Notice>
      )}

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-sidebar-fg-strong">Add Subscription / Bill</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setData((d) => ({
              ...d,
              items: [
                ...d.items,
                {
                  id: uid("sub"),
                  name: name.trim(),
                  category: cat,
                  cycle,
                  cost: Math.max(0, Number(cost) || 0),
                  nextRenewal: renewal || todayIso || "2027-01-01",
                  cancelReminder: cancelFlag,
                },
              ],
            }));
            setName("");
            setCost("");
            setCancelFlag(false);
          }}
          className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_130px_115px_110px_145px_auto]"
        >
          <input className={mgmtInputClass} placeholder="Plan name (Netflix, Wi-Fi...)" value={name} onChange={(e) => setName(e.target.value)} />
          <select className={mgmtSelectClass} value={cat} onChange={(e) => setCat(e.target.value as SubCategory)}>
            <option value="OTT">OTT</option>
            <option value="Wi-Fi">Wi-Fi</option>
            <option value="Gym">Gym</option>
            <option value="App / Cloud">App / Cloud</option>
            <option value="Utility">Utility</option>
          </select>
          <select className={mgmtSelectClass} value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)}>
            <option value="Monthly">Monthly</option>
            <option value="Yearly">Yearly</option>
          </select>
          <input type="number" className={mgmtInputClass} placeholder="Cost" value={cost} onChange={(e) => setCost(e.target.value)} />
          <input type="date" className={mgmtInputClass} value={renewal} onChange={(e) => setRenewal(e.target.value)} />
          <Button type="submit" size="md">
            <Plus className="size-4" aria-hidden />
            Add
          </Button>
        </form>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-sidebar-fg">
          <input type="checkbox" checked={cancelFlag} onChange={(e) => setCancelFlag(e.target.checked)} />
          Remind me to cancel before renewal date
        </label>
      </div>

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {["All", "OTT", "Wi-Fi", "Gym", "App / Cloud", "Utility"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setFilterCat(c)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  filterCat === c ? "border-primary bg-primary-soft text-primary" : "border-sidebar-border text-sidebar-fg hover:border-primary/40"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <Field label="Currency" className="w-28">
            <select className={mgmtSelectClass} value={data.currency} onChange={(e) => setData((d) => ({ ...d, currency: e.target.value }))}>
              <option value="₹">INR (₹)</option>
              <option value="$">USD ($)</option>
              <option value="€">EUR (€)</option>
            </select>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {visibleItems.map((item) => {
            const daysLeft = diffDaysIso(todayIso, item.nextRenewal);
            const countdownLabel =
              daysLeft === null
                ? item.nextRenewal
                : daysLeft < 0
                  ? `${Math.abs(daysLeft)}d overdue`
                  : daysLeft === 0
                    ? "Renews today!"
                    : `${daysLeft}d remaining`;
            const badgeTone =
              daysLeft !== null && daysLeft <= 3 ? "danger" : daysLeft !== null && daysLeft <= 10 ? "warn" : "success";

            return (
              <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sidebar-fg-strong">{item.name}</p>
                    <p className="text-xs text-sidebar-fg">
                      {item.category} · {item.cycle} · Renewal: {item.nextRenewal}
                    </p>
                  </div>
                  <StatusPill tone={badgeTone}>{countdownLabel}</StatusPill>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-bold text-sidebar-fg-strong tabular-nums">
                    {formatCurrency(item.cost, data.currency)}
                    <span className="text-xs font-normal text-sidebar-fg">/{item.cycle === "Monthly" ? "mo" : "yr"}</span>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          items: d.items.map((x) => (x.id === item.id ? { ...x, cancelReminder: !x.cancelReminder } : x)),
                        }))
                      }
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        item.cancelReminder ? "border-danger bg-danger-soft text-danger" : "border-sidebar-border text-sidebar-fg hover:border-primary/40"
                      }`}
                    >
                      {item.cancelReminder ? "Cancel Reminder ON" : "Remind to Cancel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== item.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete subscription"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ManagementShell>
  );
}
