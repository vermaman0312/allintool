"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Megaphone, Sparkles, Star } from "lucide-react";
import { carouselPromotions, kindLabel, type Promotion } from "@/lib/promotions";
import { toneGradient } from "@/lib/tones";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;
const SWIPE_PX = 40;

const kindIcon = { new: Sparkles, featured: Star, sponsored: Megaphone } as const;

/**
 * Auto-rotating banner of new tools, featured tools and a sponsored slot.
 * Pauses while hovered or focused, and when the user prefers reduced motion.
 */
export function PromoCarousel() {
  const slides = carouselPromotions;
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reducedMotion = useReducedMotion() ?? false;
  const paused = hovered || focused || reducedMotion;
  const swipeStart = useRef<number | null>(null);

  useEffect(() => {
    if (paused || count < 2) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearTimeout(t);
  }, [index, paused, count]);

  if (count === 0) return null;
  const go = (i: number) => setIndex((i + count) % count);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="What's new"
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <div
        className="touch-pan-y overflow-hidden rounded-3xl shadow-xl shadow-black/5"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") swipeStart.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStart.current === null) return;
          const dx = e.clientX - swipeStart.current;
          swipeStart.current = null;
          if (Math.abs(dx) > SWIPE_PX) go(index + (dx < 0 ? 1 : -1));
        }}
        onPointerCancel={() => (swipeStart.current = null)}
      >
        <div
          aria-live={paused ? "polite" : "off"}
          className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((promo, i) => (
            <Slide key={promo.id} promo={promo} active={i === index} label={`${i + 1} of ${count}`} />
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="pointer-events-none absolute inset-x-6 bottom-5 flex items-center justify-between gap-3 sm:inset-x-8 lg:inset-x-10">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {slides.map((promo, i) => (
              <button
                key={promo.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}: ${promo.title}`}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "relative h-2 overflow-hidden rounded-full bg-white/35 transition-all duration-300 outline-none hover:bg-white/55 focus-visible:ring-2 focus-visible:ring-white",
                  i === index ? "w-8" : "w-2",
                )}
              >
                {i === index && (
                  <span
                    key={`${index}-${paused}`}
                    aria-hidden
                    className={cn(
                      "absolute inset-0 origin-left rounded-full bg-white",
                      !paused && "animate-progress",
                    )}
                    style={{ ["--progress-duration" as string]: `${INTERVAL_MS}ms` }}
                  />
                )}
              </button>
            ))}
          </div>
          <div className="pointer-events-auto flex gap-2">
            <ArrowButton label="Previous slide" onClick={() => go(index - 1)}>
              <ChevronLeft className="size-4" aria-hidden />
            </ArrowButton>
            <ArrowButton label="Next slide" onClick={() => go(index + 1)}>
              <ChevronRight className="size-4" aria-hidden />
            </ArrowButton>
          </div>
        </div>
      )}
    </section>
  );
}

function ArrowButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur transition-colors outline-none hover:bg-white/30 focus-visible:ring-2 focus-visible:ring-white"
    >
      {children}
    </button>
  );
}

function Slide({ promo, active, label }: { promo: Promotion; active: boolean; label: string }) {
  const KindIcon = kindIcon[promo.kind];
  const ctaClass =
    "mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-slate-900 shadow-lg shadow-black/15 transition-transform outline-none hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-white/40";

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={label}
      aria-hidden={!active}
      inert={!active}
      className={cn("relative w-full shrink-0 overflow-hidden bg-linear-135 text-white", toneGradient[promo.tone])}
    >
      {/* Decoration */}
      <div aria-hidden className="absolute inset-0 bg-linear-to-r from-black/30 via-black/10 to-transparent" />
      <div aria-hidden className="absolute -top-24 -right-16 size-80 rounded-full bg-white/10" />
      <div aria-hidden className="absolute right-32 -bottom-28 size-64 rounded-full bg-white/5" />
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(rgb(255_255_255/0.2)_1px,transparent_1px)] mask-l-from-10% bg-size-[18px_18px]"
      />

      <div className="relative flex min-h-[270px] items-center gap-8 px-6 pt-7 pb-16 sm:min-h-[250px] sm:px-8 lg:px-10">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase ring-1 ring-white/25 backdrop-blur">
              <KindIcon className="size-3.5" aria-hidden />
              {kindLabel[promo.kind]}
            </span>
            {promo.context && <span className="text-xs text-white/80">in {promo.context}</span>}
          </div>
          <h3 className="mt-3 max-w-xl text-2xl leading-tight font-semibold text-balance sm:text-3xl">
            {promo.title}
          </h3>
          <p className="mt-2 max-w-lg text-sm text-white/85 sm:text-base">{promo.text}</p>
          {promo.external ? (
            <a href={promo.href} className={ctaClass} target="_blank" rel="noopener noreferrer sponsored">
              {promo.cta}
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          ) : (
            <Link href={promo.href} className={ctaClass}>
              {promo.cta}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>

        <div aria-hidden className="relative hidden shrink-0 sm:block">
          <div className="flex size-28 rotate-6 items-center justify-center rounded-[28px] bg-white/15 shadow-2xl ring-1 ring-white/30 backdrop-blur-md lg:size-36">
            <promo.icon className="size-12 lg:size-16" strokeWidth={1.5} />
          </div>
          {promo.kind === "new" && (
            <span className="absolute -top-3 -left-5 -rotate-12 rounded-full bg-white px-2.5 py-1 text-xs font-bold tracking-wide text-slate-900 shadow-lg">
              NEW!
            </span>
          )}
          {promo.kind === "sponsored" && (
            <span className="absolute -top-3 -left-3 -rotate-12 rounded-md bg-white px-2 py-0.5 text-[10px] font-bold tracking-widest text-slate-900 shadow-lg">
              AD
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
