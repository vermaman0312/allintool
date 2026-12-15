"use client";

import { forwardRef } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/* Button ------------------------------------------------------------ */

const buttonVariants = {
  primary:
    "bg-primary text-primary-fg shadow-md shadow-primary/25 hover:opacity-90 disabled:shadow-none",
  outline:
    "border-2 border-primary text-primary hover:bg-primary-soft",
  soft: "bg-sidebar-accent text-sidebar-fg-strong hover:bg-primary-soft hover:text-primary",
  ghost: "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
  stop: "bg-stop text-stop-fg shadow-lg shadow-stop/30 hover:opacity-90 disabled:shadow-none",
  danger: "text-danger hover:bg-danger-soft",
};

const buttonSizes = {
  sm: "h-8 gap-1.5 px-3 text-[13px]",
  md: "h-10 gap-2 px-5 text-sm",
  lg: "h-12 gap-2 px-6 text-base",
  xl: "h-14 gap-2.5 px-8 text-lg",
  icon: "size-9",
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

/* Card ---------------------------------------------------------------- */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-sidebar-border bg-sidebar p-4 shadow-sm shadow-primary/5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

export function SectionTitle({
  children,
  action,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h3 className="text-base font-semibold text-sidebar-fg-strong sm:text-lg">{children}</h3>
      {action}
    </div>
  );
}

/* Form fields ------------------------------------------------------- */

export const inputClass =
  "h-12 w-full rounded-xl border border-sidebar-border bg-sidebar px-4 text-base text-sidebar-fg-strong outline-none transition-colors placeholder:text-sidebar-label focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60 aria-invalid:border-danger aria-invalid:focus:ring-danger/15";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-sidebar-fg-strong">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-sidebar-fg">{hint}</p>
      ) : null}
    </div>
  );
}

export function ErrorBanner({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      {children}
    </div>
  );
}

/* Misc -------------------------------------------------------------- */

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: "neutral" | "primary" | "success" | "warn" | "danger";
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    neutral: "bg-sidebar-accent text-sidebar-fg",
    primary: "bg-primary-soft text-primary",
    success: "bg-success-soft text-success",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
  };
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const AVATAR_COLORS = ["#2563eb", "#dc2626", "#059669", "#c2410c", "#7c3aed", "#db2777", "#0d9488", "#4f46e5"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function PlayerAvatar({
  name,
  id,
  size = "md",
  className,
}: {
  name: string;
  id: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const sizes = { sm: "size-7 text-[11px]", md: "size-9 text-[13px]", lg: "size-14 text-lg" };
  return (
    <span
      aria-hidden
      style={{ backgroundColor: AVATAR_COLORS[hash(id) % AVATAR_COLORS.length] }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        sizes[size],
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}

export function LetterTile({
  letter,
  size = "md",
  className,
}: {
  letter: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    sm: "size-7 rounded-md text-sm",
    md: "size-12 rounded-xl text-2xl",
    lg: "size-16 rounded-2xl text-4xl sm:size-20 sm:text-5xl",
    xl: "size-32 rounded-3xl text-7xl sm:size-40 sm:text-8xl",
  };
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-primary font-semibold text-primary-fg shadow-lg shadow-primary/30",
        sizes[size],
        className,
      )}
    >
      {letter}
    </span>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-sidebar-fg" role="status">
      <LoaderCircle className="size-7 animate-spin text-primary" aria-hidden />
      <p className="text-sm">{label}</p>
    </div>
  );
}
