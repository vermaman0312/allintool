"use client";

import { create } from "zustand";
import { getIceServers } from "@/games/name-sudoku/services/webrtc/peer-room";
import { VoiceMesh } from "@/games/name-sudoku/services/webrtc/voice-mesh";
import type { RtcSignal } from "@/games/name-sudoku/shared/events";
import type { LudoPlayer, VoiceParticipantsMap } from "../engine/ludo-types";
import type { LudoRoomConnection } from "../services/ludo-mqtt";

interface LudoVoiceState {
  joined: boolean;
  connecting: boolean;
  muted: boolean;
  deafened: boolean;
  listenOnly: boolean;
  listenOnlyReason: string | null;
  error: string | null;
  speakingIds: string[];
}

export const useLudoVoiceStore = create<LudoVoiceState>()(() => ({
  joined: false,
  connecting: false,
  muted: false,
  deafened: false,
  listenOnly: false,
  listenOnlyReason: null,
  error: null,
  speakingIds: [],
}));

let mesh: VoiceMesh | null = null;
let localStream: MediaStream | null = null;
let activeConn: LudoRoomConnection | null = null;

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
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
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
    return { stream: null, reason: "Could not access microphone — joined in listen-only mode." };
  }
}

export async function joinLudoVoiceChat(
  conn: LudoRoomConnection,
  players: LudoPlayer[],
  voiceMap: VoiceParticipantsMap,
) {
  const voice = useLudoVoiceStore.getState();
  if (voice.joined || voice.connecting) return;

  if (typeof RTCPeerConnection === "undefined") {
    useLudoVoiceStore.setState({ error: "Voice chat is not supported in this browser." });
    return;
  }

  activeConn = conn;
  useLudoVoiceStore.setState({ connecting: true, error: null });

  const m = new VoiceMesh(
    conn.selfId,
    getIceServers(),
    (signal) => conn.sendRtcSignal(signal),
    (ids) => useLudoVoiceStore.setState({ speakingIds: ids }),
  );
  m.warmAudio();

  const { stream, reason } = await requestMicrophone();
  if (activeConn !== conn) {
    m.close();
    if (stream) for (const t of stream.getTracks()) t.stop();
    useLudoVoiceStore.setState({ connecting: false });
    return;
  }

  stopLocalStream();
  localStream = stream;
  mesh = m;

  const listenOnly = !stream;
  const muted = listenOnly;
  await m.setLocalStream(stream);
  m.setMuted(muted);

  useLudoVoiceStore.setState({
    joined: true,
    connecting: false,
    muted,
    deafened: false,
    listenOnly,
    listenOnlyReason: reason,
    error: null,
  });

  conn.publishVoiceState({ joined: true, muted });
  syncLudoVoicePeers(conn.selfId, players, voiceMap);
}

export async function toggleLudoVoiceMute() {
  const state = useLudoVoiceStore.getState();
  if (!state.joined || !mesh || !activeConn) return;

  const nextMuted = state.deafened ? false : !state.muted;
  const needsMic = !nextMuted && (state.listenOnly || !hasLiveMicTrack());

  if (needsMic) {
    const { stream, reason } = await requestMicrophone();
    if (!stream) {
      useLudoVoiceStore.setState({ listenOnly: true, listenOnlyReason: reason, muted: true });
      return;
    }
    stopLocalStream();
    localStream = stream;
    await mesh.setLocalStream(stream);
    mesh.setMuted(false);
    mesh.setDeafened(false);
    useLudoVoiceStore.setState({
      listenOnly: false,
      listenOnlyReason: null,
      muted: false,
      deafened: false,
    });
    activeConn.publishVoiceState({ joined: true, muted: false });
    return;
  }

  const nextDeafened = nextMuted ? state.deafened : false;
  mesh.setMuted(nextMuted);
  if (state.deafened && !nextDeafened) mesh.setDeafened(false);
  useLudoVoiceStore.setState({ muted: nextMuted, deafened: nextDeafened });
  activeConn.publishVoiceState({ joined: true, muted: nextMuted || nextDeafened });
}

export function toggleLudoVoiceDeafen() {
  const state = useLudoVoiceStore.getState();
  if (!state.joined || !mesh || !activeConn) return;
  const nextDeafened = !state.deafened;
  mesh.setDeafened(nextDeafened);
  useLudoVoiceStore.setState({ deafened: nextDeafened });
  activeConn.publishVoiceState({ joined: true, muted: state.muted || nextDeafened });
}

export function applyLudoHostModeration(muted: boolean) {
  const state = useLudoVoiceStore.getState();
  if (!state.joined || !mesh || !activeConn) return;
  if (!muted && (state.listenOnly || !hasLiveMicTrack())) return;
  mesh.setMuted(muted);
  useLudoVoiceStore.setState({ muted });
  activeConn.publishVoiceState({ joined: true, muted: muted || state.deafened });
}

export function syncLudoVoicePeers(
  selfId: string,
  players: LudoPlayer[],
  voiceMap: VoiceParticipantsMap,
) {
  if (!mesh) return;
  const connectedIds = new Set(players.filter((p) => p.connected).map((p) => p.id));
  const peerIds = Object.entries(voiceMap)
    .filter(([id, st]) => st.joined && id !== selfId && connectedIds.has(id))
    .map(([id]) => id)
    .sort();
  mesh.sync(peerIds);
}

export function forwardLudoVoiceSignal(signal: RtcSignal) {
  if (!mesh) return;
  void mesh.handleSignal(signal);
}

export function leaveLudoVoiceChat(opts?: { silent?: boolean }) {
  const conn = activeConn;
  activeConn = null;
  if (mesh) {
    mesh.close();
    mesh = null;
  }
  stopLocalStream();
  useLudoVoiceStore.setState({
    joined: false,
    connecting: false,
    muted: false,
    deafened: false,
    listenOnly: false,
    listenOnlyReason: null,
    error: null,
    speakingIds: [],
  });
  if (!opts?.silent && conn) {
    conn.publishVoiceState({ joined: false, muted: false });
  }
}
