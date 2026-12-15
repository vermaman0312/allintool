import { ArrowUpRight } from "lucide-react";
import type { Promotion } from "@/lib/promotions";
import { toneGradient } from "@/lib/tones";
import { cn } from "@/lib/utils";

/** A native "Sponsored" banner that sits between content on the home page. */
export function AdSlot({ ad, className }: { ad: Promotion; className?: string }) {
  return (
    <aside
      aria-label="Advertisement"
      className={cn(
        "relative isolate overflow-hidden rounded-3xl border border-sidebar-border bg-linear-to-r from-primary-soft via-sidebar to-sidebar p-5 sm:p-6",
        className,
      )}
    >
      {/* Diagonal stripes, a classic "ad space" look */}
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 -z-10 w-2/3 bg-[repeating-linear-gradient(135deg,var(--primary)_0_2px,transparent_2px_16px)] opacity-[0.08] mask-l-from-20%"
      />
      <span className="absolute top-3 right-3 rounded-md border border-sidebar-border bg-sidebar px-1.5 py-px text-[10px] font-semibold tracking-widest text-sidebar-label uppercase">
        Ad
      </span>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <span
          aria-hidden
          className={cn(
            "flex size-14 shrink-0 -rotate-6 items-center justify-center rounded-2xl bg-linear-135 text-white shadow-lg shadow-primary/25",
            toneGradient[ad.tone],
          )}
        >
          <ad.icon className="size-7" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1 pr-8 sm:pr-0">
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase">Sponsored</p>
          <h3 className="mt-0.5 text-lg font-semibold text-sidebar-fg-strong">{ad.title}</h3>
          <p className="mt-0.5 text-sm text-sidebar-fg">{ad.text}</p>
        </div>
        <a
          href={ad.href}
          target={ad.external ? "_blank" : undefined}
          rel={ad.external ? "noopener noreferrer sponsored" : undefined}
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border-2 border-primary px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-fg sm:mr-6 sm:self-center"
        >
          {ad.cta}
          <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </div>
    </aside>
  );
}
