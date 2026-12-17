"use client";

import { AlertCircle, Headphones, Mic, MicOff, PhoneOff, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  enableVoiceMicrophone,
  joinVoiceChat,
  leaveVoiceChat,
  setPlayerVoiceMuted,
  toggleVoiceDeafen,
  toggleVoiceMute,
  unlockVoicePlayback,
  useVoiceStore,
} from "../../hooks/use-voice-chat";
import { useGameStore } from "../../store/game-store";
import { Button, PlayerAvatar } from "../common/ui";

/**
 * Room voice chat bar.
 * - `embedded`: rendered directly inside the Waiting Lobby card (shows voice-joined
 *   chips + Join/Deafen/Leave; Mute/Unmute controls live in the Players list).
 * - standalone: rendered at the top of the screen during active rounds & results.
 */
export function VoiceChatBar({ embedded = false }: { embedded?: boolean }) {
  const snapshot = useGameStore((s) => s.snapshot);
  const voiceParticipants = useGameStore((s) => s.voiceParticipants);
  const speakingIds = useGameStore((s) => s.speakingIds);

  const joined = useVoiceStore((s) => s.joined);
  const connecting = useVoiceStore((s) => s.connecting);
  const requestingMic = useVoiceStore((s) => s.requestingMic);
  const muted = useVoiceStore((s) => s.muted);
  const deafened = useVoiceStore((s) => s.deafened);
  const listenOnly = useVoiceStore((s) => s.listenOnly);
  const listenOnlyReason = useVoiceStore((s) => s.listenOnlyReason);
  const micPermission = useVoiceStore((s) => s.micPermission);
  const playbackBlocked = useVoiceStore((s) => s.playbackBlocked);
  const error = useVoiceStore((s) => s.error);

  if (!snapshot) return null;

  const { room, me } = snapshot;
  const isHost = room.hostPlayerId === me;
  const inVoicePlayers = room.players.filter(
    (p) => p.connectionStatus === "connected" && voiceParticipants[p.playerId]?.joined,
  );
  const someoneSpeaking = inVoicePlayers.some((p) => speakingIds.includes(p.playerId));
  const effectiveMuted = muted || deafened;

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: status */}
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
              {inVoicePlayers.length > 0 && (
                <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[11px] font-medium text-sidebar-fg tabular-nums">
                  {inVoicePlayers.length} {inVoicePlayers.length === 1 ? "player" : "players"}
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
                : inVoicePlayers.length > 0
                  ? `${inVoicePlayers.map((p) => (p.playerId === me ? "You" : p.playerName)).join(", ")} in voice`
                  : micPermission === "denied"
                    ? "Mic blocked in browser — allow microphone to speak"
                    : "Click Join Voice to allow your mic and talk"}
            </p>
          </div>
        </div>

        {/* Middle: voice joined chips */}
        {inVoicePlayers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Players in voice chat">
            {inVoicePlayers.slice(0, 8).map((p) => {
              const speaking = speakingIds.includes(p.playerId);
              const voice = voiceParticipants[p.playerId];
              const isMuted = Boolean(voice?.muted);
              const canHostToggle = !embedded && isHost && p.playerId !== me;

              const chipClass = cn(
                "relative flex items-center gap-1.5 rounded-full border px-1.5 py-0.5 pr-2 text-xs transition-all",
                speaking
                  ? "border-success bg-success-soft/60 text-sidebar-fg-strong ring-2 ring-success/30"
                  : isMuted
                    ? "border-danger/40 bg-danger-soft/50 text-sidebar-fg"
                    : "border-sidebar-border bg-sidebar-accent/70 text-sidebar-fg",
                canHostToggle && "cursor-pointer hover:border-primary/50",
              );

              const chipBody = (
                <>
                  <PlayerAvatar name={p.playerName} id={p.playerId} size="sm" className="size-5 text-[10px]" />
                  <span className="max-w-20 truncate font-medium">
                    {p.playerId === me ? "You" : p.playerName}
                  </span>
                  {isMuted ? (
                    <MicOff className="size-3 shrink-0 text-danger" aria-label="Muted" />
                  ) : canHostToggle ? (
                    <Mic className="size-3 shrink-0 text-sidebar-label" aria-hidden />
                  ) : null}
                </>
              );

              return canHostToggle ? (
                <button
                  key={p.playerId}
                  type="button"
                  onClick={() => void setPlayerVoiceMuted(p.playerId, !isMuted)}
                  title={isMuted ? `Unmute ${p.playerName}` : `Mute ${p.playerName}`}
                  aria-label={isMuted ? `Unmute ${p.playerName}` : `Mute ${p.playerName}`}
                  className={chipClass}
                >
                  {chipBody}
                </button>
              ) : (
                <div
                  key={p.playerId}
                  title={`${p.playerName}${isMuted ? " (muted)" : speaking ? " (speaking)" : ""}`}
                  className={chipClass}
                >
                  {chipBody}
                </div>
              );
            })}
            {inVoicePlayers.length > 8 && (
              <span className="px-1.5 text-xs text-sidebar-fg">+{inVoicePlayers.length - 8}</span>
            )}
          </div>
        )}

        {/* Right: controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!joined ? (
            <Button size="sm" variant="primary" loading={connecting} onClick={() => void joinVoiceChat()}>
              {!connecting && <Mic className="size-4" aria-hidden />}
              {connecting ? "Joining Voice…" : "Join Voice"}
            </Button>
          ) : (
            <>
              {playbackBlocked && (
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => void unlockVoicePlayback()}
                  title="Browser paused remote voice playback — tap to hear players"
                >
                  <Volume2 className="size-4" aria-hidden />
                  <span>Tap to hear audio</span>
                </Button>
              )}
              {listenOnly ? (
                <Button
                  size="sm"
                  variant="primary"
                  loading={requestingMic}
                  onClick={() => void enableVoiceMicrophone()}
                  title="Ask browser permission and turn on your microphone"
                >
                  {!requestingMic && <Mic className="size-4" aria-hidden />}
                  <span>{requestingMic ? "Asking…" : "Allow Mic"}</span>
                </Button>
              ) : (
                !embedded && (
                  <Button
                    size="sm"
                    variant={effectiveMuted ? "danger" : "soft"}
                    loading={requestingMic}
                    onClick={() => void toggleVoiceMute()}
                    aria-pressed={effectiveMuted}
                    title={effectiveMuted ? "Unmute microphone" : "Mute microphone"}
                    className={cn(effectiveMuted && "bg-danger-soft text-danger hover:opacity-90")}
                  >
                    {!requestingMic &&
                      (effectiveMuted ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />)}
                    <span>{effectiveMuted ? "Unmute" : "Mute"}</span>
                  </Button>
                )
              )}
              <Button
                size="icon"
                variant={deafened ? "danger" : "soft"}
                onClick={toggleVoiceDeafen}
                aria-pressed={deafened}
                aria-label={deafened ? "Undeafen audio" : "Deafen audio"}
                title={deafened ? "Turn incoming audio on" : "Deafen (mute all audio)"}
                className={cn("size-8", deafened && "bg-danger-soft text-danger hover:opacity-90")}
              >
                {deafened ? <VolumeX className="size-4" aria-hidden /> : <Headphones className="size-4" aria-hidden />}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => leaveVoiceChat()}
                aria-label="Leave voice chat"
                title="Leave voice chat"
                className="size-8 text-danger hover:bg-danger-soft hover:text-danger"
              >
                <PhoneOff className="size-4" aria-hidden />
              </Button>
            </>
          )}
        </div>
      </div>

      {((joined && listenOnly && listenOnlyReason) || (!joined && micPermission === "denied")) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/30 bg-warn-soft/50 px-3 py-2 text-xs text-sidebar-fg-strong">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0 text-warn" aria-hidden />
            <span>
              {listenOnlyReason ??
                "Microphone access is blocked in your browser. Allow Microphone in your address bar, then click Join Voice."}
            </span>
          </span>
          {joined && listenOnly && (
            <Button
              size="sm"
              variant="outline"
              loading={requestingMic}
              onClick={() => void enableVoiceMicrophone()}
              className="h-7 px-2.5 text-xs"
            >
              Ask Mic Permission
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );

  if (embedded) {
    return <div className="border-t border-sidebar-border pt-4">{content}</div>;
  }

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-sidebar-border bg-sidebar px-3.5 py-2.5 shadow-sm shadow-primary/5 sm:px-4">
      {content}
    </div>
  );
}
