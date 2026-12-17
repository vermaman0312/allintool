import type { RtcSignal } from "../../shared/events";

interface PeerAudioEntry {
  pc: RTCPeerConnection;
  pendingIce: RTCIceCandidateInit[];
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  canNegotiate: boolean;
  audioEl: HTMLAudioElement | null;
  remoteStream: MediaStream | null;
  analyser: AnalyserNode | null;
  source: MediaStreamAudioSourceNode | null;
  samples: Uint8Array<ArrayBuffer> | null;
}

const SPEAK_THRESHOLD = 7;
const VAD_INTERVAL_MS = 140;

const isPlayAutoplayError = (err: unknown): boolean =>
  err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError");

/**
 * Full-room WebRTC audio mesh for voice chat.
 * Uses the game's existing signaling channel (EV.rtcSignal) and Perfect
 * Negotiation so players can join/leave voice or enable mics anytime.
 */
export class VoiceMesh {
  private peers = new Map<string, PeerAudioEntry>();
  private wanted = new Set<string>();
  private retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localSamples: Uint8Array<ArrayBuffer> | null = null;
  private audioCtx: AudioContext | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private lastSpeakingKey = "";
  private muted = false;
  private deafened = false;
  private closed = false;
  private playbackBlocked = false;
  private gestureUnlockCleanup: (() => void) | null = null;

  constructor(
    private selfId: string,
    private iceServers: RTCIceServer[],
    private sendSignal: (signal: RtcSignal) => void,
    private onSpeakingChange: (speakingIds: string[]) => void,
    private onPlaybackBlockedChange?: (blocked: boolean) => void,
  ) {
    this.startVad();
  }

  /** Pre-warms AudioContext and resumes any blocked <audio> playback inside a user click. */
  warmAudio() {
    this.ensureAudioContext();
    void this.resumePlayback();
  }

  /** Retries play() on all remote <audio> elements (must be called on user gesture if blocked). */
  async resumePlayback(): Promise<boolean> {
    this.ensureAudioContext();
    let anyBlocked = false;
    for (const entry of this.peers.values()) {
      if (!entry.audioEl || !entry.remoteStream) continue;
      const ok = await this.playAudioElement(entry.audioEl);
      if (!ok) anyBlocked = true;
    }
    this.setPlaybackBlocked(anyBlocked);
    return !anyBlocked;
  }

  /** Attaches (or replaces) the local microphone stream across all peers. */
  async setLocalStream(stream: MediaStream | null) {
    if (this.closed) return;
    this.localStream = stream;
    this.attachLocalAnalyser(stream);
    this.applyMuteState();

    const track = stream?.getAudioTracks()[0] ?? null;
    for (const [peerId, entry] of this.peers) {
      const audioTransceiver = entry.pc
        .getTransceivers()
        .find((t) => t.sender.track?.kind === "audio" || t.receiver.track?.kind === "audio");
      const sender =
        audioTransceiver?.sender ??
        entry.pc.getSenders().find((s) => s.track?.kind === "audio" || s.track === null);

      if (track && stream) {
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
          try {
            sender.setStreams?.(stream);
          } catch {
            // setStreams optional across browsers
          }
          if (audioTransceiver && audioTransceiver.direction !== "sendrecv") {
            audioTransceiver.direction = "sendrecv";
          }
          // In Firefox/Safari a trackless transceiver starts as recvonly/inactive; renegotiate
          // so the remote peer expects incoming audio once a real mic track is attached.
          const currentDir = audioTransceiver?.currentDirection;
          const needsOffer =
            !audioTransceiver || (currentDir !== "sendrecv" && currentDir !== "sendonly");
          if (needsOffer && (entry.canNegotiate || entry.pc.currentRemoteDescription)) {
            entry.canNegotiate = true;
            await this.negotiate(peerId, entry);
          }
        } else {
          entry.pc.addTrack(track, stream);
        }
      } else if (sender) {
        await sender.replaceTrack(null).catch(() => {});
      }
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMuteState();
  }

  setDeafened(deafened: boolean) {
    this.deafened = deafened;
    this.applyMuteState();
    for (const entry of this.peers.values()) {
      if (entry.audioEl) entry.audioEl.muted = deafened;
    }
  }

  /** Syncs voice peer connections to match everyone currently in voice. */
  sync(peerIds: string[]) {
    if (this.closed) return;
    this.wanted = new Set(peerIds.filter((id) => id !== this.selfId));
    for (const id of [...this.peers.keys()]) {
      if (!this.wanted.has(id)) this.drop(id);
    }
    for (const id of this.wanted) {
      if (!this.peers.has(id)) this.connect(id);
    }
  }

  async handleSignal({ peerId, data }: RtcSignal) {
    if (this.closed) return;
    let entry = this.peers.get(peerId);
    if (!entry) {
      // Other side started negotiation before our voice roster synced.
      this.wanted.add(peerId);
      entry = this.connect(peerId);
    }
    const { pc } = entry;
    const polite = this.selfId > peerId;

    try {
      if (data.type === "description") {
        const description = data.description as RTCSessionDescriptionInit;
        const readyForOffer =
          !entry.makingOffer &&
          (pc.signalingState === "stable" || entry.isSettingRemoteAnswerPending);
        const offerCollision = description.type === "offer" && !readyForOffer;
        entry.ignoreOffer = !polite && offerCollision;
        if (entry.ignoreOffer) return;

        entry.isSettingRemoteAnswerPending = description.type === "answer";
        await pc.setRemoteDescription(description);
        entry.isSettingRemoteAnswerPending = false;
        entry.canNegotiate = true;
        for (const c of entry.pendingIce.splice(0)) await pc.addIceCandidate(c);

        if (description.type === "offer") {
          await pc.setLocalDescription(await pc.createAnswer());
          this.sendSignal({
            peerId,
            data: { type: "description", description: pc.localDescription!.toJSON() },
          });
        }
      } else if (data.type === "candidate" && data.candidate) {
        const candidate = data.candidate as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(candidate).catch(() => {});
        } else {
          entry.pendingIce.push(candidate);
        }
      }
    } catch {
      entry.isSettingRemoteAnswerPending = false;
    }
  }

  close() {
    this.closed = true;
    if (this.vadTimer) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    this.gestureUnlockCleanup?.();
    this.gestureUnlockCleanup = null;
    this.setPlaybackBlocked(false);
    for (const t of this.retryTimers.values()) clearTimeout(t);
    this.retryTimers.clear();
    for (const id of [...this.peers.keys()]) this.drop(id);

    try {
      this.localSource?.disconnect();
    } catch {
      // ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
    this.localSamples = null;
    this.localStream = null;

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.lastSpeakingKey !== "") {
      this.lastSpeakingKey = "";
      this.onSpeakingChange([]);
    }
  }

  /* ---------------------------------------------------------------- */

  private applyMuteState() {
    if (!this.localStream) return;
    const active = !this.muted && !this.deafened;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = active;
    }
  }

  private connect(peerId: string): PeerAudioEntry {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const entry: PeerAudioEntry = {
      pc,
      pendingIce: [],
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      canNegotiate: this.selfId < peerId,
      audioEl: null,
      remoteStream: null,
      analyser: null,
      source: null,
      samples: null,
    };
    this.peers.set(peerId, entry);

    const localTrack = this.localStream?.getAudioTracks()[0] ?? null;
    if (localTrack && this.localStream) {
      pc.addTrack(localTrack, this.localStream);
    } else {
      // Keep sendrecv so upgrading from listen-only via replaceTrack works without renegotiation.
      pc.addTransceiver("audio", { direction: "sendrecv" });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({ peerId, data: { type: "candidate", candidate: e.candidate.toJSON() } });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      entry.remoteStream = stream;
      this.attachRemoteAudio(peerId, entry, stream);
      e.track.onunmute = () => {
        if (entry.audioEl) {
          void this.playAudioElement(entry.audioEl).then((ok) => {
            if (!ok) this.setPlaybackBlocked(true);
          });
        }
      };
    };

    pc.onsignalingstatechange = () => {
      if (pc.signalingState === "stable" && pc.currentRemoteDescription) {
        entry.canNegotiate = true;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") this.scheduleRetry(peerId);
    };

    pc.onnegotiationneeded = () => {
      if (!entry.canNegotiate) return;
      void this.negotiate(peerId, entry);
    };

    return entry;
  }

  private async negotiate(peerId: string, entry: PeerAudioEntry) {
    if (this.closed || this.peers.get(peerId) !== entry) return;
    if (entry.makingOffer || entry.pc.signalingState !== "stable") return;
    try {
      entry.makingOffer = true;
      await entry.pc.setLocalDescription(await entry.pc.createOffer());
      this.sendSignal({
        peerId,
        data: { type: "description", description: entry.pc.localDescription!.toJSON() },
      });
    } catch {
      // ignore — retry or incoming offer handles recovery
    } finally {
      entry.makingOffer = false;
    }
  }

  private attachRemoteAudio(peerId: string, entry: PeerAudioEntry, stream: MediaStream) {
    if (typeof document === "undefined") return;
    if (!entry.audioEl) {
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "");
      audio.muted = this.deafened;
      audio.style.display = "none";
      audio.dataset.voicePeer = peerId;
      document.body.appendChild(audio);
      entry.audioEl = audio;
    }
    entry.audioEl.srcObject = stream;
    void this.playAudioElement(entry.audioEl).then((ok) => {
      if (!ok) this.setPlaybackBlocked(true);
    });

    // Attach analyser for remote speaking indicator.
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      entry.source?.disconnect();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      entry.source = source;
      entry.analyser = analyser;
      entry.samples = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      // Speaking indicator optional if Web Audio throws.
    }
  }

  private attachLocalAnalyser(stream: MediaStream | null) {
    try {
      this.localSource?.disconnect();
    } catch {
      // ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
    this.localSamples = null;
    if (!stream) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.localSource = source;
      this.localAnalyser = analyser;
      this.localSamples = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      // ignore
    }
  }

  private async playAudioElement(audio: HTMLAudioElement): Promise<boolean> {
    try {
      await audio.play();
      return true;
    } catch (err) {
      if (isPlayAutoplayError(err)) return false;
      return true;
    }
  }

  private setPlaybackBlocked(blocked: boolean) {
    if (this.playbackBlocked === blocked) return;
    this.playbackBlocked = blocked;
    this.onPlaybackBlockedChange?.(blocked);
    if (blocked && !this.gestureUnlockCleanup && typeof document !== "undefined") {
      const unlock = () => {
        this.gestureUnlockCleanup?.();
        this.gestureUnlockCleanup = null;
        void this.resumePlayback();
      };
      document.addEventListener("pointerdown", unlock, { passive: true, once: true });
      document.addEventListener("keydown", unlock, { passive: true, once: true });
      this.gestureUnlockCleanup = () => {
        document.removeEventListener("pointerdown", unlock);
        document.removeEventListener("keydown", unlock);
      };
    } else if (!blocked && this.gestureUnlockCleanup) {
      this.gestureUnlockCleanup();
      this.gestureUnlockCleanup = null;
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.audioCtx) {
      try {
        this.audioCtx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private startVad() {
    this.vadTimer = setInterval(() => {
      if (this.closed) return;
      const active: string[] = [];
      if (
        !this.muted &&
        !this.deafened &&
        this.localAnalyser &&
        this.localSamples &&
        isSpeaking(this.localAnalyser, this.localSamples)
      ) {
        active.push(this.selfId);
      }
      if (!this.deafened) {
        for (const [peerId, entry] of this.peers) {
          if (entry.analyser && entry.samples && isSpeaking(entry.analyser, entry.samples)) {
            active.push(peerId);
          }
        }
      }
      active.sort();
      const key = active.join(",");
      if (key !== this.lastSpeakingKey) {
        this.lastSpeakingKey = key;
        this.onSpeakingChange(active);
      }
    }, VAD_INTERVAL_MS);
  }

  private scheduleRetry(peerId: string) {
    if (!this.peers.has(peerId)) return;
    this.drop(peerId);
    if (this.selfId > peerId || this.retryTimers.has(peerId)) return;
    this.retryTimers.set(
      peerId,
      setTimeout(() => {
        this.retryTimers.delete(peerId);
        if (!this.closed && this.wanted.has(peerId) && !this.peers.has(peerId)) {
          this.connect(peerId);
        }
      }, 2500),
    );
  }

  private drop(peerId: string) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.source?.disconnect();
    } catch {
      // ignore
    }
    if (entry.audioEl) {
      entry.audioEl.pause();
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    }
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    this.peers.delete(peerId);
  }
}

function isSpeaking(analyser: AnalyserNode, samples: Uint8Array<ArrayBuffer>): boolean {
  analyser.getByteTimeDomainData(samples);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const amp = Math.abs(samples[i] - 128);
    if (amp > peak) peak = amp;
  }
  return peak >= SPEAK_THRESHOLD;
}
