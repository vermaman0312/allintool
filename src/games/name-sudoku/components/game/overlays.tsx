"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, CircleCheck, Info, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { REACTIONS } from "../../shared/constants";
import { useGameStore } from "../../store/game-store";
import { sendReaction } from "../../hooks/use-peer-mesh";
import { LetterTile } from "../common/ui";

/** Full-screen cue when a round starts (letter reveal) or is stopped. */
export function RoundCueOverlay() {
  const cue = useGameStore((s) => s.cue);
  const clearCue = useGameStore((s) => s.clearCue);

  useEffect(() => {
    if (!cue) return;
    const t = setTimeout(clearCue, cue.kind === "start" ? 2000 : 1700);
    return () => clearTimeout(t);
  }, [cue, clearCue]);

  return (
    <AnimatePresence>
      {cue && (
        <motion.div
          key={cue.key}
          role="alert"
          onClick={clearCue}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-5 bg-canvas/85 px-6 text-center font-sans backdrop-blur-md"
        >
          {cue.kind === "start" ? (
            <>
              <motion.p
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="text-sm font-medium tracking-widest text-sidebar-fg uppercase"
              >
                Round {cue.roundNumber}
              </motion.p>
              <motion.div
                initial={{ scale: 0.3, rotate: -200, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 220, damping: 16 }}
              >
                <LetterTile letter={cue.alphabet} size="xl" />
              </motion.div>
              <motion.p
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.35 }}
                className="text-lg text-sidebar-fg-strong sm:text-xl"
              >
                Every answer starts with <strong>{cue.alphabet}</strong>. Go!
              </motion.p>
            </>
          ) : (
            <>
              <motion.p
                initial={{ scale: 2.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
                className="text-7xl font-bold tracking-tight text-stop sm:text-9xl"
              >
                STOP!
              </motion.p>
              <motion.p
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-lg text-sidebar-fg-strong sm:text-xl"
              >
                {cue.byName} stopped round {cue.roundNumber}. Answers are locked.
              </motion.p>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Short toasts (player joined, left, …). */
export function Notices() {
  const notices = useGameStore((s) => s.notices);
  const icons = { info: Info, success: CircleCheck, warn: CircleAlert };
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 sm:top-5 sm:right-5 sm:left-auto sm:items-end"
    >
      <AnimatePresence initial={false}>
        {notices.map((n) => {
          const Icon = icons[n.tone];
          return (
            <motion.div
              key={n.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex max-w-full items-center gap-2 rounded-full border border-sidebar-border bg-sidebar px-4 py-2 font-sans text-sm text-sidebar-fg-strong shadow-lg"
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  n.tone === "success" && "text-success",
                  n.tone === "warn" && "text-warn",
                  n.tone === "info" && "text-primary",
                )}
                aria-hidden
              />
              <span className="truncate">{n.text}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ConnectionBanner() {
  const connection = useGameStore((s) => s.connection);
  if (connection !== "reconnecting") return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 rounded-xl bg-warn-soft px-4 py-2.5 text-sm font-medium text-warn"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      Connection lost — reconnecting. Your seat and answers are kept.
    </div>
  );
}

/** Emoji reactions that float up the screen. */
export function ReactionLayer() {
  const reactions = useGameStore((s) => s.reactions);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      <AnimatePresence>
        {reactions.map((r) => (
          <motion.div
            key={r.id}
            initial={{ y: 0, opacity: 0, scale: 0.6 }}
            animate={{ y: "-55vh", opacity: [0, 1, 1, 0], scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.4, ease: "easeOut" }}
            style={{ left: `${r.x * 100}%` }}
            className="absolute bottom-24 flex -translate-x-1/2 flex-col items-center"
          >
            <span className="text-4xl sm:text-5xl">{r.emoji}</span>
            <span className="rounded-full bg-sidebar/90 px-2 py-0.5 font-sans text-[11px] font-medium text-sidebar-fg-strong shadow">
              {r.name}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ReactionBar({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)} aria-label="Send a reaction">
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => sendReaction(emoji)}
          aria-label={`React ${emoji}`}
          className="flex size-10 items-center justify-center rounded-full text-xl transition-transform outline-none hover:scale-110 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-95"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
