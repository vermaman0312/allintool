import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GameRoom } from "../../shared/types";

/** Every round's letter and status (spec §9), as a compact strip. */
export function RoundTracker({ room, className }: { room: GameRoom; className?: string }) {
  const items = Array.from({ length: room.totalRounds }, (_, i) => {
    const round = room.rounds[i];
    const status = !round ? "pending" : round.status === "active" ? "active" : "done";
    return { n: i + 1, letter: round?.alphabet, status };
  });

  return (
    <ol
      aria-label="Rounds"
      className={cn("scrollbar-none flex gap-1.5 overflow-x-auto pb-0.5", className)}
    >
      {items.map((r) => (
        <li
          key={r.n}
          aria-label={`Round ${r.n}: ${
            r.status === "pending" ? "pending" : `letter ${r.letter}, ${r.status === "done" ? "completed" : "in progress"}`
          }`}
          className={cn(
            "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium",
            r.status === "done" && "border-transparent bg-success-soft text-success",
            r.status === "active" && "border-primary bg-primary-soft text-primary",
            r.status === "pending" && "border-dashed border-sidebar-border text-sidebar-label",
          )}
        >
          <span>R{r.n}</span>
          {r.letter && <span className="font-semibold">{r.letter}</span>}
          {r.status === "done" && <Check className="size-3.5" aria-hidden />}
          {r.status === "active" && <span className="size-1.5 animate-pulse rounded-full bg-primary" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}
