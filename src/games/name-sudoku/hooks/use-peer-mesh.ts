"use client";

import { EV } from "../shared/events";
import { getSocket } from "../services/socket/socket-client";
import { useGameStore } from "../store/game-store";

/** Shows the reaction locally and sends it over the active WebRTC room link. */
export function sendReaction(emoji: string) {
  const state = useGameStore.getState();
  const me = state.snapshot?.me;
  if (!me) return;
  const id = `${me.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  state.addReaction({ id, from: me, emoji });
  getSocket().emit(EV.reaction, { id, emoji });
}
