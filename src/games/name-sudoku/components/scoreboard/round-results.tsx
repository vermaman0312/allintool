"use client";

import { useState } from "react";
import { Tabs } from "radix-ui";
import { ArrowRight, Hand, LogOut, Play, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { roundWinners } from "../../shared/scoring";
import { getRoundPicker } from "../../shared/turn";
import type { AnswerOverrideValue, GameRound, RoomSnapshot } from "../../shared/types";
import { api } from "../../services/socket/socket-client";
import { LetterPickerDialog } from "../game/letter-picker";
import { ReactionBar } from "../game/overlays";
import { RoundTracker } from "../game/round-tracker";
import { Button, Card, ErrorBanner, LetterTile } from "../common/ui";
import { PaperSheetGrid } from "./paper-sheet";
import { RoundScoreTable } from "./score-table";

function names(ids: string[], snapshot: RoomSnapshot) {
  const list = ids.map((id) => snapshot.room.players.find((p) => p.playerId === id)?.playerName ?? "?");
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

const tabClass =
  "flex h-9 flex-1 items-center justify-center rounded-full px-4 text-sm font-medium text-sidebar-fg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-fg-strong data-[state=active]:shadow-sm sm:flex-none";

/** Answer reveal + round scoreboard (spec §6 step 4, §8). */
export function RoundResults({
  snapshot,
  round,
  leaving = false,
  onShowFinal,
  onLeave,
}: {
  snapshot: RoomSnapshot;
  round: GameRound;
  leaving?: boolean;
  onShowFinal: () => Promise<string | null> | void;
  onLeave: () => void;
}) {
  const { room, me } = snapshot;
  const isHost = room.hostPlayerId === me;
  const isLast = round.roundNumber >= room.totalRounds;
  const nextRoundNumber = round.roundNumber + 1;
  const nextPicker = room.letterMode === "turn" ? getRoundPicker(room.players, nextRoundNumber) : null;
  const isMyTurnToPick = room.letterMode === "turn" && nextPicker?.playerId === me;
  const winners = roundWinners(round.playerScores ?? []);
  const best = round.playerScores?.find((s) => s.playerId === winners[0])?.totalScore ?? 0;
  const stopper = room.players.find((p) => p.playerId === round.stoppedByPlayerId);
  const duration = round.stoppedAt ? Math.round((round.stoppedAt - round.startedAt) / 1000) : 0;

  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [openingFinal, setOpeningFinal] = useState(false);
  const [correctingKey, setCorrectingKey] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  async function next(letter?: string) {
    setStarting(true);
    setError(null);
    const res = await api.nextRound({ letter });
    setStarting(false);
    setPickerOpen(false);
    if (!res.ok) setError(res.error);
  }

  async function openFinal() {
    setOpeningFinal(true);
    setError(null);
    const err = await onShowFinal();
    setOpeningFinal(false);
    if (err) setError(err);
  }

  async function correct(playerId: string, categoryId: string, valid: AnswerOverrideValue | null) {
    const key = `${playerId}:${categoryId}`;
    setCorrectingKey(key);
    setError(null);
    const res = await api.overrideAnswer({ roundId: round.roundId, playerId, categoryId, valid });
    setCorrectingKey(null);
    if (!res.ok) setError(res.error);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-24 sm:gap-5 md:pb-0">
      {/* Summary */}
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <LetterTile letter={round.alphabet} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
              Round {round.roundNumber} of {room.totalRounds} completed
            </p>
            <h2 className="text-xl font-semibold text-sidebar-fg-strong sm:text-2xl">
              Letter {round.alphabet}
            </h2>
            {stopper && (
              <p className="flex items-center gap-1.5 text-sm text-sidebar-fg">
                <Hand className="size-3.5 text-stop" aria-hidden />
                {stopper.playerId === me ? "You" : stopper.playerName} pressed STOP after{" "}
                {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, "0")}
              </p>
            )}
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-3 rounded-xl px-4 py-3",
            winners.length ? "bg-primary-soft" : "bg-sidebar-accent",
          )}
        >
          <Trophy className={cn("size-6 shrink-0", winners.length ? "text-primary" : "text-sidebar-fg")} aria-hidden />
          <p className="text-sm text-sidebar-fg-strong sm:text-base">
            {winners.length === 0 ? (
              "Nobody scored this round."
            ) : winners.length === 1 ? (
              <>
                <strong>{names(winners, snapshot)}</strong> wins this round with <strong>{best}</strong> points.
              </>
            ) : (
              <>
                <strong>{names(winners, snapshot)}</strong> tie this round with <strong>{best}</strong> points each.
              </>
            )}
          </p>
        </div>

        <RoundTracker room={room} />
      </Card>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Tabs.Root defaultValue="sheets" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs.List aria-label="Round results" className="flex w-full gap-1 rounded-full bg-sidebar-accent p-1 sm:w-auto">
            <Tabs.Trigger value="sheets" className={tabClass}>
              Answer sheets
            </Tabs.Trigger>
            <Tabs.Trigger value="scores" className={tabClass}>
              Scoreboard
            </Tabs.Trigger>
          </Tabs.List>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-sidebar-fg">
            <span><span className="font-semibold text-success">10</span> unique</span>
            <span><span className="font-semibold text-warn">5</span> shared</span>
            <span><span className="font-semibold text-danger">0</span> invalid / empty</span>
          </p>
        </div>

        <Tabs.Content value="sheets" className="outline-none">
          <p className="mb-3 text-[13px] text-sidebar-fg">
            Tap any score to correct a disputed answer — everyone&apos;s scores update instantly.
          </p>
          <PaperSheetGrid
            round={round}
            players={room.players}
            categories={room.categories}
            me={me}
            winners={winners}
            canCorrect
            correctingKey={correctingKey}
            onCorrect={correct}
          />
        </Tabs.Content>
        <Tabs.Content value="scores" className="outline-none">
          <RoundScoreTable
            round={round}
            players={room.players}
            categories={room.categories}
            me={me}
            winners={winners}
          />
        </Tabs.Content>
      </Tabs.Root>

      <Card className="flex items-center justify-center p-2 sm:p-3">
        <ReactionBar />
      </Card>

      {/* Next step — sticky on phones */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex items-center gap-3">
          <Button variant="ghost" loading={leaving} onClick={onLeave} className="shrink-0">
            {!leaving && <LogOut className="size-4" aria-hidden />}
            <span className="hidden min-[400px]:inline">{leaving ? "Leaving…" : "Leave"}</span>
          </Button>
          <div className="flex-1" />
          {isLast ? (
            <Button
              size="lg"
              loading={openingFinal}
              disabled={leaving}
              onClick={openFinal}
              className="min-w-0 flex-1 sm:flex-none"
            >
              {!openingFinal && <Trophy className="size-5" aria-hidden />}
              {openingFinal ? "Opening final results…" : "See final results"}
            </Button>
          ) : room.letterMode === "turn" ? (
            isMyTurnToPick ? (
              <Button
                size="lg"
                loading={starting}
                disabled={leaving}
                className="min-w-0 flex-1 sm:flex-none"
                onClick={() => setPickerOpen(true)}
              >
                {!starting && <Play className="size-5" aria-hidden />}
                {starting ? "Starting…" : `Pick letter for round ${nextRoundNumber}`}
                {!starting && <ArrowRight className="size-4" aria-hidden />}
              </Button>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <p className="text-right text-sm text-sidebar-fg">
                  Waiting for <strong className="text-sidebar-fg-strong">{nextPicker?.playerName ?? "next player"}</strong>{" "}
                  to pick the letter for round {nextRoundNumber}…
                </p>
                {isHost && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={starting}
                    disabled={leaving}
                    onClick={() => setPickerOpen(true)}
                  >
                    {starting ? "Starting…" : "Pick as host"}
                  </Button>
                )}
              </div>
            )
          ) : isHost ? (
            <Button
              size="lg"
              loading={starting}
              disabled={leaving}
              className="min-w-0 flex-1 sm:flex-none"
              onClick={() => (room.letterMode === "manual" ? setPickerOpen(true) : next())}
            >
              {!starting && <Play className="size-5" aria-hidden />}
              {starting ? "Starting…" : `Start round ${nextRoundNumber}`}
              {!starting && <ArrowRight className="size-4" aria-hidden />}
            </Button>
          ) : (
            <p className="text-right text-sm text-sidebar-fg">Waiting for the host to start round {nextRoundNumber}…</p>
          )}
        </div>
      </div>

      <LetterPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        used={room.rounds.map((r) => r.alphabet)}
        title={
          isMyTurnToPick
            ? `Your turn · Letter for round ${nextRoundNumber}`
            : `Letter for round ${nextRoundNumber}`
        }
        onPick={next}
        busy={starting}
      />
    </div>
  );
}
