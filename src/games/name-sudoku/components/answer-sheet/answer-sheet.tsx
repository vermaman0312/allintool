"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CloudCheck, CloudUpload, Hand, Lock, Timer, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIMITS } from "../../shared/constants";
import { EV } from "../../shared/events";
import { startsWithLetter } from "../../shared/scoring";
import type { AnswerSheet as Sheet, GameRound, RoomSnapshot } from "../../shared/types";
import { api, getSocket } from "../../services/socket/socket-client";
import { getDraft, saveDraft } from "../../services/storage/storage";
import { useGameStore } from "../../store/game-store";
import { RoundTracker } from "../game/round-tracker";
import { Button, Card, ErrorBanner, LetterTile, PlayerAvatar } from "../common/ui";

type SaveState = "saved" | "saving" | "offline";

function Elapsed({ startedAt }: { startedAt: number }) {
  const offset = useGameStore((s) => s.clockOffset);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = Math.max(0, Math.floor((now + offset - startedAt) / 1000));
  return (
    <span className="tabular-nums">
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
    </span>
  );
}

/**
 * Active round (spec §6 step 2–3). Answers stay on this device and the server
 * only; they're sent privately as you type and locked the moment anyone
 * presses STOP.
 */
export function AnswerSheet({ snapshot, round }: { snapshot: RoomSnapshot; round: GameRound }) {
  const { room, me } = snapshot;
  const categories = room.categories;
  const connection = useGameStore((s) => s.connection);
  const playing = round.participantIds.includes(me);

  const [answers, setAnswers] = useState<Sheet>(() => ({
    ...(snapshot.myAnswers ?? {}),
    ...(getDraft(round.roundId) ?? {}),
  }));
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(answers);

  const filled = categories.filter((c) => (answers[c.id] ?? "").trim() !== "").length;
  const complete = filled === categories.length;

  function send(sheet: Sheet) {
    const socket = getSocket();
    if (!socket.connected) {
      setSaveState("offline");
      return;
    }
    setSaveState("saving");
    socket.emit(EV.submitAnswer, { roundId: round.roundId, answers: sheet }, (res) => {
      if (latest.current !== sheet) return; // a newer save is on its way
      setSaveState(res.ok ? "saved" : "offline");
    });
  }

  function change(categoryId: string, value: string) {
    const next = { ...latest.current, [categoryId]: value };
    latest.current = next;
    setAnswers(next);
    saveDraft(round.roundId, next);
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => send(next), 250);
  }

  function flush() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      send(latest.current);
    }
  }

  // After a reconnect, push the latest sheet again.
  useEffect(() => {
    if (connection === "connected" && playing) send(latest.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function stop() {
    if (timer.current) clearTimeout(timer.current);
    setStopping(true);
    setError(null);
    const res = await api.stopRound({ roundId: round.roundId, answers: latest.current });
    setStopping(false);
    if (!res.ok) setError(res.error);
  }

  const others = room.players.filter((p) => round.participantIds.includes(p.playerId) && p.playerId !== me);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {/* Round header */}
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-4">
          <LetterTile letter={round.alphabet} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between gap-2 text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
              <span>
                Round {round.roundNumber} of {room.totalRounds}
              </span>
              <span className="flex items-center gap-1 text-[13px] tracking-normal text-sidebar-fg normal-case" aria-label="Time since the round started">
                <Timer className="size-3.5" aria-hidden />
                <Elapsed startedAt={round.startedAt} />
              </span>
            </p>
            <p className="text-lg font-semibold text-sidebar-fg-strong sm:text-xl">
              Answers start with “{round.alphabet}”
            </p>
            <p className="flex items-center gap-1.5 text-sm text-sidebar-fg">
              <Lock className="size-3.5" aria-hidden />
              Private until someone presses STOP
            </p>
          </div>
        </div>
        <RoundTracker room={room} />
        {others.length > 0 && (
          <div className="flex items-center gap-2 text-[13px] text-sidebar-fg">
            <div className="flex -space-x-2">
              {others.slice(0, 6).map((p) => (
                <PlayerAvatar
                  key={p.playerId}
                  name={p.playerName}
                  id={p.playerId}
                  size="sm"
                  className={cn("ring-2 ring-sidebar", p.connectionStatus !== "connected" && "opacity-40")}
                />
              ))}
            </div>
            <span className="truncate">
              Playing against {others.length} {others.length === 1 ? "player" : "players"}
            </span>
          </div>
        )}
      </Card>

      {!playing ? (
        <Card className="text-center text-sidebar-fg">
          You joined after this round started — you&apos;ll play from the next round.
        </Card>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (complete) void stop();
          }}
          className="flex flex-col gap-4"
        >
          {/* The paper sheet */}
          <Card className="p-0 sm:p-0">
            <ol className="divide-y divide-dashed divide-sidebar-border">
              {categories.map((c, i) => {
                const value = answers[c.id] ?? "";
                const has = value.trim() !== "";
                const ok = has && startsWithLetter(value, round.alphabet);
                const hintId = `hint-${c.id}`;
                return (
                  <li key={c.id} className="px-4 py-3.5 sm:px-6">
                    <label
                      htmlFor={`answer-${c.id}`}
                      className="mb-1.5 flex items-center justify-between gap-2 text-[12px] font-medium tracking-wider text-sidebar-label uppercase"
                    >
                      <span className="truncate">{c.name}</span>
                      {has &&
                        (ok ? (
                          <CircleCheck className="size-4 shrink-0 text-success" aria-label="Starts with the letter" />
                        ) : (
                          <TriangleAlert className="size-4 shrink-0 text-warn" aria-label={`Doesn't start with ${round.alphabet}`} />
                        ))}
                    </label>
                    <input
                      id={`answer-${c.id}`}
                      ref={(el) => {
                        inputs.current[i] = el;
                      }}
                      value={value}
                      maxLength={LIMITS.answer}
                      placeholder={`${c.name} with ${round.alphabet}…`}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="words"
                      spellCheck={false}
                      enterKeyHint={i === categories.length - 1 ? "done" : "next"}
                      aria-describedby={has && !ok ? hintId : undefined}
                      onChange={(e) => change(c.id, e.target.value)}
                      onBlur={flush}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        const nextInput = inputs.current[i + 1];
                        if (nextInput) nextInput.focus();
                        else e.currentTarget.blur();
                      }}
                      className={cn(
                        "h-14 w-full rounded-xl border-2 bg-sidebar-accent/60 px-4 text-lg text-sidebar-fg-strong outline-none transition-colors placeholder:text-sidebar-label/70 focus:bg-sidebar sm:text-xl",
                        has && !ok
                          ? "border-warn/60 focus:border-warn"
                          : "border-transparent focus:border-primary",
                      )}
                    />
                    {has && !ok && (
                      <p id={hintId} className="mt-1.5 flex items-center gap-1 text-[13px] text-warn">
                        <CircleAlert className="size-3.5" aria-hidden />
                        Doesn&apos;t start with {round.alphabet} — it will score 0.
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>

          {error && <ErrorBanner>{error}</ErrorBanner>}

          {/* STOP bar: always in reach, at the bottom of the screen */}
          <div className="sticky -bottom-4 z-20 -mx-4 border-t border-sidebar-border bg-sidebar/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:bottom-0 sm:mx-0 sm:mb-2 sm:rounded-2xl sm:border sm:shadow-lg sm:shadow-primary/10">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-sidebar-fg-strong tabular-nums">
                    {filled}/{categories.length} filled
                  </span>
                  <span className="flex items-center gap-1 text-sidebar-fg">
                    {saveState === "saving" && <CloudUpload className="size-3.5" aria-hidden />}
                    {saveState === "saved" && <CloudCheck className="size-3.5 text-success" aria-hidden />}
                    {saveState === "offline" && <CircleAlert className="size-3.5 text-warn" aria-hidden />}
                    <span className="hidden min-[380px]:inline">
                      {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : "Not saved yet"}
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-sidebar-accent">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${(filled / categories.length) * 100}%` }}
                  />
                </div>
              </div>
              <Button
                type="submit"
                variant="stop"
                size="xl"
                loading={stopping}
                disabled={!complete}
                className="px-6 font-bold tracking-wide sm:px-10"
                aria-describedby="stop-hint"
              >
                {!stopping && <Hand className="size-5" aria-hidden />}
                STOP
              </Button>
            </div>
            <p id="stop-hint" className="mt-2 text-center text-[12px] text-sidebar-fg sm:text-left">
              {complete
                ? "Press STOP to end the round for everyone."
                : "Fill in every category to unlock STOP."}
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
