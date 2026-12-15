"use client";

import { Crown, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GameRoom } from "../../shared/types";
import { useGameStore } from "../../store/game-store";
import { Badge, PlayerAvatar } from "../common/ui";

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
  const players = [...room.players].sort((a, b) =>
    showScores ? b.totalScore - a.totalScore : a.joinedAt - b.joinedAt,
  );

  return (
    <ul className="flex flex-col divide-y divide-sidebar-border">
      {players.map((p) => (
        <li key={p.playerId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <PlayerAvatar name={p.playerName} id={p.playerId} />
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
                  title="Connected peer-to-peer (WebRTC) for reactions"
                  className="inline-flex items-center gap-0.5 text-primary"
                >
                  <Zap className="size-3" aria-hidden />
                  P2P
                </span>
              )}
            </p>
          </div>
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
      ))}
    </ul>
  );
}
