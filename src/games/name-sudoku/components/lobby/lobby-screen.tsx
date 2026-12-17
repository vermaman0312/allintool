"use client";

import { useState } from "react";
import { Check, Copy, LogOut, Play, Share2, Users } from "lucide-react";
import type { RoomSnapshot } from "../../shared/types";
import { api } from "../../services/socket/socket-client";
import { LetterPickerDialog } from "../game/letter-picker";
import { ReactionBar } from "../game/overlays";
import { VoiceChatBar } from "../game/voice-bar";
import { Badge, Button, Card, ErrorBanner, SectionTitle } from "../common/ui";
import { CategoryConfig } from "./category-config";
import { PlayersList } from "./players-list";

function useCopied() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(text: string, which: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers / insecure origins: select-and-copy fallback.
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(which);
    setTimeout(() => setCopied((c) => (c === which ? null : c)), 1600);
  }
  return { copied, copy };
}

export function LobbyScreen({
  snapshot,
  leaving = false,
  onLeave,
}: {
  snapshot: RoomSnapshot;
  leaving?: boolean;
  onLeave: () => void;
}) {
  const { room, me } = snapshot;
  const isHost = room.hostPlayerId === me;
  const host = room.players.find((p) => p.isHost);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const { copied, copy } = useCopied();

  const inviteUrl = `${window.location.origin}/games/name-sudoku/join?code=${room.roomCode}`;

  async function start(letter?: string) {
    setStarting(true);
    setError(null);
    const res = await api.startGame({ letter });
    setStarting(false);
    setPickerOpen(false);
    if (!res.ok) setError(res.error);
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: room.gameName,
          text: `Join my Name Sudoku game! Room code: ${room.roomCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Cancelled or unsupported: fall back to copying.
      }
    }
    await copy(inviteUrl, "link");
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-4 pb-24 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:pb-0">
      {/* Room info */}
      <Card className="flex flex-col gap-4 lg:col-span-2">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wider text-sidebar-label uppercase">Waiting lobby</p>
            <h2 className="truncate text-2xl font-semibold text-sidebar-fg-strong sm:text-3xl">{room.gameName}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge>
                <Users className="size-3" aria-hidden />
                {room.players.length} / {room.maxPlayers} players
              </Badge>
              <Badge>
                {room.totalRounds} {room.totalRounds === 1 ? "round" : "rounds"}
              </Badge>
              <Badge>{room.categories.length} categories</Badge>
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl bg-sidebar-accent p-4 md:min-w-72">
            <p className="text-[11px] font-medium tracking-wider text-sidebar-label uppercase">Room code</p>
            <p className="font-mono text-3xl font-semibold tracking-[0.3em] text-sidebar-fg-strong sm:text-4xl">
              {room.roomCode}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="primary" className="flex-1" onClick={() => copy(room.roomCode, "code")}>
                {copied === "code" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied === "code" ? "Copied" : "Copy code"}
              </Button>
              <Button size="sm" variant="outline" className="flex-1" onClick={share}>
                {copied === "link" ? <Check className="size-4" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
                {copied === "link" ? "Link copied" : "Invite link"}
              </Button>
            </div>
          </div>
        </div>
        <VoiceChatBar embedded />
      </Card>

      {/* Players */}
      <Card>
        <SectionTitle
          action={
            <span className="text-sm text-sidebar-fg tabular-nums">
              {room.players.length}/{room.maxPlayers}
            </span>
          }
        >
          Players
        </SectionTitle>
        <PlayersList room={room} me={me} />
        <div className="mt-5 border-t border-sidebar-border pt-4">
          <ReactionBar />
        </div>
      </Card>

      {/* Configuration */}
      <Card>
        <SectionTitle>Game setup</SectionTitle>
        <CategoryConfig room={room} isHost={isHost} />
      </Card>

      {error && (
        <div className="lg:col-span-2">
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}

      {/* Actions — sticky at the bottom on phones */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none lg:col-span-2">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Button variant="ghost" loading={leaving} onClick={onLeave} className="shrink-0">
            {!leaving && <LogOut className="size-4" aria-hidden />}
            <span className="hidden min-[400px]:inline">{leaving ? "Leaving…" : "Leave"}</span>
          </Button>
          <div className="flex-1" />
          {isHost ? (
            <Button
              size="lg"
              className="min-w-0 flex-1 sm:flex-none"
              loading={starting}
              disabled={leaving}
              onClick={() =>
                room.letterMode === "manual" || room.letterMode === "turn" ? setPickerOpen(true) : start()
              }
            >
              {!starting && <Play className="size-5" aria-hidden />}
              {starting ? "Starting…" : "Start Game"}
            </Button>
          ) : (
            <p className="text-right text-sm text-sidebar-fg">
              Waiting for <strong className="text-sidebar-fg-strong">{host?.playerName ?? "the host"}</strong> to start…
            </p>
          )}
        </div>
      </div>

      <LetterPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        used={[]}
        title="Letter for round 1"
        onPick={start}
        busy={starting}
      />
    </div>
  );
}
