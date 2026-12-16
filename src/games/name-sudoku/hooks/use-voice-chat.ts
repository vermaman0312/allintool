"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { EV } from "../shared/events";
import { api, getSocket } from "../services/socket/socket-client";
import { getIceServers } from "../services/webrtc/peer-room";
import { VoiceMesh } from "../services/webrtc/voice-mesh";
import { setSignalHandler, useGameStore } from "../store/game-store";

interface VoiceLocalState {
  joined: boolean;
  connecting: boolean;
  muted: boolean;
  deafened: boolean;
  listenOnly: boolean;
  listenOnlyReason: string | null;
  error: string | null;
}

export const useVoiceStore = create<VoiceLocalState>()(() => ({
  joined: false,
  connecting: false,
  muted: false,
  deafened: false,
  listenOnly: false,
  listenOnlyReason: null,
  error: null,
}));

let mesh: VoiceMesh | null = null;
let localStream: MediaStream | null = null;
let pendingTeardown: ReturnType<typeof setTimeout> | null = null;

function stopLocalStream() {
  if (!localStream) return;
  for (const track of localStream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
  localStream = null;
}

function publishVoiceState(joined: boolean, muted: boolean) {
  const socket = getSocket();
  if (socket.connected) {
    socket.emit(EV.voiceState, { joined, muted });
  }
}

function hasLiveMicTrack(): boolean {
  return Boolean(localStream?.getAudioTracks().some((t) => t.readyState === "live"));
}

async function requestMicrophone(): Promise<{ stream: MediaStream | null; reason: string | null }> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    const insecure = typeof window !== "undefined" && !window.isSecureContext;
    return {
      stream: null,
      reason: insecure
        ? "Microphone requires HTTPS (or localhost). Joined in listen-only mode."
        : "Microphone API unavailable — joined in listen-only mode.",
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    return { stream, reason: null };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return {
        stream: null,
        reason: "Microphone permission blocked — allow mic access in browser settings, then tap Unmute.",
      };
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return { stream: null, reason: "No microphone found — joined in listen-only mode." };
    }
    // Retry with plain `{ audio: true }` in case audio-processing constraints failed.
    try {
      const fallback = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      return { stream: fallback, reason: null };
    } catch (err2) {
      const name2 = err2 instanceof Error ? err2.name : "";
      if (name2 === "NotAllowedError" || name2 === "PermissionDeniedError") {
        return {
          stream: null,
          reason: "Microphone permission blocked — allow mic access in browser settings, then tap Unmute.",
        };
      }
      if (name2 === "NotFoundError" || name2 === "DevicesNotFoundError") {
        return { stream: null, reason: "No microphone found — joined in listen-only mode." };
      }
      return { stream: null, reason: "Could not access microphone — joined in listen-only mode." };
    }
  }
}

function voicePeerIdsFromStore(): string[] {
  const { snapshot, voiceParticipants } = useGameStore.getState();
  if (!snapshot) return [];
  const connected = new Set(
    snapshot.room.players
      .filter((p) => p.connectionStatus === "connected")
      .map((p) => p.playerId),
  );
  return Object.entries(voiceParticipants)
    .filter(([id, v]) => v.joined && id !== snapshot.me && connected.has(id))
    .map(([id]) => id)
    .sort();
}

export async function joinVoiceChat() {
  if (pendingTeardown) {
    clearTimeout(pendingTeardown);
    pendingTeardown = null;
  }
  const voice = useVoiceStore.getState();
  if (voice.joined || voice.connecting) return;

  if (typeof RTCPeerConnection === "undefined") {
    useVoiceStore.setState({ error: "Voice chat is not supported in this browser." });
    return;
  }

  const game = useGameStore.getState();
  const me = game.snapshot?.me;
  if (!me) return;

  useVoiceStore.setState({ connecting: true, error: null });

  const iceServers = game.iceServers.length > 0 ? game.iceServers : getIceServers();
  const m = new VoiceMesh(
    me,
    iceServers,
    (signal) => getSocket().emit(EV.rtcSignal, signal),
    (ids) => useGameStore.getState().setSpeakingIds(ids),
  );
  m.warmAudio();

  const { stream, reason } = await requestMicrophone();

  // Check we're still in the same room after awaiting permission prompt.
  const currentMe = useGameStore.getState().snapshot?.me;
  if (!currentMe || currentMe !== me) {
    m.close();
    if (stream) {
      for (const t of stream.getTracks()) t.stop();
    }
    useVoiceStore.setState({ connecting: false });
    return;
  }

  stopLocalStream();
  localStream = stream;
  mesh = m;
  setSignalHandler((signal) => void m.handleSignal(signal));

  const listenOnly = !stream;
  const muted = listenOnly;
  await m.setLocalStream(stream);
  m.setMuted(muted);

  useVoiceStore.setState({
    joined: true,
    connecting: false,
    muted,
    deafened: false,
    listenOnly,
    listenOnlyReason: reason,
    error: null,
  });

  if (reason) {
    useGameStore.getState().notify(reason, "info");
  }

  publishVoiceState(true, muted);
  m.sync(voicePeerIdsFromStore());
}

export async function toggleVoiceMute() {
  const state = useVoiceStore.getState();
  if (!state.joined || !mesh) return;

  const nextMuted = state.deafened ? false : !state.muted;
  const needsMic = !nextMuted && (state.listenOnly || !hasLiveMicTrack());

  if (needsMic) {
    const { stream, reason } = await requestMicrophone();
    if (!stream) {
      useVoiceStore.setState({ listenOnly: true, listenOnlyReason: reason, muted: true });
      if (reason) useGameStore.getState().notify(reason, "warn");
      return;
    }
    stopLocalStream();
    localStream = stream;
    await mesh.setLocalStream(stream);
    mesh.setMuted(false);
    mesh.setDeafened(false);
    useVoiceStore.setState({
      listenOnly: false,
      listenOnlyReason: null,
      muted: false,
      deafened: false,
    });
    publishVoiceState(true, false);
    return;
  }

  const nextDeafened = nextMuted ? state.deafened : false;
  mesh.setMuted(nextMuted);
  if (state.deafened && !nextDeafened) mesh.setDeafened(false);
  useVoiceStore.setState({ muted: nextMuted, deafened: nextDeafened });
  publishVoiceState(true, nextMuted || nextDeafened);
}

export async function setPlayerVoiceMuted(playerId: string, muted: boolean) {
  const res = await api.setVoiceMute({ playerId, muted });
  if (!res.ok) {
    useGameStore.getState().notify(res.error, "warn");
  }
}

export function toggleVoiceDeafen() {
  const state = useVoiceStore.getState();
  if (!state.joined || !mesh) return;
  const nextDeafened = !state.deafened;
  mesh.setDeafened(nextDeafened);
  useVoiceStore.setState({ deafened: nextDeafened });
  publishVoiceState(true, state.muted || nextDeafened);
}

export function leaveVoiceChat(opts?: { silent?: boolean }) {
  setSignalHandler(null);
  if (mesh) {
    mesh.close();
    mesh = null;
  }
  stopLocalStream();
  useGameStore.getState().setSpeakingIds([]);
  const wasJoined = useVoiceStore.getState().joined;
  useVoiceStore.setState({
    joined: false,
    connecting: false,
    muted: false,
    deafened: false,
    listenOnly: false,
    listenOnlyReason: null,
    error: null,
  });
  if (wasJoined && !opts?.silent) {
    publishVoiceState(false, false);
  }
}

/** Keeps the WebRTC VoiceMesh synced with room voice participants and lifecycle. */
export function useVoiceChat(active: boolean) {
  const joined = useVoiceStore((s) => s.joined);
  const muted = useVoiceStore((s) => s.muted);
  const deafened = useVoiceStore((s) => s.deafened);
  const connection = useGameStore((s) => s.connection);
  const me = useGameStore((s) => s.snapshot?.me);
  const peerKey = useGameStore((s) => {
    const snap = s.snapshot;
    if (!snap) return "";
    const connected = new Set(
      snap.room.players
        .filter((p) => p.connectionStatus === "connected")
        .map((p) => p.playerId),
    );
    return Object.entries(s.voiceParticipants)
      .filter(([id, v]) => v.joined && id !== snap.me && connected.has(id))
      .map(([id]) => id)
      .sort()
      .join(",");
  });

  useEffect(() => {
    if (pendingTeardown) {
      clearTimeout(pendingTeardown);
      pendingTeardown = null;
    }
    return () => {
      pendingTeardown = setTimeout(() => {
        pendingTeardown = null;
        leaveVoiceChat({ silent: true });
      }, 400);
    };
  }, []);

  useEffect(() => {
    if (!active && joined) {
      leaveVoiceChat({ silent: true });
    }
  }, [active, joined]);

  useEffect(() => {
    if (!joined || !mesh) return;
    const ids = peerKey ? peerKey.split(",") : [];
    mesh.sync(ids);
  }, [joined, peerKey, me]);

  // Apply host mute/unmute actions while still letting the player toggle anytime.
  useEffect(() => {
    const socket = getSocket();
    const onModerated = ({ muted: nextMuted }: { muted: boolean }) => {
      const state = useVoiceStore.getState();
      if (!state.joined || !mesh) return;

      if (nextMuted) {
        mesh.setMuted(true);
        useVoiceStore.setState({ muted: true });
        useGameStore
          .getState()
          .notify("The host muted your microphone. Click Unmute anytime to speak.", "info");
        return;
      }

      if (state.listenOnly || !hasLiveMicTrack()) {
        void requestMicrophone().then(async ({ stream, reason }) => {
          if (!stream || !mesh || !useVoiceStore.getState().joined) {
            useVoiceStore.setState({ listenOnly: true, listenOnlyReason: reason, muted: true });
            publishVoiceState(true, true);
            useGameStore
              .getState()
              .notify(reason ?? "The host unmuted you — tap Unmute to enable your microphone.", "info");
            return;
          }
          stopLocalStream();
          localStream = stream;
          await mesh.setLocalStream(stream);
          mesh.setMuted(false);
          useVoiceStore.setState({ listenOnly: false, listenOnlyReason: null, muted: false });
          useGameStore.getState().notify("The host unmuted your microphone.", "info");
        });
        return;
      }

      mesh.setMuted(false);
      useVoiceStore.setState({ muted: false });
      useGameStore.getState().notify("The host unmuted your microphone.", "info");
    };

    socket.on(EV.voiceModerated, onModerated);
    return () => socket.off(EV.voiceModerated, onModerated);
  }, []);

  // Re-announce voice presence after a temporary connection drop.
  useEffect(() => {
    if (joined && connection === "connected") {
      publishVoiceState(true, muted || deafened);
    }
  }, [joined, connection, muted, deafened]);
}
