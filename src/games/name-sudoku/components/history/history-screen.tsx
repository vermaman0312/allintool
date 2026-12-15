"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ChevronRight, History, Trash2, Trophy } from "lucide-react";
import { rankPlayers } from "../../shared/scoring";
import {
  clearHistory,
  deleteHistory,
  getHistory,
  type HistoryEntry,
} from "../../services/storage/storage";
import { Badge, Button, Card } from "../common/ui";
import { FinalResults } from "../scoreboard/final-results";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Finished games saved on this device (spec §13, screen 10). */
export function HistoryScreen() {
  use(browser("Game history is stored in localStorage."));
  const [entries, setEntries] = useState<HistoryEntry[]>(getHistory);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = entries.find((e) => e.id === openId);

  if (open) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setOpenId(null)}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-sidebar-fg hover:text-sidebar-fg-strong"
        >
          <ArrowLeft className="size-4" aria-hidden />
          All games
        </button>
        <FinalResults room={open.room} me={open.me} live={false} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/games/name-sudoku"
          className="inline-flex items-center gap-1.5 text-sm text-sidebar-fg hover:text-sidebar-fg-strong"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back
        </Link>
        {entries.length > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (!window.confirm("Delete all saved games from this device?")) return;
              clearHistory();
              setEntries([]);
            }}
          >
            <Trash2 className="size-4" aria-hidden />
            Clear history
          </Button>
        )}
      </div>

      <div>
        <h2 className="text-2xl font-semibold text-sidebar-fg-strong">Game history</h2>
        <p className="text-sm text-sidebar-fg">Finished games are saved on this device only.</p>
      </div>

      {entries.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-sidebar-accent text-sidebar-fg">
            <History className="size-6" aria-hidden />
          </span>
          <p className="font-medium text-sidebar-fg-strong">No games yet</p>
          <p className="max-w-xs text-sm text-sidebar-fg">When you finish a game, its scoreboard and answers appear here.</p>
          <Link
            href="/games/name-sudoku/create"
            className="mt-2 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-fg hover:opacity-90"
          >
            Create a game
          </Link>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {entries.map((entry) => {
            const ranked = rankPlayers(entry.room);
            const winners = ranked.filter((r) => r.rank === 1 && r.total > 0);
            const mine = ranked.find((r) => r.playerId === entry.me);
            return (
              <li key={entry.id} className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => setOpenId(entry.id)}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar p-4 text-left transition-colors hover:border-primary/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Trophy className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-sidebar-fg-strong">{entry.room.gameName}</span>
                    <span className="block truncate text-[13px] text-sidebar-fg">
                      {dateFormat.format(entry.finishedAt)} · {entry.room.players.length} players ·{" "}
                      {winners.length ? `Winner: ${winners.map((w) => w.playerName).join(", ")}` : "No winner"}
                    </span>
                  </span>
                  {mine && (
                    <Badge tone={mine.rank === 1 ? "success" : "neutral"} className="hidden min-[440px]:inline-flex">
                      You: #{mine.rank} · {mine.total}
                    </Badge>
                  )}
                  <ChevronRight className="size-4 shrink-0 text-sidebar-fg" aria-hidden />
                </button>
                <Button
                  variant="danger"
                  size="icon"
                  aria-label={`Delete ${entry.room.gameName}`}
                  className="h-auto w-11 rounded-2xl"
                  onClick={() => {
                    deleteHistory(entry.id);
                    setEntries(getHistory());
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
