"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { EV } from "../shared/events";
import { api, getSocket } from "../services/socket/socket-client";
import { getIceServers } from "../services/webrtc/peer-room";
import { VoiceMesh } from "../services/webrtc/voice-mesh";
import { setSignalHandler, useGameStore } from "../store/game-store";

export type MicPermissionState = "prompt" | "granted" | "denied" | "unavailable" | "unknown";

interface VoiceLocalState {
  joined: boolean;
  connecting: boolean;
  requestingMic: boolean;
  muted: boolean;
  deafened: boolean;
  listenOnly: boolean;
  listenOnlyReason: string | null;
  micPermission: MicPermissionState;
  playbackBlocked: boolean;
  error: string | null;
}

export const useVoiceStore = create<VoiceLocalState>()(() => ({
  joined: false,
  connecting: false,
  requestingMic: false,
  muted: false,
  deafened: false,
  listenOnly: false,
  listenOnlyReason: null,
  micPermission: "unknown",
  playbackBlocked: false,
  error: null,
}));

let mesh: VoiceMesh | null = null;
let localStream: MediaStream | null = null;
let pendingTeardown: ReturnType<typeof setTimeout> | null = null;
let micRequestInFlight = false;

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

async function queryMicPermission(): Promise<MicPermissionState> {
  if (typeof window === "undefined") return "unknown";
  if (!window.isSecureContext) return "unavailable";
  try {
    if (!navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({ name: "microphone" as PermissionName });
    if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
      return status.state;
    }
  } catch {
    // Firefox / Safari throw for "microphone" permission query.
  }
  return "unknown";
}

function getLegacyUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream> | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator as Navigator & {
    getUserMedia?: (
      c: MediaStreamConstraints,
      ok: (s: MediaStream) => void,
      err: (e: unknown) => void,
    ) => void;
    webkitGetUserMedia?: (
      c: MediaStreamConstraints,
      ok: (s: MediaStream) => void,
      err: (e: unknown) => void,
    ) => void;
    mozGetUserMedia?: (
      c: MediaStreamConstraints,
      ok: (s: MediaStream) => void,
      err: (e: unknown) => void,
    ) => void;
  };
  const legacy = nav.getUserMedia ?? nav.webkitGetUserMedia ?? nav.mozGetUserMedia;
  if (!legacy) return null;
  return new Promise((resolve, reject) => {
    legacy.call(navigator, constraints, resolve, reject);
  });
}

function requestUserAudio(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (navigator.mediaDevices?.getUserMedia) {
    return navigator.mediaDevices.getUserMedia(constraints);
  }
  const legacy = getLegacyUserAudio(constraints);
  if (legacy) return legacy;
  return Promise.reject(new Error("MEDIA_UNAVAILABLE"));
}

function getLegacyUserAudio(constraints: MediaStreamConstraints): Promise<MediaStream> | null {
  return getLegacyUserMedia(constraints);
}

function classifyMicError(err: unknown): {
  permission: MicPermissionState;
  reason: string;
  retryPlain: boolean;
} {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return {
      permission: "denied",
      reason: "Microphone permission blocked — allow microphone access in browser settings, then tap Allow Mic.",
      retryPlain: false,
    };
  }
  if (name === "SecurityError") {
    return {
      permission: "denied",
      reason: "Microphone access is blocked by browser security settings for this page.",
      retryPlain: false,
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      permission: "unavailable",
      reason: "No microphone found — joined in listen-only mode.",
      retryPlain: false,
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      permission: "prompt",
      reason: "Microphone is busy in another app or tab — close it and tap Allow Mic.",
      retryPlain: true,
    };
  }
  return {
    permission: "unknown",
    reason: "Could not access microphone — joined in listen-only mode.",
    retryPlain: true,
  };
}

async function requestMicrophone(): Promise<{
  stream: MediaStream | null;
  permission: MicPermissionState;
  reason: string | null;
}> {
  if (typeof navigator === "undefined") {
    return { stream: null, permission: "unavailable", reason: "Microphone API unavailable." };
  }
  const hasApi = Boolean(navigator.mediaDevices?.getUserMedia || getLegacyUserMedia({ audio: true }));
  if (!hasApi) {
    const insecure = typeof window !== "undefined" && !window.isSecureContext;
    return {
      stream: null,
      permission: "unavailable",
      reason: insecure
        ? "Microphone requires HTTPS (or localhost). Open the HTTPS URL to speak."
        : "Microphone API unavailable in this browser — joined in listen-only mode.",
    };
  }

  try {
    const stream = await requestUserAudio({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    return { stream, permission: "granted", reason: null };
  } catch (err) {
    const info = classifyMicError(err);
    if (!info.retryPlain) {
      return { stream: null, permission: info.permission, reason: info.reason };
    }
    // Retry with plain `{ audio: true }` when browser-specific audio constraints fail.
    try {
      const fallback = await requestUserAudio({ audio: true, video: false });
      return { stream: fallback, permission: "granted", reason: null };
    } catch (err2) {
      const info2 = classifyMicError(err2);
      return { stream: null, permission: info2.permission, reason: info2.reason };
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
  if (voice.joined || voice.connecting || micRequestInFlight) return;

  if (typeof RTCPeerConnection === "undefined") {
    useVoiceStore.setState({ error: "Voice chat (WebRTC) is not supported in this browser." });
    return;
  }

  const game = useGameStore.getState();
  const me = game.snapshot?.me;
  if (!me) return;

  // Trigger getUserMedia FIRST inside the user click handler before touching AudioContext
  // so Safari, Firefox, and mobile browsers preserve user activation for the permission dialog.
  micRequestInFlight = true;
  useVoiceStore.setState({ connecting: true, requestingMic: true, error: null });

  let m: VoiceMesh | null = null;
  try {
    const { stream, permission, reason } = await requestMicrophone();

    const currentMe = useGameStore.getState().snapshot?.me;
    if (!currentMe || currentMe !== me) {
      if (stream) {
        for (const t of stream.getTracks()) t.stop();
      }
      return;
    }

    const iceServers = game.iceServers.length > 0 ? game.iceServers : getIceServers();
    m = new VoiceMesh(
      me,
      iceServers,
      (signal) => getSocket().emit(EV.rtcSignal, signal),
      (ids) => useGameStore.getState().setSpeakingIds(ids),
      (blocked) => useVoiceStore.setState({ playbackBlocked: blocked }),
    );
    m.warmAudio();

    stopLocalStream();
    localStream = stream;
    mesh = m;
    setSignalHandler((signal) => void m?.handleSignal(signal));

    const listenOnly = !stream;
    const muted = listenOnly;
    await m.setLocalStream(stream);
    m.setMuted(muted);

    useVoiceStore.setState({
      joined: true,
      muted,
      deafened: false,
      listenOnly,
      listenOnlyReason: reason,
      micPermission: permission,
      playbackBlocked: false,
      error: null,
    });

    if (reason) {
      useGameStore.getState().notify(reason, permission === "denied" ? "warn" : "info");
    }

    publishVoiceState(true, muted);
    m.sync(voicePeerIdsFromStore());
  } catch (err) {
    m?.close();
    if (mesh === m) mesh = null;
    stopLocalStream();
    const message =
      err instanceof Error && err.message
        ? `Could not start voice chat: ${err.message}`
        : "Could not join voice chat in this browser.";
    useVoiceStore.setState({ joined: false, error: message });
  } finally {
    micRequestInFlight = false;
    useVoiceStore.setState({ connecting: false, requestingMic: false });
  }
}

export async function toggleVoiceMute() {
  const state = useVoiceStore.getState();
  if (!state.joined || !mesh || micRequestInFlight) return;

  mesh.warmAudio();

  const nextMuted = state.deafened ? false : !state.muted;
  const needsMic = !nextMuted && (state.listenOnly || !hasLiveMicTrack());

  if (needsMic) {
    micRequestInFlight = true;
    useVoiceStore.setState({ requestingMic: true, error: null });
    try {
      const { stream, permission, reason } = await requestMicrophone();
      if (!stream || !mesh || !useVoiceStore.getState().joined) {
        if (stream) {
          for (const t of stream.getTracks()) t.stop();
        }
        useVoiceStore.setState({
          listenOnly: true,
          listenOnlyReason: reason,
          micPermission: permission,
          muted: true,
        });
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
        micPermission: "granted",
        muted: false,
        deafened: false,
      });
      publishVoiceState(true, false);
    } finally {
      micRequestInFlight = false;
      useVoiceStore.setState({ requestingMic: false });
    }
    return;
  }

  const nextDeafened = nextMuted ? state.deafened : false;
  mesh.setMuted(nextMuted);
  if (state.deafened && !nextDeafened) mesh.setDeafened(false);
  useVoiceStore.setState({ muted: nextMuted, deafened: nextDeafened });
  publishVoiceState(true, nextMuted || nextDeafened);
}

/** Explicitly prompts for microphone permission & unmutes while in listen-only mode. */
export async function enableVoiceMicrophone() {
  const state = useVoiceStore.getState();
  if (!state.joined) {
    await joinVoiceChat();
    return;
  }
  if (state.listenOnly || state.muted || state.deafened || !hasLiveMicTrack()) {
    if (!state.muted && !state.deafened) {
      // Force mic acquisition path if local track ended cleanly.
      useVoiceStore.setState({ listenOnly: true, muted: true });
    }
    await toggleVoiceMute();
  }
}

export async function unlockVoicePlayback() {
  if (!mesh) return;
  const ok = await mesh.resumePlayback();
  useVoiceStore.setState({ playbackBlocked: !ok });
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
  mesh.warmAudio();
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
    requestingMic: false,
    muted: false,
    deafened: false,
    listenOnly: false,
    listenOnlyReason: null,
    playbackBlocked: false,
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
    void queryMicPermission().then((perm) => {
      if (perm !== "unknown") useVoiceStore.setState({ micPermission: perm });
    });
  }, []);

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
        // Without a user gesture, Safari/Firefox may block getUserMedia; check cleanly and notify.
        void requestMicrophone().then(async ({ stream, permission, reason }) => {
          if (!stream || !mesh || !useVoiceStore.getState().joined) {
            if (stream) {
              for (const t of stream.getTracks()) t.stop();
            }
            useVoiceStore.setState({
              listenOnly: true,
              listenOnlyReason: reason,
              micPermission: permission,
              muted: true,
            });
            publishVoiceState(true, true);
            useGameStore
              .getState()
              .notify(reason ?? "The host unmuted you — tap Allow Mic to enable your microphone.", "info");
            return;
          }
          stopLocalStream();
          localStream = stream;
          await mesh.setLocalStream(stream);
          mesh.setMuted(false);
          useVoiceStore.setState({
            listenOnly: false,
            listenOnlyReason: null,
            micPermission: "granted",
            muted: false,
          });
          publishVoiceState(true, false);
          useGameStore.getState().notify("The host unmuted your microphone.", "info");
        });
        return;
      }

      mesh.setMuted(false);
      useVoiceStore.setState({ muted: false });
      publishVoiceState(true, false);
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
