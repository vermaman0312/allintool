"use client";

import { useState } from "react";
import { Check, Plus, Trash2, Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../shared/ui";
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
import { uid, useManagementState } from "./shared/use-local-state";

type MoveBox = { id: string; boxNo: string; room: string; contents: string; fragile: boolean; status: "Packing" | "Loaded" | "Delivered" | "Unpacked" };
type TransferTask = { id: string; label: string; category: "Address Change" | "Utility Transfer"; done: boolean };
type MoverQuote = { id: string; company: string; quote: number; insuranceIncluded: boolean; packingIncluded: boolean; rating: string; notes: string; selected: boolean };

type ShiftingState = {
  moveDate: string;
  currency: string;
  boxes: MoveBox[];
  transfers: TransferTask[];
  quotes: MoverQuote[];
};

const ROOMS = ["Living Room", "Kitchen", "Master Bedroom", "Kids / Guest Room", "Study", "Bathroom", "Store"];

const DEFAULT_SHIFTING: ShiftingState = {
  moveDate: "2026-12-27",
  currency: "₹",
  boxes: [
    { id: "bx1", boxNo: "BOX-01", room: "Kitchen", contents: "Dinner plates, glass bowls, blender jars", fragile: true, status: "Packing" },
    { id: "bx2", boxNo: "BOX-02", room: "Study", contents: "Monitor, mechanical keyboard, HDMI cables, router", fragile: true, status: "Loaded" },
    { id: "bx3", boxNo: "BOX-03", room: "Master Bedroom", contents: "Winter jackets, bedsheets & pillow covers", fragile: false, status: "Delivered" },
  ],
  transfers: [
    { id: "tr1", label: "Fiber Broadband Relocation Request", category: "Utility Transfer", done: true },
    { id: "tr2", label: "Piped Gas / LPG Connection Transfer", category: "Utility Transfer", done: false },
    { id: "tr3", label: "Update Bank & Credit Card Billing Address", category: "Address Change", done: false },
    { id: "tr4", label: "Update E-commerce & Aadhaar Address", category: "Address Change", done: false },
  ],
  quotes: [
    { id: "mq1", company: "SwiftSafe Packers & Movers", quote: 14500, insuranceIncluded: true, packingIncluded: true, rating: "4.8/5", notes: "3-layer bubble wrap + closed container", selected: true },
    { id: "mq2", company: "MetroShift Logistics", quote: 11800, insuranceIncluded: false, packingIncluded: true, rating: "4.2/5", notes: "Extra ₹1,500 for appliance uninstallation", selected: false },
    { id: "mq3", company: "Prime Home Relocators", quote: 16200, insuranceIncluded: true, packingIncluded: true, rating: "4.9/5", notes: "Includes wooden crating for TV", selected: false },
  ],
};

type Tab = "boxes" | "transfers" | "quotes";

export function HomeShiftingTool() {
  const { data, setData, resetData } = useManagementState("home-shifting", DEFAULT_SHIFTING);
  const [tab, setTab] = useState<Tab>("boxes");
  const [roomFilter, setRoomFilter] = useState("All");
  const [boxSearch, setBoxSearch] = useState("");

  const [boxRoom, setBoxRoom] = useState("Kitchen");
  const [boxNo, setBoxNo] = useState("BOX-04");
  const [boxContents, setBoxContents] = useState("");
  const [boxFragile, setBoxFragile] = useState(false);

  const [trLabel, setTrLabel] = useState("");
  const [trCat, setTrCat] = useState<TransferTask["category"]>("Utility Transfer");

  const [qComp, setQComp] = useState("");
  const [qAmt, setQAmt] = useState("");
  const [qRate, setQRate] = useState("4.5/5");
  const [qNote, setQNote] = useState("");
  const [qIns, setQIns] = useState(true);
  const [qPack, setQPack] = useState(true);

  const unpackedCount = data.boxes.filter((b) => b.status === "Unpacked").length;
  const transfersDone = data.transfers.filter((t) => t.done).length;
  const lowestQuote = data.quotes.length ? Math.min(...data.quotes.map((q) => q.quote)) : 0;
  const selectedMover = data.quotes.find((q) => q.selected);

  const visibleBoxes = data.boxes.filter((b) => {
    const matchRoom = roomFilter === "All" || b.room === roomFilter;
    const q = boxSearch.trim().toLowerCase();
    const matchSearch = !q || b.boxNo.toLowerCase().includes(q) || b.contents.toLowerCase().includes(q);
    return matchRoom && matchSearch;
  });

  return (
    <ManagementShell
      icon={Truck}
      title="Home Shifting / Relocation Manager"
      description="Catalog boxes room-by-room, stay on top of address & utility transfers and compare packer & mover quotes side by side."
      onReset={() => resetData(DEFAULT_SHIFTING)}
    >
      <div className="grid gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:grid-cols-2">
        <Field label="Target Shifting Date">
          <input type="date" className={mgmtInputClass} value={data.moveDate} onChange={(e) => setData((d) => ({ ...d, moveDate: e.target.value }))} />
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
          { label: "Total Boxes", value: `${data.boxes.length}`, hint: `${data.boxes.filter((b) => b.fragile).length} fragile · ${unpackedCount} unpacked`, tone: "primary" },
          { label: "Transfers Done", value: `${transfersDone}/${data.transfers.length}`, hint: "Address & utilities", tone: transfersDone === data.transfers.length ? "success" : "warn" },
          { label: "Lowest Mover Quote", value: formatCurrency(lowestQuote, data.currency), hint: `${data.quotes.length} quotes compared`, tone: "default" },
          { label: "Selected Mover", value: selectedMover ? formatCurrency(selectedMover.quote, data.currency) : "None", hint: selectedMover?.company ?? "Pick a quote", tone: "success" },
        ]}
      />

      <MgmtTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "boxes", label: "Room Box Inventory", count: data.boxes.length },
          { value: "transfers", label: "Address & Utility Transfers", count: `${transfersDone}/${data.transfers.length}` },
          { value: "quotes", label: "Packer / Mover Quotes", count: data.quotes.length },
        ]}
      />

      {tab === "boxes" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div className="flex flex-wrap gap-1.5">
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
            <input className={cn(mgmtInputClass, "sm:w-60")} placeholder="Search box # or contents..." value={boxSearch} onChange={(e) => setBoxSearch(e.target.value)} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!boxContents.trim()) return;
              const nextNum = data.boxes.length + 2;
              setData((d) => ({
                ...d,
                boxes: [
                  ...d.boxes,
                  { id: uid("bx"), boxNo: boxNo.trim() || `BOX-0${nextNum - 1}`, room: boxRoom, contents: boxContents.trim(), fragile: boxFragile, status: "Packing" },
                ],
              }));
              setBoxNo(`BOX-${String(nextNum).padStart(2, "0")}`);
              setBoxContents("");
              setBoxFragile(false);
            }}
            className="grid gap-2 border-t border-sidebar-border pt-4 sm:grid-cols-2 lg:grid-cols-[105px_150px_1.6fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="BOX-04" value={boxNo} onChange={(e) => setBoxNo(e.target.value)} />
            <select className={mgmtSelectClass} value={boxRoom} onChange={(e) => setBoxRoom(e.target.value)}>
              {ROOMS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <input className={mgmtInputClass} placeholder="Box contents..." value={boxContents} onChange={(e) => setBoxContents(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Box
            </Button>
          </form>
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-sidebar-fg">
            <input type="checkbox" checked={boxFragile} onChange={(e) => setBoxFragile(e.target.checked)} />
            Mark box as Fragile / Handle with Care
          </label>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {visibleBoxes.map((b) => (
              <div key={b.id} className="flex flex-col gap-2 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill tone="primary">{b.boxNo}</StatusPill>
                    <span className="text-xs font-semibold text-sidebar-fg">{b.room}</span>
                  </div>
                  {b.fragile && <StatusPill tone="danger">Fragile</StatusPill>}
                </div>
                <p className="text-sm text-sidebar-fg-strong">{b.contents}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <select
                    className="h-8 rounded-lg border border-sidebar-border bg-sidebar px-2 text-xs font-semibold"
                    value={b.status}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        boxes: d.boxes.map((x) => (x.id === b.id ? { ...x, status: e.target.value as MoveBox["status"] } : x)),
                      }))
                    }
                  >
                    <option value="Packing">Packing</option>
                    <option value="Loaded">Loaded</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Unpacked">Unpacked</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setData((d) => ({ ...d, boxes: d.boxes.filter((x) => x.id !== b.id) }))}
                    className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                    aria-label="Delete box"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "transfers" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trLabel.trim()) return;
              setData((d) => ({ ...d, transfers: [...d.transfers, { id: uid("tr"), label: trLabel.trim(), category: trCat, done: false }] }));
              setTrLabel("");
            }}
            className="grid gap-2 sm:grid-cols-[1.6fr_180px_auto]"
          >
            <input className={mgmtInputClass} placeholder="Bank, broadband, vehicle RC, DTH..." value={trLabel} onChange={(e) => setTrLabel(e.target.value)} />
            <select className={mgmtSelectClass} value={trCat} onChange={(e) => setTrCat(e.target.value as TransferTask["category"])}>
              <option value="Utility Transfer">Utility Transfer</option>
              <option value="Address Change">Address Change</option>
            </select>
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Item
            </Button>
          </form>

          <ul className="mt-4 flex flex-col gap-2">
            {data.transfers.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-sidebar-accent/40 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      transfers: d.transfers.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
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
                  <p className={cn("text-sm font-medium", t.done && "line-through opacity-60")}>{t.label}</p>
                  <p className="text-xs text-sidebar-fg">{t.category}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, transfers: d.transfers.filter((x) => x.id !== t.id) }))}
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

      {tab === "quotes" && (
        <div className="rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!qComp.trim()) return;
              setData((d) => ({
                ...d,
                quotes: [
                  ...d.quotes,
                  { id: uid("mq"), company: qComp.trim(), quote: Math.max(0, Number(qAmt) || 0), insuranceIncluded: qIns, packingIncluded: qPack, rating: qRate, notes: qNote.trim(), selected: false },
                ],
              }));
              setQComp("");
              setQAmt("");
              setQNote("");
            }}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_115px_95px_1.3fr_auto]"
          >
            <input className={mgmtInputClass} placeholder="Mover company name" value={qComp} onChange={(e) => setQComp(e.target.value)} />
            <input type="number" className={mgmtInputClass} placeholder="Quote amt" value={qAmt} onChange={(e) => setQAmt(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Rating" value={qRate} onChange={(e) => setQRate(e.target.value)} />
            <input className={mgmtInputClass} placeholder="Terms / inclusions" value={qNote} onChange={(e) => setQNote(e.target.value)} />
            <Button type="submit" size="md">
              <Plus className="size-4" aria-hidden />
              Add Quote
            </Button>
          </form>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-sidebar-fg">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={qIns} onChange={(e) => setQIns(e.target.checked)} />
              Transit Insurance Included
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={qPack} onChange={(e) => setQPack(e.target.checked)} />
              Full Packing Material Included
            </label>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-sidebar-border text-xs text-sidebar-label uppercase">
                  <th className="py-2 pr-3">Company</th>
                  <th className="py-2 pr-3">Quote</th>
                  <th className="py-2 pr-3">Insurance</th>
                  <th className="py-2 pr-3">Packing</th>
                  <th className="py-2 pr-3">Notes</th>
                  <th className="py-2 text-right">Select</th>
                </tr>
              </thead>
              <tbody>
                {data.quotes.map((q) => (
                  <tr key={q.id} className="border-b border-sidebar-border/60">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-sidebar-fg-strong">{q.company}</p>
                      <p className="text-xs text-sidebar-fg">Rating: {q.rating}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold tabular-nums">
                      {formatCurrency(q.quote, data.currency)}{" "}
                      {q.quote === lowestQuote && <StatusPill tone="success">Lowest</StatusPill>}
                    </td>
                    <td className="py-2.5 pr-3">{q.insuranceIncluded ? <StatusPill tone="success">Yes</StatusPill> : <StatusPill tone="warn">No</StatusPill>}</td>
                    <td className="py-2.5 pr-3">{q.packingIncluded ? <StatusPill tone="success">Yes</StatusPill> : <StatusPill tone="warn">No</StatusPill>}</td>
                    <td className="py-2.5 pr-3 text-xs text-sidebar-fg">{q.notes || "—"}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant={q.selected ? "primary" : "soft"}
                          onClick={() =>
                            setData((d) => ({
                              ...d,
                              quotes: d.quotes.map((x) => ({ ...x, selected: x.id === q.id })),
                            }))
                          }
                        >
                          {q.selected ? "Selected" : "Choose"}
                        </Button>
                        <button
                          type="button"
                          onClick={() => setData((d) => ({ ...d, quotes: d.quotes.filter((x) => x.id !== q.id) }))}
                          className="cursor-pointer rounded-lg p-1.5 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                          aria-label="Delete quote"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
