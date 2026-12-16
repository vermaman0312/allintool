import { Check, CircleAlert, LoaderCircle, ShieldCheck, type LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/nav-data";
import { toneStyle } from "@/lib/tones";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonProps = React.ComponentProps<"button"> & {
  variant?: "primary" | "outline" | "ghost" | "danger" | "soft";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
};

const variants = {
  primary: "bg-primary text-primary-fg shadow-md shadow-primary/25 hover:opacity-90",
  outline: "border-2 border-sidebar-border text-sidebar-fg-strong hover:border-primary hover:text-primary",
  soft: "bg-primary-soft text-primary hover:bg-primary/15",
  ghost: "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
  danger: "text-danger hover:bg-danger-soft",
};
const sizes = {
  sm: "h-9 gap-1.5 px-3.5 text-sm",
  md: "h-10 gap-2 px-5 text-sm",
  lg: "h-12 gap-2 px-7 text-base",
  icon: "size-9 justify-center",
};

export function Button({ variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Page header + steps                                                 */
/* ------------------------------------------------------------------ */

export function ToolHeader({
  icon: Icon,
  title,
  description,
  tone = "pdf",
  privacyNote = "Private: your files are processed on this device and never uploaded.",
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  tone?: Tone;
  privacyNote?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <header style={toneStyle(tone)} className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/20 sm:size-14">
          <Icon className="size-6 sm:size-7" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-sidebar-fg-strong sm:text-2xl">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-sidebar-fg sm:text-base">{description}</p>
          {privacyNote && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-success">
              <ShieldCheck className="size-3.5" aria-hidden />
              {privacyNote}
            </p>
          )}
        </div>
      </div>
      {children}
    </header>
  );
}

export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Progress" className="flex items-center gap-1.5 sm:gap-2">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li key={label} className="flex min-w-0 items-center gap-1.5 sm:gap-2" aria-current={state === "current" ? "step" : undefined}>
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                state === "done" && "bg-success text-white",
                state === "current" && "bg-primary text-primary-fg",
                state === "todo" && "bg-sidebar-accent text-sidebar-label",
              )}
            >
              {state === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span
              className={cn(
                "truncate text-xs font-medium sm:text-sm",
                state === "current" ? "text-sidebar-fg-strong" : "hidden text-sidebar-fg sm:inline",
              )}
            >
              {label}
            </span>
            {i < steps.length - 1 && <span aria-hidden className="h-px w-4 shrink-0 bg-sidebar-line sm:w-8" />}
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Cards, progress, notices                                            */
/* ------------------------------------------------------------------ */

export function Panel({ className, children, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("rounded-3xl border border-sidebar-border bg-sidebar p-4 sm:p-6", className)} {...props}>
      {children}
    </section>
  );
}

/** A labelled progress bar. `value` is 0–1, or `null` for "working…". */
export function ProgressBar({
  label,
  value,
  detail,
  tone = "primary",
}: {
  label: string;
  value: number | null;
  detail?: string;
  tone?: "primary" | "success";
}) {
  const pct = value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="w-full">
      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium text-sidebar-fg-strong">{label}</span>
        {pct !== null && <span className="shrink-0 font-semibold text-sidebar-fg-strong tabular-nums">{pct}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        className="relative h-2.5 overflow-hidden rounded-full bg-sidebar-accent"
      >
        {pct === null ? (
          <span className="absolute inset-y-0 w-1/3 animate-indeterminate rounded-full bg-primary motion-reduce:animate-none" />
        ) : (
          <span
            className={cn(
              "absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out",
              tone === "success" ? "bg-success" : "bg-linear-to-r from-primary to-(--tone-ai)",
            )}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      {detail && <p className="mt-1.5 truncate text-xs text-sidebar-fg">{detail}</p>}
    </div>
  );
}

export function Notice({ tone = "danger", children, className }: { tone?: "danger" | "warn" | "success"; children: React.ReactNode; className?: string }) {
  const styles = {
    danger: "bg-danger-soft text-danger",
    warn: "bg-warn-soft text-warn",
    success: "bg-success-soft text-success",
  };
  const Icon = tone === "success" ? Check : CircleAlert;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-2xl px-4 py-3 text-sm", styles[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Option picker (radio pills)                                         */
/* ------------------------------------------------------------------ */

export function OptionGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-2 text-xs font-semibold tracking-wider text-sidebar-label uppercase">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label
            key={o.value}
            title={o.hint}
            className={cn(
              "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-4 has-focus-visible:ring-primary/20",
              value === o.value
                ? "border-primary bg-primary-soft text-primary"
                : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={label}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
