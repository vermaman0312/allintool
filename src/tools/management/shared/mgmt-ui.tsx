"use client";

import { RotateCcw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toolInputClass } from "../../shared/copy-button";
import { Button, Panel, ToolHeader } from "../../shared/ui";

export const mgmtInputClass = toolInputClass;
export const mgmtSelectClass =
  "h-11 w-full rounded-xl border border-sidebar-border bg-sidebar px-3 text-sm text-sidebar-fg-strong outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60";
export const mgmtTextareaClass =
  "w-full rounded-xl border border-sidebar-border bg-sidebar p-3 text-sm text-sidebar-fg-strong outline-none transition-colors placeholder:text-sidebar-label focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60";

/** Standard outer wrapper for every Management tool. */
export function ManagementShell({
  icon,
  title,
  description,
  actions,
  onReset,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: React.ReactNode;
  onReset?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 sm:gap-6">
      <ToolHeader
        icon={icon}
        tone="management"
        title={title}
        description={description}
        privacyNote="Saved locally on this device — zero sign-up, zero cloud database."
      >
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {actions}
          {onReset && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onReset}
              title="Restore sample workspace data"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Reset Sample
            </Button>
          )}
        </div>
      </ToolHeader>
      {children}
    </div>
  );
}

/** Responsive KPI cards strip. */
export function StatGrid({
  items,
}: {
  items: {
    label: string;
    value: string;
    hint?: string;
    tone?: "default" | "primary" | "success" | "warn" | "danger";
  }[];
}) {
  const valueTone = {
    default: "text-sidebar-fg-strong",
    primary: "text-primary",
    success: "text-success",
    warn: "text-warn",
    danger: "text-danger",
  };

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <Panel key={item.label} className="flex flex-col gap-1 p-3.5 sm:p-4">
          <span className="text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
            {item.label}
          </span>
          <span
            className={cn(
              "truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl",
              valueTone[item.tone ?? "default"],
            )}
          >
            {item.value}
          </span>
          {item.hint && <span className="truncate text-xs text-sidebar-fg">{item.hint}</span>}
        </Panel>
      ))}
    </div>
  );
}

/** Scrollable pill tabs matching Pryzkit design tokens. */
export function MgmtTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string; count?: number | string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 print:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
              active
                ? "border-primary bg-primary text-primary-fg shadow-sm shadow-primary/20"
                : "border-sidebar-border bg-sidebar text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong",
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  active ? "bg-white/20 text-primary-fg" : "bg-sidebar-accent text-sidebar-fg",
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Clean progress bar with percentage & optional status tint. */
export function ProgressMeter({
  label,
  value,
  max,
  rightText,
  tone = "primary",
}: {
  label: string;
  value: number;
  max: number;
  rightText?: string;
  tone?: "primary" | "success" | "warn" | "danger";
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  const barTone = {
    primary: "bg-primary",
    success: "bg-success",
    warn: "bg-warn",
    danger: "bg-danger",
  }[tone];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
        <span className="truncate font-medium text-sidebar-fg-strong">{label}</span>
        <span className="shrink-0 text-sidebar-fg tabular-nums">
          {rightText ?? `${pct}%`}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-sidebar-accent">
        <div
          className={cn("h-full rounded-full transition-[width] duration-300", barTone)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Consistent field label wrapper. */
export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-xs font-semibold text-sidebar-fg", className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Helpful empty state box inside panels. */
export function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-sidebar-border px-4 py-8 text-center text-sm text-sidebar-fg">
      {text}
    </div>
  );
}

/** Small semantic status badge. */
export function StatusPill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "primary" | "success" | "warn" | "danger";
}) {
  const styles = {
    neutral: "bg-sidebar-accent text-sidebar-fg",
    primary: "bg-primary-soft text-primary",
    success: "bg-success-soft text-success",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
  }[tone];
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", styles)}>
      {children}
    </span>
  );
}
