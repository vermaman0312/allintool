"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIMITS } from "../../shared/constants";
import { api, setActiveSession } from "../../services/socket/socket-client";
import { getHostRoom, getPlayer, getSession, saveSession } from "../../services/storage/storage";
import { useGameStore } from "../../store/game-store";
import { GameLogo } from "../common/game-logo";
import { Button, Card, ErrorBanner, Field, inputClass } from "../common/ui";
import { readUserName } from "@/lib/user-name";

const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

type Errors = Partial<Record<"code" | "playerName", string>>;

export function JoinRoomForm() {
  use(browser("Prefills your name from localStorage."));
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState(() => cleanCode(params.get("code") ?? ""));
  const [playerName, setPlayerName] = useState(() => getPlayer().playerName || readUserName());
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (code.length < 6) next.code = "Room codes have 6 characters.";
    if (!playerName.trim()) next.playerName = "Enter your name.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setServerError(null);
    useGameStore.getState().reset();
    try {
      // If this device already has a non-host seat in the room, reclaim it.
      const existing = getSession(code);
      const hostRoom = getHostRoom(code);
      const reclaim = existing && hostRoom?.hostPlayerId !== existing.playerId ? existing : null;
      const res = await api.joinRoom({
        roomCode: code,
        playerName: playerName.trim(),
        playerId: reclaim?.playerId,
        token: reclaim?.token,
      });
      if (!res.ok) {
        setBusy(false);
        setServerError(res.error);
        return;
      }
      saveSession(res.session, playerName.trim());
      setActiveSession(res.session, playerName.trim());
      router.push(`/games/name-sudoku/room?code=${res.session.roomCode}`);
    } catch {
      setBusy(false);
      setServerError("Could not join the game room. Please try again.");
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
            <h2 className="text-xl font-semibold text-sidebar-fg-strong">Join a game</h2>
            <p className="text-sm text-sidebar-fg">Ask the host for the room code.</p>
          </div>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field label="Room code" htmlFor="roomCode" error={errors.code}>
            <input
              id="roomCode"
              className={cn(inputClass, "h-16 text-center font-mono text-3xl font-semibold tracking-[0.35em] uppercase")}
              value={code}
              placeholder="AB12CD"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!errors.code}
              aria-describedby={errors.code ? "roomCode-error" : undefined}
              onChange={(e) => setCode(cleanCode(e.target.value))}
            />
          </Field>

          <Field label="Your name" htmlFor="playerName" error={errors.playerName}>
            <input
              id="playerName"
              className={inputClass}
              value={playerName}
              maxLength={LIMITS.playerName}
              placeholder="Atal"
              autoComplete="nickname"
              autoCapitalize="words"
              aria-invalid={!!errors.playerName}
              aria-describedby={errors.playerName ? "playerName-error" : undefined}
              onChange={(e) => setPlayerName(e.target.value)}
            />
          </Field>

          {serverError && <ErrorBanner>{serverError}</ErrorBanner>}

          <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
            {busy ? "Joining Game…" : "Join Game"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
