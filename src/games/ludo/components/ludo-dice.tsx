"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { COLOR_STYLE } from "../engine/ludo-board";
import type { LudoColor } from "../engine/ludo-types";

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/**
 * Smooth rounded 3D-styled tumbling dice. Fires onRollingChange while tumbling
 * so token highlights wait cleanly until the die lands on its rolled number.
 */
export function AnimatedDice({
  value,
  rollTrigger,
  activeColor,
  canRoll,
  disabled,
  onRoll,
  onRollingChange,
}: {
  value: number | null;
  rollTrigger: number | string | null;
  activeColor: LudoColor;
  canRoll: boolean;
  disabled: boolean;
  onRoll: () => void;
  onRollingChange?: (rolling: boolean) => void;
}) {
  const [tumbling, setTumbling] = useState(false);
  const [landedKey, setLandedKey] = useState(0);
  const [displayFace, setDisplayFace] = useState<number>(value ?? 1);
  const lastTriggerRef = useRef<number | string | null>(rollTrigger);

  useEffect(() => {
    onRollingChange?.(tumbling);
  }, [tumbling, onRollingChange]);

  useEffect(() => {
    if (value === null) {
      const id = requestAnimationFrame(() => setDisplayFace(1));
      lastTriggerRef.current = rollTrigger;
      return () => cancelAnimationFrame(id);
    }

    if (rollTrigger === null || rollTrigger === lastTriggerRef.current) {
      lastTriggerRef.current = rollTrigger;
      const id = requestAnimationFrame(() => setDisplayFace(value));
      return () => cancelAnimationFrame(id);
    }

    lastTriggerRef.current = rollTrigger;
    const raf = requestAnimationFrame(() => setTumbling(true));

    const cycle = setInterval(() => {
      setDisplayFace((prev) => (prev % 6) + 1);
    }, 75);

    const stop = setTimeout(() => {
      clearInterval(cycle);
      setTumbling(false);
      setDisplayFace(value);
      setLandedKey((k) => k + 1);
    }, 480);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(cycle);
      clearTimeout(stop);
    };
  }, [value, rollTrigger]);

  const dots = PIPS[displayFace] ?? [4];
  const tone = COLOR_STYLE[activeColor];

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onRoll}
      aria-label="Roll dice"
      className={cn(
        "group relative flex flex-col items-center justify-center rounded-3xl p-1.5 transition-transform outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
        !disabled && canRoll
          ? "cursor-pointer hover:scale-105 active:scale-95"
          : "cursor-default opacity-90",
      )}
    >
      {/* Rounded 3D glossy squircle die */}
      <div
        key={tumbling ? "rolling" : `settled-${landedKey}`}
        style={{
          borderRadius: "24px",
          background: "linear-gradient(145deg, #ffffff 0%, #f1f5f9 60%, #e2e8f0 100%)",
          boxShadow:
            !disabled && canRoll
              ? `0 10px 24px -6px ${tone.fill}70, inset 0 2px 4px rgba(255,255,255,0.95), inset 0 -5px 10px rgba(15,23,42,0.12)`
              : "0 8px 18px -6px rgba(15,23,42,0.22), inset 0 2px 4px rgba(255,255,255,0.95), inset 0 -5px 10px rgba(15,23,42,0.1)",
          borderColor: !disabled && canRoll ? tone.fill : "#cbd5e1",
        }}
        className={cn(
          "relative grid size-[74px] grid-cols-3 grid-rows-3 gap-1.5 border-2 p-3",
          tumbling ? "ludo-dice-tumble" : landedKey > 0 ? "ludo-dice-land" : "",
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2.5 top-1.5 h-2.5 rounded-full bg-white/80 blur-[1px]"
        />
        {Array.from({ length: 9 }, (_, i) => {
          const active = dots.includes(i);
          const isSingleOne = displayFace === 1 && i === 4;
          return (
            <span
              key={i}
              style={
                active
                  ? {
                      boxShadow: "inset 0 1.5px 2px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.8)",
                    }
                  : undefined
              }
              className={cn(
                "m-auto rounded-full transition-all duration-100",
                isSingleOne ? "size-4 bg-rose-600" : "size-2.5 bg-slate-900",
                active ? "scale-100 opacity-100" : "scale-50 opacity-0",
              )}
            />
          );
        })}
      </div>

      <span
        aria-hidden
        className={cn(
          "mt-1.5 h-1.5 w-11 rounded-full bg-slate-900/25 blur-[2px] transition-all",
          tumbling && "ludo-dice-shadow-anim",
        )}
      />
    </button>
  );
}
