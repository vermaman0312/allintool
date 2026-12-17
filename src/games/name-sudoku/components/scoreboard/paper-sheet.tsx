"use client";

import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown, Crown, LoaderCircle, Percent, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { overrideKey } from "../../shared/scoring";
import type { AnswerOverrideValue, AnswerVerdict, Category, CategoryScore, GameRound, Player } from "../../shared/types";
import { PlayerAvatar } from "../common/ui";

export const verdictLabel: Record<AnswerVerdict, string> = {
  unique: "Unique",
  duplicate: "Shared",
  empty: "Empty",
  invalid: "Invalid",
};

export function PointsPill({ score, className }: { score?: CategoryScore; className?: string }) {
  const verdict = score?.verdict ?? "empty";
  return (
    <span
      title={verdictLabel[verdict]}
      className={cn(
        "inline-flex h-7 min-w-9 shrink-0 items-center justify-center rounded-full px-2 text-[13px] font-semibold tabular-nums",
        verdict === "unique" && "bg-success-soft text-success",
        verdict === "duplicate" && "bg-warn-soft text-warn",
        verdict === "invalid" && "bg-danger-soft text-danger",
        verdict === "empty" && "bg-sidebar-accent text-sidebar-label",
        className,
      )}
    >
      {score?.points ?? 0}
    </span>
  );
}

/** One player's paper sheet for a finished round (spec §6 step 4). */
export function PaperSheet({
  player,
  round,
  categories,
  isMe,
  isWinner,
  canCorrect,
  correctingCategoryId,
  onCorrect,
}: {
  player: Player;
  round: GameRound;
  categories: Category[];
  isMe: boolean;
  isWinner: boolean;
  canCorrect: boolean;
  correctingCategoryId?: string | null;
  onCorrect?: (categoryId: string, valid: AnswerOverrideValue | null) => void;
}) {
  const sheet = round.playerAnswers?.[player.playerId] ?? {};
  const score = round.playerScores?.find((s) => s.playerId === player.playerId);

  return (
    <article
      aria-label={`${player.playerName}'s answers`}
      className={cn(
        "flex flex-col rounded-2xl border bg-sidebar shadow-sm",
        isWinner ? "border-primary ring-2 ring-primary/20" : "border-sidebar-border",
      )}
    >
      <header className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-3">
        <PlayerAvatar name={player.playerName} id={player.playerId} size="sm" />
        <p className="min-w-0 flex-1 truncate font-medium text-sidebar-fg-strong">
          {player.playerName}
          {isMe && <span className="font-normal text-sidebar-fg"> (You)</span>}
        </p>
        {isWinner && <Crown className="size-4 shrink-0 text-primary" aria-label="Round winner" />}
        <span className="shrink-0 text-lg font-semibold text-sidebar-fg-strong tabular-nums">
          {score?.totalScore ?? 0}
        </span>
      </header>
      <ul className="divide-y divide-dashed divide-sidebar-border px-4">
        {categories.map((c) => {
          const answer = sheet[c.id] ?? "";
          const cat = score?.categoryScores[c.id];
          const overridden = round.overrides[overrideKey(player.playerId, c.id)];
          return (
            <li key={c.id} className="flex min-h-12 items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
                  {c.name}
                </p>
                <p
                  className={cn(
                    "truncate text-[15px]",
                    answer ? "text-sidebar-fg-strong" : "text-sidebar-label italic",
                    cat?.verdict === "invalid" && "line-through decoration-danger/60",
                  )}
                  title={answer || undefined}
                >
                  {answer || "No answer"}
                </p>
              </div>
              {canCorrect && answer ? (
                <DropdownMenu.Root modal={false}>
                  <DropdownMenu.Trigger
                    aria-label={`Correct ${player.playerName}'s ${c.name} answer (${cat?.points ?? 0} points)`}
                    className="flex items-center gap-0.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <PointsPill score={cat} className={overridden !== undefined ? "ring-2 ring-primary/40" : undefined} />
                    {correctingCategoryId === c.id ? (
                      <LoaderCircle className="size-3.5 animate-spin text-primary" aria-hidden />
                    ) : (
                      <ChevronDown className="size-3.5 text-sidebar-fg" aria-hidden />
                    )}
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={6}
                      collisionPadding={12}
                      className="z-50 min-w-52 rounded-xl border border-sidebar-border bg-sidebar p-1.5 font-sans text-[13px] shadow-xl animate-in fade-in-0 zoom-in-95"
                    >
                      <DropdownMenu.Label className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
                        Score correction
                      </DropdownMenu.Label>
                      {(
                        [
                          { valid: true, label: "Count as valid", icon: Check },
                          { valid: "duplicate", label: "50/50 split (5)", icon: Percent },
                          { valid: false, label: "Mark as invalid (0)", icon: X },
                          { valid: null, label: "Use automatic check", icon: RotateCcw },
                        ] as const
                      ).map(({ valid, label, icon: Icon }) => (
                        <DropdownMenu.Item
                          key={String(valid)}
                          onSelect={() => onCorrect?.(c.id, valid)}
                          className={cn(
                            "flex h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sidebar-fg outline-none select-none data-highlighted:bg-sidebar-accent data-highlighted:text-sidebar-fg-strong",
                            (overridden ?? null) === valid && "font-medium text-primary",
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                          {label}
                        </DropdownMenu.Item>
                      ))}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              ) : (
                <PointsPill score={cat} />
              )}
            </li>
          );
        })}
      </ul>
    </article>
  );
}

/** All players' sheets for a round, yours first. */
export function PaperSheetGrid({
  round,
  players,
  categories,
  me,
  winners,
  canCorrect,
  correctingKey,
  onCorrect,
}: {
  round: GameRound;
  players: Player[];
  categories: Category[];
  me: string;
  winners: string[];
  canCorrect: boolean;
  correctingKey?: string | null;
  onCorrect?: (playerId: string, categoryId: string, valid: AnswerOverrideValue | null) => void;
}) {
  const ordered = players
    .filter((p) => round.participantIds.includes(p.playerId))
    .sort((a, b) => (a.playerId === me ? -1 : b.playerId === me ? 1 : 0));
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {ordered.map((p) => (
        <PaperSheet
          key={p.playerId}
          player={p}
          round={round}
          categories={categories}
          isMe={p.playerId === me}
          isWinner={winners.includes(p.playerId)}
          canCorrect={canCorrect}
          correctingCategoryId={
            correctingKey?.startsWith(`${p.playerId}:`)
              ? correctingKey.slice(p.playerId.length + 1)
              : null
          }
          onCorrect={(categoryId, valid) => onCorrect?.(p.playerId, categoryId, valid)}
        />
      ))}
    </div>
  );
}
