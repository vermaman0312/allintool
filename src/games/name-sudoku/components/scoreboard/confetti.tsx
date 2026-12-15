"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const COLORS = ["#3b4fd8", "#1fc2a0", "#f5b942", "#e5484d", "#a855f7", "#38bdf8"];

/** One-off confetti burst for the winner celebration. */
export function Confetti({ pieces = 80 }: { pieces?: number }) {
  const reduce = useReducedMotion();
  const [bits] = useState(() =>
    Array.from({ length: pieces }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      drift: (Math.random() - 0.5) * 30,
      delay: Math.random() * 0.6,
      duration: 2.4 + Math.random() * 1.6,
      rotate: Math.random() * 720 - 360,
      size: 6 + Math.random() * 6,
      round: Math.random() > 0.6,
      color: COLORS[i % COLORS.length],
    })),
  );
  if (reduce) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {bits.map((b) => (
        <motion.span
          key={b.id}
          initial={{ y: "-10vh", x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: "110vh", x: `${b.drift}vw`, rotate: b.rotate, opacity: [1, 1, 0.8, 0] }}
          transition={{ duration: b.duration, delay: b.delay, ease: "easeIn" }}
          style={{
            left: `${b.x}%`,
            width: b.size,
            height: b.round ? b.size : b.size * 0.45,
            backgroundColor: b.color,
            borderRadius: b.round ? 9999 : 2,
          }}
          className="absolute top-0"
        />
      ))}
    </div>
  );
}
