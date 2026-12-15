import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Category, GameRound, Player } from "../../shared/types";
import { PlayerAvatar } from "../common/ui";
import { PointsPill } from "./paper-sheet";

const stickyCell = "sticky left-0 z-10 bg-sidebar";

/** Round scoreboard (spec §8): category points, round total, game total. */
export function RoundScoreTable({
  round,
  players,
  categories,
  me,
  winners,
}: {
  round: GameRound;
  players: Player[];
  categories: Category[];
  me: string;
  winners: string[];
}) {
  const rows = players
    .filter((p) => round.participantIds.includes(p.playerId))
    .map((p) => ({ player: p, score: round.playerScores?.find((s) => s.playerId === p.playerId) }))
    .sort((a, b) => (b.score?.totalScore ?? 0) - (a.score?.totalScore ?? 0));

  return (
    <div className="scrollbar-hairline overflow-x-auto rounded-2xl border border-sidebar-border bg-sidebar">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr className="border-b border-sidebar-border text-left text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
            <th scope="col" className={cn(stickyCell, "px-4 py-3")}>
              Player
            </th>
            {categories.map((c) => (
              <th key={c.id} scope="col" className="px-3 py-3 text-center whitespace-nowrap">
                {c.name}
              </th>
            ))}
            <th scope="col" className="px-3 py-3 text-right">
              Round
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Game
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player, score }) => (
            <tr
              key={player.playerId}
              className="border-b border-sidebar-border last:border-0"
            >
              <th scope="row" className={cn(stickyCell, "px-4 py-2.5 text-left font-normal")}>
                <span className="flex max-w-44 items-center gap-2">
                  <PlayerAvatar name={player.playerName} id={player.playerId} size="sm" />
                  <span className={cn("truncate font-medium", player.playerId === me ? "text-primary" : "text-sidebar-fg-strong")}>
                    {player.playerName}
                  </span>
                  {winners.includes(player.playerId) && (
                    <Crown className="size-3.5 shrink-0 text-primary" aria-label="Round winner" />
                  )}
                </span>
              </th>
              {categories.map((c) => (
                <td key={c.id} className="px-3 py-2.5 text-center">
                  <PointsPill score={score?.categoryScores[c.id]} />
                </td>
              ))}
              <td className="px-3 py-2.5 text-right text-base font-semibold text-sidebar-fg-strong tabular-nums">
                {score?.totalScore ?? 0}
              </td>
              <td className="px-4 py-2.5 text-right text-sidebar-fg tabular-nums">{player.totalScore}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
