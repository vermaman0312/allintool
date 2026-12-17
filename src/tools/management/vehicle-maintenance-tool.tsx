"use client";

import { useState } from "react";
import { BellRing, Fuel, Plus, Trash2, Wrench } from "lucide-react";
import { Button, Notice } from "../shared/ui";
import { formatCurrency } from "./shared/export-helpers";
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

type ServiceEntry = { id: string; date: string; odometerKm: number; kind: "Scheduled Service" | "Repair"; summary: string; cost: number };
type FuelEntry = { id: string; date: string; kmDriven: number; liters: number; totalCost: number };

type VehicleState = {
  vehicleName: string;
  regNumber: string;
  currency: string;
  insuranceExpiry: string;
  pucExpiry: string;
  rcExpiry: string;
  services: ServiceEntry[];
  fuelLogs: FuelEntry[];
};

const DEFAULT_VEHICLE: VehicleState = {
  vehicleName: "Honda City VX (2023)",
  regNumber: "DL-01-AB-4821",
  currency: "₹",
  insuranceExpiry: "2027-01-10",
  pucExpiry: "2026-12-26",
  rcExpiry: "2038-03-14",
  services: [
    { id: "sv1", date: "2026-08-18", odometerKm: 24500, kind: "Scheduled Service", summary: "Synthetic engine oil, oil filter & wheel alignment", cost: 6850 },
    { id: "sv2", date: "2026-11-02", odometerKm: 27900, kind: "Repair", summary: "Front brake pads replacement", cost: 3400 },
  ],
  fuelLogs: [
    { id: "fl1", date: "2026-12-01", kmDriven: 460, liters: 30, totalCost: 2940 },
    { id: "fl2", date: "2026-12-12", kmDriven: 495, liters: 31, totalCost: 3038 },
  ],
};

function expiryBadge(todayIso: string, targetIso: string): { text: string; tone: "success" | "warn" | "danger" } {
  const days = diffDaysIso(todayIso, targetIso);
  if (days === null) return { text: targetIso || "Not set", tone: "warn" };
  if (days < 0) return { text: `Expired ${Math.abs(days)}d ago`, tone: "danger" };
  if (days <= 30) return { text: `${days}d left (Renew Soon)`, tone: "warn" };
  return { text: `${days}d left`, tone: "success" };
}

type Tab = "service" | "documents" | "mileage";

export function VehicleMaintenanceTool() {
  const { data, setData, resetData } = useManagementState("vehicle-maintenance", DEFAULT_VEHICLE);
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<Tab>("service");

  const [svDate, setSvDate] = useState("");
  const [svOdo, setSvOdo] = useState("");
  const [svKind, setSvKind] = useState<ServiceEntry["kind"]>("Scheduled Service");
  const [svSummary, setSvSummary] = useState("");
  const [svCost, setSvCost] = useState("");

  const [kmDriven, setKmDriven] = useState("420");
  const [liters, setLiters] = useState("28");
  const [fuelCost, setFuelCost] = useState("2750");
  const [fuelDate, setFuelDate] = useState("");

  const totalServiceCost = data.services.reduce((s, x) => s + x.cost, 0);
  const repairCost = data.services.filter((x) => x.kind === "Repair").reduce((s, x) => s + x.cost, 0);
  const totalKm = data.fuelLogs.reduce((s, f) => s + f.kmDriven, 0);
  const totalLiters = data.fuelLogs.reduce((s, f) => s + f.liters, 0);
  const avgMileage = totalLiters > 0 ? totalKm / totalLiters : 0;

  const liveKm = Math.max(0, Number(kmDriven) || 0);
  const liveL = Math.max(0, Number(liters) || 0);
  const liveCost = Math.max(0, Number(fuelCost) || 0);
  const liveMileage = liveL > 0 ? liveKm / liveL : 0;
  const liveCostPerKm = liveKm > 0 ? liveCost / liveKm : 0;

  const docAlerts = [
    { label: "Insurance", date: data.insuranceExpiry },
    { label: "PUC", date: data.pucExpiry },
    { label: "RC", date: data.rcExpiry },
  ].filter((d) => {
    const diff = diffDaysIso(todayIso, d.date);
    return diff !== null && diff <= 30;
  });

  return (
    <ManagementShell
      icon={Wrench}
      title="Vehicle Maintenance Manager"
      description="Log service & repair history, monitor Insurance/PUC/RC expiry dates and calculate real-world fuel mileage."
      onReset={() => resetData(DEFAULT_VEHICLE)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-3">
        <Field label="Vehicle Make & Model">
          <input className={mgmtInputClass} value={data.vehicleName} onChange={(e) => setData((d) => ({ ...d, vehicleName: e.target.value }))} />
        </Field>
        <Field label="Registration Number">
          <input className={mgmtInputClass} value={data.regNumber} onChange={(e) => setData((d) => ({ ...d, regNumber: e.target.value }))} />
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
          { label: "Total Maintenance", value: formatCurrency(totalServiceCost, data.currency), hint: `Repairs: ${formatCurrency(repairCost, data.currency)}`, tone: "primary" },
          { label: "Avg Fuel Mileage", value: `${avgMileage.toFixed(1)} km/L`, hint: `${data.fuelLogs.length} tank logs`, tone: "success" },
          { label: "Service Records", value: `${data.services.length}`, hint: data.services[0] ? `Last ${data.services[0].odometerKm.toLocaleString()} km` : "None", tone: "default" },
          { label: "Doc Reminders ≤30d", value: `${docAlerts.length}`, hint: docAlerts.map((d) => d.label).join(", ") || "All valid", tone: docAlerts.length > 0 ? "warn" : "success" },
        ]}
      />

      {docAlerts.length > 0 && (
        <Notice tone="warn">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>Renewal alerts:</strong>{" "}
              {docAlerts.map((d) => `${d.label} (${expiryBadge(todayIso, d.date).text})`).join(" · ")}
            </span>
          </div>
        </Notice>
      )}

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "service", label: "Service & Repair Log", count: data.services.length },
          { value: "documents", label: "Insurance / PUC / RC Expiry", count: 3 },
          { value: "mileage", label: "Fuel Mileage Calculator", count: data.fuelLogs.length },
        ]}
      />

      {tab === "service" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!svSummary.trim()) return;
              setData((d) => ({
                ...d,
                services: [
                  {
                    id: uid("sv"),
                    date: svDate || todayIso || "2026-12-17",
                    odometerKm: Math.max(0, Number(svOdo) || 0),
                    kind: svKind,
                    summary: svSummary.trim(),
                    cost: Math.max(0, Number(svCost) || 0),
                  },
                  ...d.services,
                ],
              }));
              setSvSummary("");
              setSvCost("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[145px_115px_150px_1.5fr_110px_auto]"
          >
            <input type="date" className={mgmtInputClass} value={svDate || todayIso} onChange={(e) => setSvDate(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Odometer km" value={svOdo} onChange={(e) => setSvOdo(e.target.value)} />
            <select className={mgmtSelectClass} value={svKind} onChange={(e) => setSvKind(e.target.value as ServiceEntry["kind"])}>
              <option value="Scheduled Service">Scheduled Service</option>
              <option value="Repair">Repair</option>
            </select>
            <input className={mgmtInputClass} placeholder="Work done (oil change, tires, AC...)" value={svSummary} onChange={(e) => setSvSummary(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Cost" value={svCost} onChange={(e) => setSvCost(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Log
            </Button>
          </form>

          <div className="mt-4 flex flex-col gap-2.5">
            {data.services.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={s.kind === "Repair" ? "warn" : "primary"}>{s.kind}</StatusPill>
                    <span className="text-xs font-semibold text-sidebar-fg tabular-nums">{s.date} · {s.odometerKm.toLocaleString()} km</span>
                  </div>
                  <p className="mt-1 font-medium text-sidebar-fg-strong">{s.summary}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">{formatCurrency(s.cost, data.currency)}</span>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, services: d.services.filter((x) => x.id !== s.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete service entry"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "documents" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              { key: "insuranceExpiry" as const, label: "Motor Insurance Expiry", value: data.insuranceExpiry },
              { key: "pucExpiry" as const, label: "PUC Certificate Expiry", value: data.pucExpiry },
              { key: "rcExpiry" as const, label: "Registration (RC) Validity", value: data.rcExpiry },
            ]
          ).map((doc) => {
            const badge = expiryBadge(todayIso, doc.value);
            return (
              <div key={doc.key} className="flex flex-col gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-sidebar-fg-strong">{doc.label}</h3>
                  <StatusPill tone={badge.tone}>{badge.text}</StatusPill>
                </div>
                <input
                  type="date"
                  className={mgmtInputClass}
                  value={doc.value}
                  onChange={(e) => setData((d) => ({ ...d, [doc.key]: e.target.value }))}
                />
              </div>
            );
          })}
        </div>
      )}

      {tab === "mileage" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-sidebar-fg-strong">
              <Fuel className="size-4 text-primary" aria-hidden />
              Fuel Mileage Calculator
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Distance Driven (km)">
                <input type="number" className={mgmtInputClass} value={kmDriven} onChange={(e) => setKmDriven(e.target.value)} />
              </Field>
              <Field label="Fuel Filled (Liters)">
                <input type="number" step="0.1" className={mgmtInputClass} value={liters} onChange={(e) => setLiters(e.target.value)} />
              </Field>
              <Field label={`Total Fuel Paid (${data.currency})`}>
                <input type="number" className={mgmtInputClass} value={fuelCost} onChange={(e) => setFuelCost(e.target.value)} />
              </Field>
              <Field label="Fill-up Date">
                <input type="date" className={mgmtInputClass} value={fuelDate || todayIso} onChange={(e) => setFuelDate(e.target.value)} />
              </Field>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
              <div>
                <p className="text-xs text-sidebar-fg">Mileage</p>
                <p className="text-2xl font-bold text-primary tabular-nums">{liveMileage.toFixed(2)} km/L</p>
              </div>
              <div>
                <p className="text-xs text-sidebar-fg">Running Cost</p>
                <p className="text-2xl font-bold text-sidebar-fg-strong tabular-nums">
                  {formatCurrency(Number(liveCostPerKm.toFixed(2)), data.currency)}/km
                </p>
              </div>
            </div>

            <Button
              size="md"
              className="mt-4 w-full"
              onClick={() => {
                if (liveKm <= 0 || liveL <= 0) return;
                setData((d) => ({
                  ...d,
                  fuelLogs: [{ id: uid("fl"), date: fuelDate || todayIso || "2026-12-17", kmDriven: liveKm, liters: liveL, totalCost: liveCost }, ...d.fuelLogs],
                }));
              }}
            >
              <Plus className="size-4" aria-hidden />
              Save to Fuel Log
            </Button>
          </div>

          <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">Recent Tank-to-Tank History</h3>
            <ul className="mt-4 flex flex-col gap-2.5">
              {data.fuelLogs.map((f) => {
                const eff = f.liters > 0 ? f.kmDriven / f.liters : 0;
                return (
                  <li key={f.id} className="flex items-center justify-between gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-sidebar-fg-strong">{f.kmDriven} km · {f.liters} L</p>
                      <p className="text-xs text-sidebar-fg">{f.date} · {formatCurrency(f.totalCost, data.currency)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill tone="success">{eff.toFixed(1)} km/L</StatusPill>
                      <button
                        type="button"
                        onClick={() => setData((d) => ({ ...d, fuelLogs: d.fuelLogs.filter((x) => x.id !== f.id) }))}
                        className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                        aria-label="Delete fuel entry"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
