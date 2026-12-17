"use client";

import { useState } from "react";
import { Crown, Mic, MicOff, Volume2, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { setPlayerVoiceMuted, toggleVoiceMute, useVoiceStore } from "../../hooks/use-voice-chat";
import type { GameRoom } from "../../shared/types";
import { useGameStore } from "../../store/game-store";
import { Badge, Button, PlayerAvatar } from "../common/ui";

const statusLabel = {
  connected: "Connected",
  disconnected: "Reconnecting…",
  left: "Left",
};

export function PlayersList({
  room,
  me,
  showScores = false,
}: {
  room: GameRoom;
  me: string;
  showScores?: boolean;
}) {
  const openPeers = useGameStore((s) => s.openPeers);
  const voiceParticipants = useGameStore((s) => s.voiceParticipants);
  const speakingIds = useGameStore((s) => s.speakingIds);
  const selfJoinedVoice = useVoiceStore((s) => s.joined);
  const selfMuted = useVoiceStore((s) => s.muted || s.deafened);
  const requestingMic = useVoiceStore((s) => s.requestingMic);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const isHost = room.hostPlayerId === me;
  const players = [...room.players].sort((a, b) =>
    showScores ? b.totalScore - a.totalScore : a.joinedAt - b.joinedAt,
  );

  return (
    <ul className="flex flex-col divide-y divide-sidebar-border">
      {players.map((p) => {
        const voice = voiceParticipants[p.playerId];
        const speaking = speakingIds.includes(p.playerId);
        return (
          <li key={p.playerId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <PlayerAvatar
              name={p.playerName}
              id={p.playerId}
              className={cn(speaking && "ring-2 ring-success ring-offset-2 ring-offset-sidebar")}
            />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-medium text-sidebar-fg-strong">
                <span className="truncate">{p.playerName}</span>
                {p.playerId === me && <span className="shrink-0 text-sm font-normal text-sidebar-fg">(You)</span>}
              </p>
              <p className="flex items-center gap-1.5 text-[13px] text-sidebar-fg">
                <span
                  aria-hidden
                  className={cn(
                    "size-2 rounded-full",
                    p.connectionStatus === "connected" && "bg-success",
                    p.connectionStatus === "disconnected" && "animate-pulse bg-warn",
                    p.connectionStatus === "left" && "bg-sidebar-label",
                  )}
                />
                {statusLabel[p.connectionStatus]}
                {openPeers.includes(p.playerId) && (
                  <span
                    title="Connected peer-to-peer (WebRTC)"
                    className="inline-flex items-center gap-0.5 text-primary"
                  >
                    <Zap className="size-3" aria-hidden />
                    P2P
                  </span>
                )}
                {voice?.joined && p.connectionStatus === "connected" && (
                  <span
                    title={voice.muted ? "In voice (muted)" : speaking ? "Speaking" : "In voice"}
                    className={cn(
                      "inline-flex items-center gap-0.5",
                      voice.muted ? "text-danger" : speaking ? "text-success" : "text-primary",
                    )}
                  >
                    {voice.muted ? (
                      <MicOff className="size-3" aria-hidden />
                    ) : speaking ? (
                      <Volume2 className="size-3" aria-hidden />
                    ) : (
                      <Mic className="size-3" aria-hidden />
                    )}
                    {voice.muted ? "Muted" : speaking ? "Speaking" : "Voice"}
                  </span>
                )}
              </p>
            </div>
            {p.connectionStatus === "connected" &&
              (p.playerId === me ? (
                selfJoinedVoice && (
                  <Button
                    size="sm"
                    variant={selfMuted ? "danger" : "soft"}
                    loading={requestingMic}
                    onClick={() => void toggleVoiceMute()}
                    aria-pressed={selfMuted}
                    title={selfMuted ? "Unmute your microphone" : "Mute your microphone"}
                    aria-label={selfMuted ? "Unmute your microphone" : "Mute your microphone"}
                    className={cn("h-7 px-2.5 text-xs", selfMuted && "bg-danger-soft text-danger hover:opacity-90")}
                  >
                    {!requestingMic &&
                      (selfMuted ? <MicOff className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />)}
                    <span>{selfMuted ? "Unmute" : "Mute"}</span>
                  </Button>
                )
              ) : (
                isHost &&
                voice?.joined && (
                  <Button
                    size="sm"
                    variant={voice.muted ? "danger" : "soft"}
                    loading={moderatingId === p.playerId}
                    onClick={async () => {
                      setModeratingId(p.playerId);
                      try {
                        await setPlayerVoiceMuted(p.playerId, !voice.muted);
                      } finally {
                        setModeratingId(null);
                      }
                    }}
                    title={voice.muted ? `Unmute ${p.playerName}` : `Mute ${p.playerName}`}
                    aria-label={voice.muted ? `Unmute ${p.playerName}` : `Mute ${p.playerName}`}
                    className={cn("h-7 px-2.5 text-xs", voice.muted && "bg-danger-soft text-danger hover:opacity-90")}
                  >
                    {moderatingId !== p.playerId &&
                      (voice.muted ? <MicOff className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />)}
                    <span>{voice.muted ? "Unmute" : "Mute"}</span>
                  </Button>
                )
              ))}
            {p.isHost ? (
              <Badge tone="primary">
                <Crown className="size-3" aria-hidden />
                Host
              </Badge>
            ) : (
              <Badge>Player</Badge>
            )}
            {showScores && (
              <span className="w-12 text-right text-sm font-semibold text-sidebar-fg-strong tabular-nums">
                {p.totalScore}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
