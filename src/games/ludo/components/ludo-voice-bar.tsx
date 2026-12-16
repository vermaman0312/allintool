"use client";

import { Headphones, Mic, MicOff, PhoneOff, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/tools/shared/ui";
import { COLOR_STYLE } from "../engine/ludo-board";
import type { LudoPlayer, VoiceParticipantsMap } from "../engine/ludo-types";
import type { LudoRoomConnection } from "../services/ludo-mqtt";
import {
  joinLudoVoiceChat,
  leaveLudoVoiceChat,
  toggleLudoVoiceDeafen,
  toggleLudoVoiceMute,
  useLudoVoiceStore,
} from "../hooks/use-ludo-voice";

/**
 * Room WebRTC voice chat bar — mirrors Name Sudoku's lobby & in-game voice UX.
 */
export function LudoVoiceBar({
  conn,
  players,
  voiceMap,
  embedded = false,
}: {
  conn: LudoRoomConnection;
  players: LudoPlayer[];
  voiceMap: VoiceParticipantsMap;
  embedded?: boolean;
}) {
  const joined = useLudoVoiceStore((s) => s.joined);
  const connecting = useLudoVoiceStore((s) => s.connecting);
  const muted = useLudoVoiceStore((s) => s.muted);
  const deafened = useLudoVoiceStore((s) => s.deafened);
  const listenOnly = useLudoVoiceStore((s) => s.listenOnly);
  const listenOnlyReason = useLudoVoiceStore((s) => s.listenOnlyReason);
  const error = useLudoVoiceStore((s) => s.error);
  const speakingIds = useLudoVoiceStore((s) => s.speakingIds);

  const inVoice = players.filter((p) => p.connected && voiceMap[p.id]?.joined);
  const someoneSpeaking = inVoice.some((p) => speakingIds.includes(p.id));
  const effectiveMuted = muted || deafened;

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
              joined
                ? someoneSpeaking
                  ? "bg-success-soft text-success"
                  : "bg-primary-soft text-primary"
                : "bg-sidebar-accent text-sidebar-fg",
            )}
          >
            {joined ? (
              someoneSpeaking ? (
                <Volume2 className="size-4 animate-pulse" aria-hidden />
              ) : listenOnly ? (
                <Headphones className="size-4" aria-hidden />
              ) : (
                <Mic className="size-4" aria-hidden />
              )
            ) : (
              <Headphones className="size-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium text-sidebar-fg-strong">
              <span>Voice chat</span>
              {inVoice.length > 0 && (
                <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[11px] font-medium text-sidebar-fg tabular-nums">
                  {inVoice.length} {inVoice.length === 1 ? "player" : "players"}
                </span>
              )}
            </p>
            <p className="truncate text-xs text-sidebar-fg">
              {joined
                ? deafened
                  ? "Audio deafened — mic and speakers muted"
                  : listenOnly
                    ? (listenOnlyReason ?? "Listening only (microphone unavailable)")
                    : muted
                      ? "Microphone muted — tap Unmute to speak"
                      : "Live WebRTC voice active"
                : inVoice.length > 0
                  ? `${inVoice.map((p) => (p.id === conn.selfId ? "You" : p.name)).join(", ")} in voice`
                  : "Talk live with everyone in this room"}
            </p>
          </div>
        </div>

        {inVoice.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Players in voice chat">
            {inVoice.map((p) => {
              const v = voiceMap[p.id];
              const isSpeaking = speakingIds.includes(p.id);
              const isMuted = Boolean(v?.muted);
              return (
                <span
                  key={p.id}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-1 text-xs transition-all",
                    isSpeaking
                      ? "border-success bg-success-soft font-medium text-success ring-2 ring-success/25"
                      : isMuted
                        ? "border-danger/30 bg-danger-soft/50 text-sidebar-fg"
                        : "border-sidebar-border bg-sidebar-accent/60 text-sidebar-fg-strong",
                  )}
                >
                  <span
                    className="flex size-5 items-center justify-center rounded-full text-[10px] font-bold"
                    style={{ background: COLOR_STYLE[p.color].fill, color: COLOR_STYLE[p.color].text }}
                  >
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-20 truncate">{p.id === conn.selfId ? "You" : p.name}</span>
                  {isMuted && <MicOff className="size-3 text-danger" aria-hidden />}
                </span>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2">
          {!joined ? (
            <Button
              size="sm"
              variant="soft"
              loading={connecting}
              onClick={() => void joinLudoVoiceChat(conn, players, voiceMap)}
            >
              <Mic className="size-3.5" aria-hidden />
              Join voice
            </Button>
          ) : (
            <>
              {!embedded && (
                <Button
                  size="sm"
                  variant={effectiveMuted ? "danger" : "outline"}
                  onClick={() => void toggleLudoVoiceMute()}
                  aria-label={effectiveMuted ? "Unmute microphone" : "Mute microphone"}
                >
                  {effectiveMuted ? <MicOff className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />}
                  <span>{effectiveMuted ? "Unmute" : "Mute"}</span>
                </Button>
              )}

              <Button
                size="icon"
                variant={deafened ? "danger" : "ghost"}
                onClick={() => toggleLudoVoiceDeafen()}
                title={deafened ? "Undeafen audio" : "Deafen (mute speakers & mic)"}
                aria-label={deafened ? "Undeafen audio" : "Deafen audio"}
              >
                {deafened ? <VolumeX className="size-4" aria-hidden /> : <Headphones className="size-4" aria-hidden />}
              </Button>

              <Button
                size="icon"
                variant="danger"
                onClick={() => leaveLudoVoiceChat()}
                title="Leave voice chat"
                aria-label="Leave voice chat"
              >
                <PhoneOff className="size-4" aria-hidden />
              </Button>
            </>
          )}
        </div>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </>
  );

  if (embedded) return <div className="mt-4 border-t border-sidebar-border pt-4">{content}</div>;
  return <div className="rounded-3xl border border-sidebar-border bg-sidebar px-4 py-3">{content}</div>;
}
