"use client";

import { useEffect } from "react";
import { EV } from "../shared/events";
import {
  disconnectSocket,
  ensureConnected,
  getSocket,
  registerPendingDisconnectCanceller,
  setActiveSession,
} from "../services/socket/socket-client";
import { forgetSession, getPlayer, getSession } from "../services/storage/storage";
import { useGameStore } from "../store/game-store";

// Leaving the room page disconnects after a short delay, so a quick remount
// (React dev mode, fast navigation back) doesn't flash "lost connection".
let pendingDisconnect: ReturnType<typeof setTimeout> | null = null;

function cancelPendingDisconnect() {
  if (pendingDisconnect) {
    clearTimeout(pendingDisconnect);
    pendingDisconnect = null;
  }
}

registerPendingDisconnectCanceller(cancelPendingDisconnect);

/** Sits this tab in `roomCode` using the saved session; keeps it there. */
export function useGameRoom(roomCode: string, hasSession: boolean) {
  useEffect(() => {
    if (!hasSession) return;
    const session = getSession(roomCode);
    if (!session) return;

    cancelPendingDisconnect();
    setActiveSession(session, getPlayer().playerName);

    const socket = getSocket();
    const snap = useGameStore.getState().snapshot;
    if (socket.connected) {
      // Already seated (we just came from Create/Join): nothing to do.
      if (snap?.room.roomCode !== roomCode || snap.me !== session.playerId) {
        socket.emit(
          EV.joinRoom,
          { roomCode, playerName: getPlayer().playerName, playerId: session.playerId, token: session.token },
          (res) => {
            if (res.ok) return;
            forgetSession(roomCode);
            useGameStore.getState().setFatal(res.error);
          },
        );
      }
    } else {
      // The store's "connect" listener re-joins with the session.
      ensureConnected().catch(() => useGameStore.setState({ connection: "offline" }));
    }

    return () => {
      pendingDisconnect = setTimeout(() => {
        pendingDisconnect = null;
        disconnectSocket();
        useGameStore.getState().reset();
      }, 400);
    };
  }, [roomCode, hasSession]);
}

export function retryConnection() {
  useGameStore.setState({ connection: "idle" });
  ensureConnected().catch(() => useGameStore.setState({ connection: "offline" }));
}
