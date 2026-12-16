"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Button, Panel, ToolHeader } from "../shared/ui";
import { UNIT_CATEGORIES, type UnitKind } from "./unit-definitions";

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e9 || (abs < 1e-6 && abs > 0)) return n.toExponential(6);
  return Number(n.toPrecision(8)).toString();
}

export function UnitConverterTool({ kind }: { kind: UnitKind }) {
  const spec = UNIT_CATEGORIES[kind];
  const [amount, setAmount] = useState("1");
  const [fromId, setFromId] = useState(spec.defaultFrom);
  const [toId, setToId] = useState(spec.defaultTo);

  const num = Number(amount);
  const fromUnit = spec.units.find((u) => u.id === fromId) ?? spec.units[0];
  const toUnit = spec.units.find((u) => u.id === toId) ?? spec.units[1] ?? spec.units[0];
  const baseValue = Number.isFinite(num) ? num * fromUnit.toBase : Number.NaN;
  const converted = Number.isFinite(baseValue) ? baseValue / toUnit.toBase : Number.NaN;
  const formatted = formatNumber(converted);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={spec.icon}
        tone="convertor"
        title={spec.title}
        description={spec.description}
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <label htmlFor="unit-amount" className="text-sm font-medium text-sidebar-fg-strong">
              From
            </label>
            <input
              id="unit-amount"
              type="number"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={toolInputClass}
            />
            <select
              aria-label="From unit"
              value={fromUnit.id}
              onChange={(e) => setFromId(e.target.value)}
              className={toolInputClass}
            >
              {spec.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center pb-1">
            <Button
              size="icon"
              variant="outline"
              aria-label="Swap units"
              onClick={() => {
                setFromId(toUnit.id);
                setToId(fromUnit.id);
              }}
            >
              <ArrowLeftRight className="size-4" aria-hidden />
            </Button>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="unit-output" className="text-sm font-medium text-sidebar-fg-strong">
              To
            </label>
            <input
              id="unit-output"
              readOnly
              value={formatted}
              className={`${toolInputClass} bg-sidebar-accent/70 font-semibold`}
            />
            <select
              aria-label="To unit"
              value={toUnit.id}
              onChange={(e) => setToId(e.target.value)}
              className={toolInputClass}
            >
              {spec.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
          <p className="text-base font-medium text-sidebar-fg-strong">
            {amount || "0"} {fromUnit.symbol} ={" "}
            <span className="font-semibold text-primary">
              {formatted} {toUnit.symbol}
            </span>
          </p>
          <CopyButton text={`${formatted} ${toUnit.symbol}`} label="Copy output" />
        </div>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <h3 className="text-base font-semibold text-sidebar-fg-strong">All units</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {spec.units.map((u) => (
            <div key={u.id} className="rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-3">
              <p className="text-xs text-sidebar-fg">
                {u.label} ({u.symbol})
              </p>
              <p className="mt-1 truncate font-mono text-sm font-semibold text-sidebar-fg-strong tabular-nums">
                {formatNumber(baseValue / u.toBase)}
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
