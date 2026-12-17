"use client";

import { useState } from "react";
import { Briefcase, Check, Download, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
import { downloadInvoicePdf, formatCurrency } from "./shared/export-helpers";
import {
  Field,
  ManagementShell,
  MgmtTabs,
  StatGrid,
  StatusPill,
  mgmtInputClass,
  mgmtSelectClass,
} from "./shared/mgmt-ui";
import { diffDaysIso, uid, useManagementState, useTodayIso } from "./shared/use-local-state";

type Client = { id: string; name: string; company: string; email: string; rateNote: string };
type Milestone = { id: string; clientId: string; title: string; dueDate: string; done: boolean };
type Invoice = { id: string; invoiceNo: string; clientId: string; description: string; amount: number; taxPercent: number; issueDate: string; dueDate: string; status: "Pending" | "Paid" | "Overdue" };

type FreelanceState = {
  studioName: string;
  currency: string;
  clients: Client[];
  milestones: Milestone[];
  invoices: Invoice[];
};

const DEFAULT_FREELANCE: FreelanceState = {
  studioName: "Aman Digital Studio",
  currency: "₹",
  clients: [
    { id: "cl1", name: "Vikram Mehta", company: "NovaRetail Pvt Ltd", email: "vikram@novaretail.example", rateNote: "₹2,000/hr retainer" },
    { id: "cl2", name: "Sara Ali", company: "Bloom Studio", email: "sara@bloomstudio.example", rateNote: "₹45,000 per sprint" },
  ],
  milestones: [
    { id: "fm1", clientId: "cl1", title: "Checkout flow redesign wireframes", dueDate: "2026-12-20", done: true },
    { id: "fm2", clientId: "cl1", title: "Production React UI handoff", dueDate: "2026-12-26", done: false },
    { id: "fm3", clientId: "cl2", title: "Brand landing page & SEO launch", dueDate: "2026-12-23", done: false },
  ],
  invoices: [
    { id: "inv1", invoiceNo: "INV-2026-101", clientId: "cl1", description: "UI/UX Sprint 1 & Component Library", amount: 42000, taxPercent: 18, issueDate: "2026-12-01", dueDate: "2026-12-10", status: "Overdue" },
    { id: "inv2", invoiceNo: "INV-2026-102", clientId: "cl2", description: "Landing Page Design Advance (50%)", amount: 22500, taxPercent: 18, issueDate: "2026-12-08", dueDate: "2026-12-22", status: "Pending" },
    { id: "inv3", invoiceNo: "INV-2026-100", clientId: "cl1", description: "Discovery Workshop & Audit", amount: 18000, taxPercent: 18, issueDate: "2026-11-18", dueDate: "2026-11-28", status: "Paid" },
  ],
};

type Tab = "payments" | "milestones" | "clients";

export function FreelanceClientTool() {
  const { data, setData, resetData } = useManagementState("freelance-client", DEFAULT_FREELANCE);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("payments");

  const [invNo, setInvNo] = useState("INV-2026-103");
  const [invClient, setInvClient] = useState("cl1");
  const [invDesc, setInvDesc] = useState("");
  const [invAmt, setInvAmt] = useState("");
  const [invTax, setInvTax] = useState(18);
  const [invDue, setInvDue] = useState("2026-12-30");

  const [msClient, setMsClient] = useState("cl1");
  const [msTitle, setMsTitle] = useState("");
  const [msDue, setMsDue] = useState("2026-12-29");

  const [clName, setClName] = useState("");
  const [clComp, setClComp] = useState("");
  const [clEmail, setClEmail] = useState("");
  const [clRate, setClRate] = useState("");

  const clientById = (id: string) => data.clients.find((c) => c.id === id);

  const effectiveStatus = (inv: Invoice): Invoice["status"] => {
    if (inv.status === "Paid") return "Paid";
    if (inv.status === "Overdue") return "Overdue";
    const diff = diffDaysIso(todayIso, inv.dueDate);
    if (diff !== null && diff < 0) return "Overdue";
    return "Pending";
  };

  const paidTotal = data.invoices.filter((i) => effectiveStatus(i) === "Paid").reduce((s, i) => s + i.amount * (1 + i.taxPercent / 100), 0);
  const pendingTotal = data.invoices.filter((i) => effectiveStatus(i) === "Pending").reduce((s, i) => s + i.amount * (1 + i.taxPercent / 100), 0);
  const overdueTotal = data.invoices.filter((i) => effectiveStatus(i) === "Overdue").reduce((s, i) => s + i.amount * (1 + i.taxPercent / 100), 0);

  return (
    <ManagementShell
      icon={Briefcase}
      title="Freelance & Client Manager"
      description="Keep your client directory, project milestones, Pending/Paid/Overdue invoice tracker and instant PDF invoice exports organized."
      onReset={() => resetData(DEFAULT_FREELANCE)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2">
        <Field label="Your Studio / Freelancer Name (for Invoices)">
          <input className={mgmtInputClass} value={data.studioName} onChange={(e) => setData((d) => ({ ...d, studioName: e.target.value }))} />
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
          { label: "Active Clients", value: `${data.clients.length}`, hint: `${data.milestones.filter((m) => !m.done).length} open milestones`, tone: "primary" },
          { label: "Paid Revenue", value: formatCurrency(Math.round(paidTotal), data.currency), hint: "Incl. tax", tone: "success" },
          { label: "Pending Payments", value: formatCurrency(Math.round(pendingTotal), data.currency), hint: "Awaiting settlement", tone: "warn" },
          { label: "Overdue Amount", value: formatCurrency(Math.round(overdueTotal), data.currency), hint: "Follow up urgently", tone: overdueTotal > 0 ? "danger" : "success" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "payments", label: "Payments & Invoices", count: data.invoices.length },
          { value: "milestones", label: "Project Milestones", count: data.milestones.length },
          { value: "clients", label: "Client Directory", count: data.clients.length },
        ]}
      />

      {tab === "payments" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!invDesc.trim()) return;
              const selectedClient = clientById(invClient) ?? data.clients[0];
              if (!selectedClient) return;
              const nextNum = data.invoices.length + 101;
              setData((d) => ({
                ...d,
                invoices: [
                  {
                    id: uid("inv"),
                    invoiceNo: invNo.trim() || `INV-2026-${nextNum}`,
                    clientId: selectedClient.id,
                    description: invDesc.trim(),
                    amount: Math.max(0, Number(invAmt) || 0),
                    taxPercent: Math.max(0, invTax),
                    issueDate: todayIso || "2026-12-17",
                    dueDate: invDue || todayIso || "2026-12-30",
                    status: "Pending",
                  },
                  ...d.invoices,
                ],
              }));
              setInvNo(`INV-2026-${nextNum + 1}`);
              setInvDesc("");
              setInvAmt("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[125px_150px_1.4fr_110px_80px_145px_auto]"
          >
            <input className={mgmtInputClass} placeholder="INV #" value={invNo} onChange={(e) => setInvNo(e.target.value)} />
            <select className={mgmtSelectClass} value={invClient} onChange={(e) => setInvClient(e.target.value)}>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Project / Deliverable description" value={invDesc} onChange={(e) => setInvDesc(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Amount" value={invAmt} onChange={(e) => setInvAmt(e.target.value)} />
            <input type="number" className={mgmtInputClass} value={invTax} onChange={(e) => setInvTax(Number(e.target.value) || 0)} title="Tax %" placeholder="Tax %" />
            <input type="date" className={mgmtInputClass} value={invDue} onChange={(e) => setInvDue(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Create
            </Button>
          </form>

          <div className="mt-4 flex flex-col gap-3">
            {data.invoices.map((inv) => {
              const client = clientById(inv.clientId);
              const status = effectiveStatus(inv);
              const grand = inv.amount * (1 + inv.taxPercent / 100);
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-primary">{inv.invoiceNo}</span>
                      <StatusPill tone={status === "Paid" ? "success" : status === "Overdue" ? "danger" : "warn"}>{status}</StatusPill>
                      <span className="text-xs text-sidebar-fg">Due {inv.dueDate}</span>
                    </div>
                    <p className="mt-1 font-semibold text-sidebar-fg-strong">{inv.description}</p>
                    <p className="text-xs text-sidebar-fg">
                      {client ? `${client.name} · ${client.company}` : "Client"} · Base {formatCurrency(inv.amount, data.currency)} + {inv.taxPercent}% tax ={" "}
                      <strong>{formatCurrency(Math.round(grand), data.currency)}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="h-8 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold"
                      value={inv.status}
                      onChange={(e) =>
                        setData((d) => ({
                          ...d,
                          invoices: d.invoices.map((x) => (x.id === inv.id ? { ...x, status: e.target.value as Invoice["status"] } : x)),
                        }))
                      }
                    >
                      <option value="Pending">Pending</option>
                      <option value="Paid">Paid</option>
                      <option value="Overdue">Overdue</option>
                    </select>
                    <Button
                      size="sm"
                      variant="soft"
                      onClick={() =>
                        void downloadInvoicePdf(`${inv.invoiceNo}.pdf`, {
                          invoiceNumber: inv.invoiceNo,
                          issueDate: inv.issueDate,
                          dueDate: inv.dueDate,
                          fromName: data.studioName,
                          clientName: client?.name ?? "Client",
                          clientCompany: client?.company ?? "",
                          clientEmail: client?.email ?? "",
                          currency: data.currency,
                          items: [{ description: inv.description, amount: inv.amount }],
                          taxPercent: inv.taxPercent,
                          status,
                        })
                      }
                    >
                      <Download className="size-3.5" aria-hidden />
                      Invoice PDF
                    </Button>
                    <button
                      type="button"
                      onClick={() => setData((d) => ({ ...d, invoices: d.invoices.filter((x) => x.id !== inv.id) }))}
                      className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                      aria-label="Delete invoice"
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

      {tab === "milestones" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!msTitle.trim()) return;
              const cId = clientById(msClient)?.id ?? data.clients[0]?.id ?? "";
              setData((d) => ({
                ...d,
                milestones: [...d.milestones, { id: uid("fm"), clientId: cId, title: msTitle.trim(), dueDate: msDue, done: false }],
              }));
              setMsTitle("");
            }}
            className="grid gap-2 sm:grid-cols-[170px_1.6fr_150px_auto]"
          >
            <select className={mgmtSelectClass} value={msClient} onChange={(e) => setMsClient(e.target.value)}>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Project milestone" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} />
            <input type="date" className={mgmtInputClass} value={msDue} onChange={(e) => setMsDue(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.milestones.map((m) => {
              const client = clientById(m.clientId);
              return (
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
                    <p className={cn("font-medium", m.done && "line-through opacity-60")}>{m.title}</p>
                    <p className="text-xs text-sidebar-fg">{client?.company || client?.name || "Project"} · Due {m.dueDate}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, milestones: d.milestones.filter((x) => x.id !== m.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete milestone"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === "clients" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!clName.trim()) return;
              setData((d) => ({
                ...d,
                clients: [...d.clients, { id: uid("cl"), name: clName.trim(), company: clComp.trim(), email: clEmail.trim(), rateNote: clRate.trim() }],
              }));
              setClName("");
              setClComp("");
              setClEmail("");
              setClRate("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1.3fr_1fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Contact name" value={clName} onChange={(e) => setClName(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Company" value={clComp} onChange={(e) => setClComp(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Email" value={clEmail} onChange={(e) => setClEmail(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Rate / Agreement" value={clRate} onChange={(e) => setClRate(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Client
            </Button>
          </form>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.clients.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div>
                  <p className="font-semibold text-sidebar-fg-strong">{c.name}</p>
                  <p className="text-xs font-medium text-primary">{c.company || "Independent"}</p>
                  <p className="mt-1 text-xs text-sidebar-fg">{c.email || "No email"} · {c.rateNote || "Standard terms"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, clients: d.clients.filter((x) => x.id !== c.id) }))}
                  className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                  aria-label="Remove client"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
