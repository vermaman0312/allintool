"use client";

import { useMemo, useState } from "react";
import { Check, Download, FileSpreadsheet, Plus, Trash2, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import { downloadTablePdf, downloadXlsx, formatCurrency } from "./shared/export-helpers";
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
import { uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type TxEntry = { id: string; type: "income" | "expense"; title: string; category: string; amount: number; date: string };
type RecurringBill = { id: string; title: string; category: string; dueDay: number; amount: number; paid: boolean };

type BudgetState = {
  monthLabel: string;
  currency: string;
  savingsGoal: number;
  entries: TxEntry[];
  recurring: RecurringBill[];
};

const CATEGORIES = ["Housing & Rent", "Groceries & Food", "Utilities & Bills", "Transport", "Shopping", "Health", "Entertainment", "Salary & Freelance", "Other"];

const DEFAULT_BUDGET: BudgetState = {
  monthLabel: "December 2026",
  currency: "₹",
  savingsGoal: 30000,
  entries: [
    { id: "m1", type: "income", title: "Monthly Salary", category: "Salary & Freelance", amount: 85000, date: "2026-12-01" },
    { id: "m2", type: "income", title: "UI Consulting Side Project", category: "Salary & Freelance", amount: 15000, date: "2026-12-05" },
    { id: "m3", type: "expense", title: "Apartment Rent", category: "Housing & Rent", amount: 24000, date: "2026-12-02" },
    { id: "m4", type: "expense", title: "Supermarket & Fresh Produce", category: "Groceries & Food", amount: 11200, date: "2026-12-06" },
    { id: "m5", type: "expense", title: "Fuel & Metro Pass", category: "Transport", amount: 4600, date: "2026-12-08" },
    { id: "m6", type: "expense", title: "Electricity + Fiber Wi-Fi", category: "Utilities & Bills", amount: 3450, date: "2026-12-10" },
  ],
  recurring: [
    { id: "rb1", title: "House Rent", category: "Housing & Rent", dueDay: 3, amount: 24000, paid: true },
    { id: "rb2", title: "Fiber Broadband", category: "Utilities & Bills", dueDay: 12, amount: 999, paid: true },
    { id: "rb3", title: "Electricity Bill", category: "Utilities & Bills", dueDay: 18, amount: 2450, paid: false },
    { id: "rb4", title: "Term Insurance SIP", category: "Health", dueDay: 22, amount: 3200, paid: false },
  ],
};

type Tab = "transactions" | "categories" | "recurring";

export function MonthlyBudgetTool() {
  const { data, setData, resetData } = useManagementState("monthly-budget", DEFAULT_BUDGET);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("transactions");

  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [txTitle, setTxTitle] = useState("");
  const [txCat, setTxCat] = useState("Groceries & Food");
  const [txAmt, setTxAmt] = useState("");
  const [txDate, setTxDate] = useState("");

  const [rbTitle, setRbTitle] = useState("");
  const [rbCat, setRbCat] = useState("Utilities & Bills");
  const [rbDay, setRbDay] = useState(10);
  const [rbAmt, setRbAmt] = useState("");

  const totalIncome = data.entries.filter((e) => e.type === "income").reduce((s, e) => s + e.amount, 0);
  const totalExpense = data.entries.filter((e) => e.type === "expense").reduce((s, e) => s + e.amount, 0);
  const netSavings = totalIncome - totalExpense;
  const unpaidBills = data.recurring.filter((b) => !b.paid).reduce((s, b) => s + b.amount, 0);

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of data.entries) {
      if (e.type !== "expense") continue;
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [data.entries]);

  const handleExportPdf = () => {
    void downloadTablePdf(`budget-${data.monthLabel.toLowerCase().replace(/\s+/g, "-")}.pdf`, {
      title: `Monthly Budget Report — ${data.monthLabel}`,
      subtitle: "Generated privately on device with Pryzkit",
      summaryLines: [
        `Total Income: ${formatCurrency(totalIncome, data.currency)}   |   Total Expenses: ${formatCurrency(totalExpense, data.currency)}`,
        `Net Savings: ${formatCurrency(netSavings, data.currency)}   |   Goal: ${formatCurrency(data.savingsGoal, data.currency)}`,
      ],
      columns: ["Date", "Type", "Title", "Category", "Amount"],
      rows: data.entries.map((e) => [e.date, e.type.toUpperCase(), e.title, e.category, formatCurrency(e.amount, data.currency)]),
    });
  };

  const handleExportExcel = () => {
    downloadXlsx(`budget-${data.monthLabel.toLowerCase().replace(/\s+/g, "-")}.xlsx`, [
      {
        name: "Transactions",
        rows: [
          ["Date", "Type", "Title", "Category", "Amount"],
          ...data.entries.map((e) => [e.date, e.type, e.title, e.category, e.amount]),
          [],
          ["Total Income", "", "", "", totalIncome],
          ["Total Expenses", "", "", "", totalExpense],
          ["Net Savings", "", "", "", netSavings],
          ["Savings Goal", "", "", "", data.savingsGoal],
        ],
      },
      {
        name: "Category Breakdown",
        rows: [
          ["Category", "Total Expense"],
          ...categoryTotals.map(([cat, amt]) => [cat, amt]),
        ],
      },
      {
        name: "Recurring Bills",
        rows: [
          ["Bill", "Category", "Due Day", "Amount", "Paid"],
          ...data.recurring.map((b) => [b.title, b.category, b.dueDay, b.amount, b.paid ? "Paid" : "Pending"]),
        ],
      },
    ]);
  };

  return (
    <ManagementShell
      icon={Wallet}
      title="Monthly Budget & Expense Manager"
      description="Compare income vs. category expenses, track your monthly savings goal, manage recurring bills and export to PDF or Excel."
      onReset={() => resetData(DEFAULT_BUDGET)}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleExportPdf}>
            <Download className="size-3.5" aria-hidden />
            Export PDF
          </Button>
          <Button size="sm" variant="soft" onClick={handleExportExcel}>
            <FileSpreadsheet className="size-3.5" aria-hidden />
            Export Excel (.xlsx)
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-3">
        <Field label="Budget Month">
          <input className={mgmtInputClass} value={data.monthLabel} onChange={(e) => setData((d) => ({ ...d, monthLabel: e.target.value }))} />
        </Field>
        <Field label={`Monthly Savings Goal (${data.currency})`}>
          <input type="number" className={mgmtInputClass} value={data.savingsGoal} onChange={(e) => setData((d) => ({ ...d, savingsGoal: Math.max(0, Number(e.target.value) || 0) }))} />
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
          { label: "Total Income", value: formatCurrency(totalIncome, data.currency), hint: `${data.entries.filter((e) => e.type === "income").length} inflows`, tone: "success" },
          { label: "Total Expenses", value: formatCurrency(totalExpense, data.currency), hint: `${categoryTotals.length} categories`, tone: totalExpense > totalIncome ? "danger" : "default" },
          { label: "Net Savings", value: formatCurrency(netSavings, data.currency), hint: netSavings >= data.savingsGoal ? "Goal met!" : `Goal ${formatCurrency(data.savingsGoal, data.currency)}`, tone: netSavings >= data.savingsGoal ? "success" : "primary" },
          { label: "Upcoming Bills", value: formatCurrency(unpaidBills, data.currency), hint: `${data.recurring.filter((b) => !b.paid).length} unpaid this month`, tone: unpaidBills > 0 ? "warn" : "success" },
        ]}
      />

      <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4">
        <ProgressMeter
          label="Monthly Savings Goal Progress"
          value={Math.max(0, netSavings)}
          max={Math.max(1, data.savingsGoal)}
          rightText={`${formatCurrency(Math.max(0, netSavings), data.currency)} / ${formatCurrency(data.savingsGoal, data.currency)}`}
          tone={netSavings >= data.savingsGoal ? "success" : netSavings < 0 ? "danger" : "primary"}
        />
      </div>

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "transactions", label: "Income & Expenses", count: data.entries.length },
          { value: "categories", label: "Category Breakdown", count: categoryTotals.length },
          { value: "recurring", label: "Recurring Bills", count: data.recurring.length },
        ]}
      />

      {tab === "transactions" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!txTitle.trim()) return;
              const entryDate = txDate || todayIso || "2026-12-15";
              setData((d) => ({
                ...d,
                entries: [{ id: uid("tx"), type: txType, title: txTitle.trim(), category: txCat, amount: Math.max(0, Number(txAmt) || 0), date: entryDate }, ...d.entries],
              }));
              setTxTitle("");
              setTxAmt("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[120px_1.4fr_1fr_120px_145px_auto]"
          >
            <select className={mgmtSelectClass} value={txType} onChange={(e) => setTxType(e.target.value as "income" | "expense")}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <input className={mgmtInputClass} placeholder="Description" value={txTitle} onChange={(e) => setTxTitle(e.target.value)} />
            <select className={mgmtSelectClass} value={txCat} onChange={(e) => setTxCat(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="number" className={mgmtInputClass} placeholder="Amount" value={txAmt} onChange={(e) => setTxAmt(e.target.value)} />
            <input type="date" className={mgmtInputClass} value={txDate || todayIso} onChange={(e) => setTxDate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Log
            </Button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Entry</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3 text-xs text-sidebar-fg tabular-nums">{entry.date}</td>
                    <td className="py-2.5 pr-3 font-medium text-sidebar-fg-strong">{entry.title}</td>
                    <td className="py-2.5 pr-3 text-xs text-sidebar-fg">{entry.category}</td>
                    <td className="py-2.5 pr-3">
                      <StatusPill tone={entry.type === "income" ? "success" : "neutral"}>
                        {entry.type === "income" ? "+" : "-"}{formatCurrency(entry.amount, data.currency)}
                      </StatusPill>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setData((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== entry.id) }))}
                        className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                        aria-label="Delete entry"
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

      {tab === "categories" && (
        <div className="flex flex-col gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          {categoryTotals.map(([cat, amt]) => (
            <ProgressMeter
              key={cat}
              label={cat}
              value={amt}
              max={Math.max(1, totalExpense)}
              rightText={`${formatCurrency(amt, data.currency)} (${totalExpense ? Math.round((amt / totalExpense) * 100) : 0}%)`}
              tone="primary"
            />
          ))}
        </div>
      )}

      {tab === "recurring" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rbTitle.trim()) return;
              setData((d) => ({
                ...d,
                recurring: [...d.recurring, { id: uid("rb"), title: rbTitle.trim(), category: rbCat, dueDay: Math.min(31, Math.max(1, rbDay)), amount: Math.max(0, Number(rbAmt) || 0), paid: false }],
              }));
              setRbTitle("");
              setRbAmt("");
            }}
            className="grid gap-2 sm:grid-cols-[1.5fr_1fr_95px_120px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Recurring bill name" value={rbTitle} onChange={(e) => setRbTitle(e.target.value)} />
            <select className={mgmtSelectClass} value={rbCat} onChange={(e) => setRbCat(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="number" min={1} max={31} className={mgmtInputClass} value={rbDay} onChange={(e) => setRbDay(Number(e.target.value) || 1)} title="Day of month" />
            <input type="number" className={mgmtInputClass} placeholder="Amount" value={rbAmt} onChange={(e) => setRbAmt(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Bill
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.recurring.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setData((d) => ({
                        ...d,
                        recurring: d.recurring.map((x) => (x.id === b.id ? { ...x, paid: !x.paid } : x)),
                      }))
                    }
                    className={cn(
                      "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                      b.paid ? "border-success bg-success text-white" : "border-sidebar-line bg-sidebar",
                    )}
                  >
                    {b.paid && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                  </button>
                  <div>
                    <p className={cn("font-semibold", b.paid && "line-through opacity-60")}>{b.title}</p>
                    <p className="text-xs text-sidebar-fg">{b.category} · Due day {b.dueDay} every month</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill tone={b.paid ? "success" : "warn"}>{formatCurrency(b.amount, data.currency)}</StatusPill>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const entryDate = todayIso || "2026-12-15";
                      setData((d) => ({
                        ...d,
                        recurring: d.recurring.map((x) => (x.id === b.id ? { ...x, paid: true } : x)),
                        entries: [{ id: uid("tx"), type: "expense", title: b.title, category: b.category, amount: b.amount, date: entryDate }, ...d.entries],
                      }));
                    }}
                  >
                    Log Expense
                  </Button>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, recurring: d.recurring.filter((x) => x.id !== b.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete recurring bill"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ManagementShell>
  );
}
