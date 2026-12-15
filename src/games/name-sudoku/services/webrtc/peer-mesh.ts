import type { RtcSignal } from "../../shared/events";

/**
 * WebRTC data-channel mesh between players in the same room. Signaling
 * (offers, answers, ICE candidates) goes through the Socket.IO server.
 *
 * Used only for non-authoritative, ephemeral data — emoji reactions. The
 * server stays in charge of rounds, STOP and scores, and answers are never
 * sent peer-to-peer.
 */
export class PeerMesh<Msg> {
  private peers = new Map<
    string,
    {
      pc: RTCPeerConnection;
      channel: RTCDataChannel | null;
      pendingIce: RTCIceCandidateInit[];
    }
  >();
  private wanted = new Set<string>();
  private retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private closed = false;

  constructor(
    private selfId: string,
    private iceServers: RTCIceServer[],
    private sendSignal: (signal: RtcSignal) => void,
    private onMessage: (fromId: string, msg: Msg) => void,
    private onOpenPeersChange: (openPeerIds: string[]) => void,
  ) {}

  /** Connects to `peerIds` and closes connections to anyone else. */
  sync(peerIds: string[]) {
    if (this.closed) return;
    this.wanted = new Set(peerIds.filter((id) => id !== this.selfId));
    for (const id of [...this.peers.keys()]) if (!this.wanted.has(id)) this.drop(id);
    for (const id of this.wanted) if (!this.peers.has(id)) this.connect(id);
  }

  /** Sends to every open channel; returns the ids it reached. */
  broadcast(msg: Msg): string[] {
    const reached: string[] = [];
    const data = JSON.stringify(msg);
    for (const [id, peer] of this.peers) {
      if (peer.channel?.readyState === "open") {
        try {
          peer.channel.send(data);
          reached.push(id);
        } catch {
          // Channel closed mid-send; the socket fallback covers it.
        }
      }
    }
    return reached;
  }

  openPeerIds(): string[] {
    return [...this.peers].filter(([, p]) => p.channel?.readyState === "open").map(([id]) => id);
  }

  async handleSignal({ peerId, data }: RtcSignal) {
    if (this.closed) return;
    let peer = this.peers.get(peerId);
    if (!peer) {
      // The other side is starting the connection.
      this.connect(peerId);
      peer = this.peers.get(peerId)!;
    }
    const { pc } = peer;
    try {
      if (data.type === "description") {
        const description = data.description as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(description);
        for (const c of peer.pendingIce.splice(0)) await pc.addIceCandidate(c);
        if (description.type === "offer") {
          await pc.setLocalDescription(await pc.createAnswer());
          this.sendSignal({
            peerId,
            data: { type: "description", description: pc.localDescription!.toJSON() },
          });
        }
      } else if (data.type === "candidate" && data.candidate) {
        const candidate = data.candidate as RTCIceCandidateInit;
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else peer.pendingIce.push(candidate);
      }
    } catch {
      // A failed negotiation just means reactions use the server path.
    }
  }

  close() {
    this.closed = true;
    for (const t of this.retryTimers.values()) clearTimeout(t);
    this.retryTimers.clear();
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.onOpenPeersChange([]);
  }

  /* ---------------------------------------------------------------- */

  /** The player with the smaller id makes the offer, so both never do. */
  private isInitiator(peerId: string) {
    return this.selfId < peerId;
  }

  private connect(peerId: string) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer = { pc, channel: null as RTCDataChannel | null, pendingIce: [] as RTCIceCandidateInit[] };
    this.peers.set(peerId, peer);

    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal({ peerId, data: { type: "candidate", candidate: e.candidate.toJSON() } });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") this.retry(peerId);
    };

    if (this.isInitiator(peerId)) {
      this.attachChannel(peerId, pc.createDataChannel("name-sudoku", { ordered: true }));
      // If the other side never answers (e.g. it wasn't ready yet), try again.
      setTimeout(() => {
        const current = this.peers.get(peerId);
        if (current?.pc === pc && current.channel?.readyState !== "open") this.retry(peerId);
      }, 10_000);
      void (async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer());
          this.sendSignal({
            peerId,
            data: { type: "description", description: pc.localDescription!.toJSON() },
          });
        } catch {
          // ignore — server fallback
        }
      })();
    } else {
      pc.ondatachannel = (e) => this.attachChannel(peerId, e.channel);
    }
  }

  private attachChannel(peerId: string, channel: RTCDataChannel) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.channel = channel;
    const notify = () => this.onOpenPeersChange(this.openPeerIds());
    channel.onopen = notify;
    channel.onclose = notify;
    channel.onmessage = (e) => {
      if (typeof e.data !== "string" || e.data.length > 2000) return;
      try {
        this.onMessage(peerId, JSON.parse(e.data) as Msg);
      } catch {
        // ignore malformed messages
      }
    };
  }

  private retry(peerId: string) {
    if (!this.peers.has(peerId)) return;
    this.drop(peerId);
    // Only the initiator retries; the other side reconnects on its offer.
    if (!this.isInitiator(peerId) || this.retryTimers.has(peerId)) return;
    this.retryTimers.set(
      peerId,
      setTimeout(() => {
        this.retryTimers.delete(peerId);
        if (!this.closed && this.wanted.has(peerId) && !this.peers.has(peerId)) this.connect(peerId);
      }, 3000),
    );
  }

  private drop(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.channel?.close();
    peer.pc.close();
    this.peers.delete(peerId);
    this.onOpenPeersChange(this.openPeerIds());
  }
}
