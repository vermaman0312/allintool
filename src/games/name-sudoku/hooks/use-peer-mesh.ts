"use client";

import { useEffect } from "react";
import { MAX_P2P_PEERS, REACTIONS } from "../shared/constants";
import { EV } from "../shared/events";
import { getSocket } from "../services/socket/socket-client";
import { PeerMesh } from "../services/webrtc/peer-mesh";
import { setSignalHandler, useGameStore } from "../store/game-store";

type ReactionPacket = { id: string; emoji: string };

let mesh: PeerMesh<ReactionPacket> | null = null;

const connectedPeerKey = (s: ReturnType<typeof useGameStore.getState>) => {
  const snap = s.snapshot;
  if (!snap) return "";
  return snap.room.players
    .filter((p) => p.connectionStatus === "connected" && p.playerId !== snap.me)
    .map((p) => p.playerId)
    .sort()
    .join(",");
};

/**
 * Keeps WebRTC data channels open to the other connected players (rooms of
 * up to MAX_P2P_PEERS). Reactions travel over them peer-to-peer.
 */
export function usePeerMesh() {
  const me = useGameStore((s) => s.snapshot?.me);
  const iceServers = useGameStore((s) => s.iceServers);
  const peerKey = useGameStore(connectedPeerKey);

  useEffect(() => {
    if (!me || iceServers.length === 0 || typeof RTCPeerConnection === "undefined") return;
    const { addReaction, setOpenPeers } = useGameStore.getState();
    const m = new PeerMesh<ReactionPacket>(
      me,
      iceServers,
      (signal) => getSocket().emit(EV.rtcSignal, signal),
      (from, msg) => {
        if (typeof msg?.id === "string" && REACTIONS.includes(msg.emoji)) {
          addReaction({ id: msg.id, from, emoji: msg.emoji });
        }
      },
      setOpenPeers,
    );
    mesh = m;
    setSignalHandler((signal) => void m.handleSignal(signal));
    return () => {
      setSignalHandler(null);
      m.close();
      if (mesh === m) mesh = null;
    };
  }, [me, iceServers]);

  useEffect(() => {
    const ids = peerKey ? peerKey.split(",") : [];
    mesh?.sync(ids.length + 1 <= MAX_P2P_PEERS ? ids : []);
  }, [peerKey, me, iceServers]);
}

/** Shows the reaction locally and sends it peer-to-peer, else via server. */
export function sendReaction(emoji: string) {
  const state = useGameStore.getState();
  const me = state.snapshot?.me;
  if (!me) return;
  const id = `${me.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  state.addReaction({ id, from: me, emoji });
  const others = connectedPeerKey(state).split(",").filter(Boolean);
  const reached = new Set(mesh?.broadcast({ id, emoji }) ?? []);
  // Anyone the data channels didn't reach gets it through the server;
  // receivers drop duplicates by id.
  if (others.some((id) => !reached.has(id))) getSocket().emit(EV.reaction, { id, emoji });
}
