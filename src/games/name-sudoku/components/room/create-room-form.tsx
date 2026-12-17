"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LIMITS } from "../../shared/constants";
import { api, setActiveSession } from "../../services/socket/socket-client";
import { getConfig, getPlayer, saveConfig, saveSession } from "../../services/storage/storage";
import { useGameStore } from "../../store/game-store";
import { GameLogo } from "../common/game-logo";
import { Button, Card, ErrorBanner, Field, inputClass } from "../common/ui";
import { readUserName } from "@/lib/user-name";

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

type Errors = Partial<Record<"gameName" | "playerName", string>>;

export function CreateRoomForm() {
  use(browser("Prefills the form from localStorage."));
  const router = useRouter();
  const saved = getConfig();
  const [gameName, setGameName] = useState(saved.gameName);
  const [playerName, setPlayerName] = useState(() => getPlayer().playerName || readUserName());
  const [maxPlayers, setMaxPlayers] = useState(saved.maxPlayers);
  const [totalRounds, setTotalRounds] = useState(saved.totalRounds);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!gameName.trim()) next.gameName = "Give your game a name.";
    if (!playerName.trim()) next.playerName = "Enter your name.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setServerError(null);
    useGameStore.getState().reset();
    try {
      const res = await api.createRoom({
        gameName: gameName.trim(),
        playerName: playerName.trim(),
        maxPlayers,
        totalRounds,
        categories: saved.categories,
        letterMode: saved.letterMode,
      });
      if (!res.ok) {
        setBusy(false);
        setServerError(res.error);
        return;
      }
      saveConfig({ ...saved, gameName: gameName.trim(), maxPlayers, totalRounds });
      saveSession(res.session, playerName.trim());
      setActiveSession(res.session, playerName.trim());
      router.push(`/games/name-sudoku/room?code=${res.session.roomCode}`);
    } catch {
      setBusy(false);
      setServerError("Could not create the game room. Please try again.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg">
      <Link
        href="/games/name-sudoku"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-sidebar-fg hover:text-sidebar-fg-strong"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back
      </Link>
      <Card>
        <div className="mb-6 flex items-center gap-3">
          <GameLogo size="sm" />
          <div>
            <h2 className="text-xl font-semibold text-sidebar-fg-strong">Create a new game</h2>
            <p className="text-sm text-sidebar-fg">You&apos;ll be the host and get a code to share.</p>
          </div>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field label="Game name" htmlFor="gameName" error={errors.gameName}>
            <input
              id="gameName"
              className={inputClass}
              value={gameName}
              maxLength={LIMITS.gameName}
              placeholder="Friday Friends Game"
              autoComplete="off"
              aria-invalid={!!errors.gameName}
              aria-describedby={errors.gameName ? "gameName-error" : undefined}
              onChange={(e) => setGameName(e.target.value)}
            />
          </Field>

          <Field label="Your name" htmlFor="playerName" hint="Shown to other players as the host." error={errors.playerName}>
            <input
              id="playerName"
              className={inputClass}
              value={playerName}
              maxLength={LIMITS.playerName}
              placeholder="Aman"
              autoComplete="nickname"
              autoCapitalize="words"
              aria-invalid={!!errors.playerName}
              aria-describedby={errors.playerName ? "playerName-error" : undefined}
              onChange={(e) => setPlayerName(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-5 min-[400px]:grid-cols-2">
            <Field label="Maximum players" htmlFor="maxPlayers">
              <select
                id="maxPlayers"
                className={inputClass}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
              >
                {range(LIMITS.minPlayers, LIMITS.maxPlayers).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "player" : "players"}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Total rounds" htmlFor="totalRounds">
              <select
                id="totalRounds"
                className={inputClass}
                value={totalRounds}
                onChange={(e) => setTotalRounds(Number(e.target.value))}
              >
                {range(LIMITS.minRounds, LIMITS.maxRounds).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "round" : "rounds"}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {serverError && <ErrorBanner>{serverError}</ErrorBanner>}

          <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
            {busy ? "Creating Game Room…" : "Create Game Room"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
