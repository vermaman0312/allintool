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

  constructor(
    private selfId: string,
    private iceServers: RTCIceServer[],
    private sendSignal: (signal: RtcSignal) => void,
    private onSpeakingChange: (speakingIds: string[]) => void,
  ) {
    this.startVad();
  }

  /** Pre-warms AudioContext synchronously inside a user click gesture. */
  warmAudio() {
    this.ensureAudioContext();
  }

  /** Attaches (or replaces) the local microphone stream across all peers. */
  async setLocalStream(stream: MediaStream | null) {
    if (this.closed) return;
    this.localStream = stream;
    this.attachLocalAnalyser(stream);
    this.applyMuteState();

    const track = stream?.getAudioTracks()[0] ?? null;
    for (const [peerId, entry] of this.peers) {
      const sender = entry.pc.getSenders().find((s) => s.track?.kind === "audio" || s.track === null);
      if (track) {
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
          const transceiver = entry.pc.getTransceivers().find((t) => t.sender === sender);
          if (transceiver && transceiver.direction !== "sendrecv") {
            transceiver.direction = "sendrecv";
            if (entry.canNegotiate) await this.negotiate(peerId, entry);
          }
        } else {
          entry.pc.addTrack(track, stream!);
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
    void entry.audioEl.play().catch(() => {});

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
