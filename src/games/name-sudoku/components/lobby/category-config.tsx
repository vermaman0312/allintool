"use client";

import { useState } from "react";
import { Plus, Shuffle, Type, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIMITS, SUGGESTED_CATEGORIES } from "../../shared/constants";
import { turnOrderPlayers } from "../../shared/turn";
import type { GameRoom, LetterMode } from "../../shared/types";
import { api } from "../../services/socket/socket-client";
import { saveConfig, getConfig } from "../../services/storage/storage";
import { Button, ErrorBanner, inputClass } from "../common/ui";

/** Game configuration (spec §5): categories and how letters are chosen. */
export function CategoryConfig({ room, isHost }: { room: GameRoom; isHost: boolean }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const names = room.categories.map((c) => c.name);
  const full = names.length >= LIMITS.maxCategories;

  async function update(payload: { categories?: string[]; letterMode?: LetterMode }) {
    setBusy(true);
    setError(null);
    const res = await api.updateConfig(payload);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    // Remember the host's choices for the next game they create.
    saveConfig({
      ...getConfig(),
      categories: payload.categories ?? names,
      letterMode: payload.letterMode ?? room.letterMode,
    });
    return true;
  }

  async function add(name: string) {
    const clean = name.trim().slice(0, LIMITS.category);
    if (!clean) return;
    if (names.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setError(`"${clean}" is already a category.`);
      return;
    }
    if (await update({ categories: [...names, clean] })) setDraft("");
  }

  const remove = (name: string) => update({ categories: names.filter((n) => n !== name) });
  const suggestions = SUGGESTED_CATEGORIES.filter(
    (s) => !names.some((n) => n.toLowerCase() === s.toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-2 text-sm font-medium text-sidebar-fg-strong">
          Categories <span className="font-normal text-sidebar-fg">({names.length})</span>
        </p>
        <ul className="flex flex-wrap gap-2">
          {room.categories.map((c) => (
            <li
              key={c.id}
              className="flex h-9 items-center gap-1 rounded-full bg-primary-soft pr-1 pl-3.5 text-sm font-medium text-primary"
            >
              {c.name}
              {isHost && names.length > 1 ? (
                <button
                  type="button"
                  onClick={() => remove(c.name)}
                  disabled={busy}
                  aria-label={`Remove ${c.name}`}
                  className="flex size-7 items-center justify-center rounded-full hover:bg-primary hover:text-primary-fg disabled:opacity-50"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : (
                <span className="w-2.5" />
              )}
            </li>
          ))}
        </ul>
      </div>

      {isHost && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add(draft);
            }}
            className="flex gap-2"
          >
            <label htmlFor="newCategory" className="sr-only">
              Add a category
            </label>
            <input
              id="newCategory"
              className={cn(inputClass, "h-11 min-w-0 flex-1")}
              placeholder={full ? `Up to ${LIMITS.maxCategories} categories` : "Add a category…"}
              value={draft}
              maxLength={LIMITS.category}
              disabled={full}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" size="md" className="h-11" disabled={!draft.trim() || full} loading={busy}>
              {!busy && <Plus className="size-4" aria-hidden />}
              {busy ? "Adding…" : "Add"}
            </Button>
          </form>

          {suggestions.length > 0 && !full && (
            <div>
              <p className="mb-2 text-[13px] text-sidebar-fg">Suggestions</p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy}
                    onClick={() => add(s)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-sidebar-border px-3 text-[13px] text-sidebar-fg transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
                  >
                    <Plus className="size-3" aria-hidden />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div>
        <p className="mb-2 text-sm font-medium text-sidebar-fg-strong">Letter for each round</p>
        <div role="radiogroup" aria-label="Letter for each round" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { mode: "random", label: "Random", hint: "Picked by the game", icon: Shuffle },
              { mode: "manual", label: "Host picks", hint: "Host chooses each round", icon: Type },
              { mode: "turn", label: "Each player picks", hint: "Players take turns", icon: Users },
            ] as const
          ).map(({ mode, label, hint, icon: Icon }) => {
            const selected = room.letterMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!isHost || busy}
                onClick={() => !selected && update({ letterMode: mode })}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border-2 p-3 text-left transition-colors disabled:cursor-default",
                  selected
                    ? "border-primary bg-primary-soft"
                    : "border-sidebar-border enabled:hover:border-primary/40",
                  !isHost && !selected && "opacity-50",
                )}
              >
                <Icon className={cn("size-5 shrink-0", selected ? "text-primary" : "text-sidebar-fg")} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-sidebar-fg-strong">{label}</span>
                  <span className="block truncate text-[12px] text-sidebar-fg">{hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {room.letterMode === "turn" && (
          <p className="mt-2 text-xs text-sidebar-fg">
            Turn order:{" "}
            <span className="font-medium text-sidebar-fg-strong">
              {turnOrderPlayers(room.players)
                .map((p, idx) => `R${idx + 1} ${p.playerName}`)
                .join(" → ")}
            </span>
          </p>
        )}
      </div>

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {!isHost && <p className="text-[13px] text-sidebar-fg">Only the host can change these settings.</p>}
    </div>
  );
}
