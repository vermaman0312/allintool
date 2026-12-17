"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { LogOut, Medal, Plus, RotateCcw, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { rankPlayers, roundWinners } from "../../shared/scoring";
import type { GameRoom } from "../../shared/types";
import { Button, Card, ErrorBanner, PlayerAvatar, SectionTitle } from "../common/ui";
import { Confetti } from "./confetti";
import { PaperSheetGrid } from "./paper-sheet";

const MEDALS = [
  { label: "1st", color: "#e0a100", height: "sm:h-40" },
  { label: "2nd", color: "#8c96a8", height: "sm:h-32" },
  { label: "3rd", color: "#b8723a", height: "sm:h-24" },
];

function ordinal(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/**
 * Final scoreboard (spec §10). Used live at the end of a game and read-only
 * from game history.
 */
export function FinalResults({
  room,
  me,
  live,
  isHost = false,
  leaving = false,
  onPlayAgain,
  onLeave,
}: {
  room: GameRoom;
  me: string;
  live: boolean;
  isHost?: boolean;
  leaving?: boolean;
  onPlayAgain?: () => Promise<string | null>;
  onLeave?: (to?: string) => void;
}) {
  const ranked = rankPlayers(room);
  const top = ranked[0];
  const champions = ranked.filter((r) => r.rank === 1 && r.total > 0);
  const podium = [1, 2, 3]
    .map((rank) => ({ rank, players: ranked.filter((r) => r.rank === rank) }))
    .filter((g) => g.players.length > 0);
  const scoredRounds = room.rounds.filter((r) => r.playerScores);
  const [reviewIndex, setReviewIndex] = useState(scoredRounds.length - 1);
  const reviewRound = scoredRounds[reviewIndex];
  const [busy, setBusy] = useState(false);
  const [leavingAction, setLeavingAction] = useState<"leave" | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const meRow = ranked.find((r) => r.playerId === me);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 sm:gap-5">
      {live && champions.length > 0 && <Confetti />}

      {/* Winner */}
      <section className="relative overflow-hidden rounded-3xl bg-app-canvas px-5 py-8 text-center sm:px-8 sm:py-10">
        <motion.div
          initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="mx-auto mb-4 flex size-20 items-center justify-center rounded-full bg-primary text-primary-fg shadow-xl shadow-primary/30 sm:size-24"
        >
          <Trophy className="size-10 sm:size-12" aria-hidden />
        </motion.div>
        <p className="text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
          {room.gameName} · Final results
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-sidebar-fg-strong sm:text-4xl">
          {champions.length === 0
            ? "No winner this time"
            : champions.length === 1
              ? `${champions[0].playerId === me ? "You win" : `${champions[0].playerName} wins`}!`
              : `It's a tie between ${champions.map((c) => c.playerName).join(" & ")}!`}
        </h2>
        {top && (
          <p className="mt-2 text-sidebar-fg">
            {top.total} points over {scoredRounds.length} {scoredRounds.length === 1 ? "round" : "rounds"}
            {meRow && meRow.playerId !== top.playerId && ` · You finished ${ordinal(meRow.rank)} with ${meRow.total}`}
          </p>
        )}

        {/* Podium */}
        <ol className="mx-auto mt-8 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-3 sm:items-end sm:gap-3">
          {podium.map((g) => {
            const medal = MEDALS[g.rank - 1];
            // Desktop order: 2nd, 1st, 3rd.
            const order = g.rank === 1 ? "sm:order-2" : g.rank === 2 ? "sm:order-1" : "sm:order-3";
            return (
              <motion.li
                key={g.rank}
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.15 * (4 - g.rank) }}
                className={cn("flex flex-col items-center", order)}
              >
                <div className="mb-2 flex flex-wrap justify-center gap-1">
                  {g.players.slice(0, 3).map((p) => (
                    <PlayerAvatar key={p.playerId} name={p.playerName} id={p.playerId} size={g.rank === 1 ? "lg" : "md"} />
                  ))}
                </div>
                <p className="max-w-full truncate px-2 text-sm font-medium text-sidebar-fg-strong">
                  {g.players.map((p) => p.playerName).join(", ")}
                </p>
                <div
                  className={cn(
                    "mt-2 flex w-full flex-row items-center justify-between gap-2 rounded-xl border border-sidebar-border bg-sidebar px-4 py-3 sm:flex-col sm:justify-start sm:rounded-b-none sm:pt-4",
                    medal.height,
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: medal.color }}>
                    <Medal className="size-5" aria-hidden />
                    {medal.label}
                  </span>
                  <span className="text-xl font-semibold text-sidebar-fg-strong tabular-nums">
                    {g.players[0].total}
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </section>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {live && (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-sidebar-fg">
            {isHost
              ? "Play again with the same room, players and categories, or start fresh."
              : "The host can start a new game in this room, or you can head out."}
          </p>
          <div className="flex flex-col gap-2 min-[420px]:flex-row">
            <Button
              variant="ghost"
              loading={leavingAction === "leave" || (leaving && leavingAction !== "new")}
              disabled={busy || leaving || leavingAction !== null}
              onClick={() => {
                setLeavingAction("leave");
                onLeave?.();
              }}
            >
              {leavingAction !== "leave" && !(leaving && leavingAction !== "new") && (
                <LogOut className="size-4" aria-hidden />
              )}
              {leavingAction === "leave" || (leaving && leavingAction !== "new") ? "Leaving…" : "Leave"}
            </Button>
            <Button
              variant="outline"
              loading={leavingAction === "new"}
              disabled={busy || leaving || leavingAction !== null}
              onClick={() => {
                setLeavingAction("new");
                onLeave?.("/games/name-sudoku/create");
              }}
            >
              {leavingAction !== "new" && <Plus className="size-4" aria-hidden />}
              {leavingAction === "new" ? "Opening…" : "New game"}
            </Button>
            {isHost && (
              <Button
                loading={busy}
                disabled={leaving || leavingAction !== null}
                onClick={async () => {
                  setBusy(true);
                  setError((await onPlayAgain?.()) ?? null);
                  setBusy(false);
                }}
              >
                {!busy && <RotateCcw className="size-4" aria-hidden />}
                {busy ? "Starting…" : "Play again"}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Full scoreboard */}
      <section>
        <SectionTitle>Scoreboard</SectionTitle>
        <div className="scrollbar-themed overflow-x-auto rounded-2xl border border-sidebar-border bg-sidebar">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-sidebar-border text-left text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
                <th scope="col" className="px-4 py-3">Rank</th>
                <th scope="col" className="sticky left-0 z-10 bg-sidebar px-3 py-3">Player</th>
                {scoredRounds.map((r) => (
                  <th key={r.roundId} scope="col" className="px-3 py-3 text-center">
                    R{r.roundNumber} <span className="text-primary">{r.alphabet}</span>
                  </th>
                ))}
                <th scope="col" className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((row) => (
                <tr
                  key={row.playerId}
                  className="border-b border-sidebar-border last:border-0"
                >
                  <td className="px-4 py-2.5 font-semibold text-sidebar-fg-strong tabular-nums">
                    {row.rank <= 3 ? (
                      <span className="flex items-center gap-1" style={{ color: MEDALS[row.rank - 1].color }}>
                        <Medal className="size-4" aria-hidden />
                        {row.rank}
                      </span>
                    ) : (
                      row.rank
                    )}
                  </td>
                  <th scope="row" className="sticky left-0 z-10 bg-sidebar px-3 py-2.5 text-left font-normal">
                    <span className="flex max-w-44 items-center gap-2">
                      <PlayerAvatar name={row.playerName} id={row.playerId} size="sm" />
                      <span className={cn("truncate font-medium", row.playerId === me ? "text-primary" : "text-sidebar-fg-strong")}>
                        {row.playerName}
                        {row.playerId === me && <span className="font-normal text-sidebar-fg"> (You)</span>}
                      </span>
                    </span>
                  </th>
                  {row.roundTotals.map((t, i) => (
                    <td key={i} className="px-3 py-2.5 text-center text-sidebar-fg tabular-nums">
                      {t}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right text-base font-semibold text-sidebar-fg-strong tabular-nums">
                    {row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ranked.some((r, i) => i > 0 && r.rank === ranked[i - 1].rank) && (
          <p className="mt-2 text-[13px] text-sidebar-fg">Players with equal totals share a rank.</p>
        )}
      </section>

      {/* Review answers */}
      {reviewRound && (
        <section>
          <SectionTitle>Review answers</SectionTitle>
          <div role="tablist" aria-label="Round" className="scrollbar-none mb-4 flex gap-1.5 overflow-x-auto pb-1">
            {scoredRounds.map((r, i) => (
              <button
                key={r.roundId}
                type="button"
                role="tab"
                aria-selected={i === reviewIndex}
                onClick={() => setReviewIndex(i)}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  i === reviewIndex
                    ? "border-primary bg-primary text-primary-fg"
                    : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong",
                )}
              >
                Round {r.roundNumber} · {r.alphabet}
              </button>
            ))}
          </div>
          <PaperSheetGrid
            round={reviewRound}
            players={room.players}
            categories={room.categories}
            me={me}
            winners={roundWinners(reviewRound.playerScores ?? [])}
            canCorrect={false}
          />
        </section>
      )}
    </div>
  );
}
