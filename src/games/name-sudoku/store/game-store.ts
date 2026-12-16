import { create } from "zustand";
import { EV, type ReactionMessage, type RtcSignal, type VoiceParticipantState } from "../shared/events";
import type { RoomSnapshot } from "../shared/types";
import {
  getActiveName,
  getActiveSession,
  onSocketCreated,
} from "../services/socket/socket-client";
import { addHistory, forgetSession, getPrefs } from "../services/storage/storage";
import { ROOM_CLOSED_EVENT } from "../services/webrtc/peer-room";

export type ConnectionState = "idle" | "connected" | "reconnecting" | "offline";

export interface Notice {
  id: number;
  text: string;
  tone: "info" | "success" | "warn";
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  name: string;
  /** Horizontal position, 0–1. */
  x: number;
}

export type RoundCue =
  | { kind: "start"; key: number; roundNumber: number; alphabet: string }
  | { kind: "stop"; key: number; roundNumber: number; byName: string };

interface GameState {
  connection: ConnectionState;
  snapshot: RoomSnapshot | null;
  /** serverTime - Date.now(), for showing server-timed clocks. */
  clockOffset: number;
  /** Set when this room can't be continued (e.g. the server restarted). */
  fatal: string | null;
  iceServers: RTCIceServer[];
  openPeers: string[];
  voiceParticipants: Record<string, VoiceParticipantState>;
  speakingIds: string[];
  notices: Notice[];
  reactions: FloatingReaction[];
  cue: RoundCue | null;

  notify: (text: string, tone?: Notice["tone"]) => void;
  dismissNotice: (id: number) => void;
  addReaction: (msg: ReactionMessage) => void;
  clearCue: () => void;
  setOpenPeers: (ids: string[]) => void;
  setSpeakingIds: (ids: string[]) => void;
  setFatal: (message: string | null) => void;
  reset: () => void;
}

let noticeId = 0;
const seenReactions = new Set<string>();

export const useGameStore = create<GameState>()((set, get) => ({
  connection: "idle",
  snapshot: null,
  clockOffset: 0,
  fatal: null,
  iceServers: [],
  openPeers: [],
  voiceParticipants: {},
  speakingIds: [],
  notices: [],
  reactions: [],
  cue: null,

  notify: (text, tone = "info") => {
    const id = ++noticeId;
    set((s) => ({ notices: [...s.notices.slice(-3), { id, text, tone }] }));
    setTimeout(() => get().dismissNotice(id), 3500);
  },
  dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),

  addReaction: ({ id, from, emoji }) => {
    if (seenReactions.has(id)) return;
    seenReactions.add(id);
    if (seenReactions.size > 200) seenReactions.delete(seenReactions.values().next().value!);
    const name =
      get().snapshot?.room.players.find((p) => p.playerId === from)?.playerName ?? "Someone";
    const reaction = { id, emoji, name, x: 0.15 + Math.random() * 0.7 };
    set((s) => ({ reactions: [...s.reactions.slice(-12), reaction] }));
    setTimeout(
      () => set((s) => ({ reactions: s.reactions.filter((r) => r.id !== id) })),
      2600,
    );
  },

  clearCue: () => set({ cue: null }),
  setOpenPeers: (openPeers) => set({ openPeers }),
  setSpeakingIds: (speakingIds) => set({ speakingIds }),
  setFatal: (fatal) => set({ fatal }),
  reset: () =>
    set({
      snapshot: null,
      fatal: null,
      openPeers: [],
      voiceParticipants: {},
      speakingIds: [],
      notices: [],
      reactions: [],
      cue: null,
    }),
}));

/* ------------------------------------------------------------------ */
/* Socket -> store                                                     */
/* ------------------------------------------------------------------ */

let signalHandler: ((s: RtcSignal) => void) | null = null;
/** The peer mesh registers here to receive WebRTC signaling messages. */
export const setSignalHandler = (fn: typeof signalHandler) => {
  signalHandler = fn;
};

const nameOf = (playerId: string) =>
  useGameStore.getState().snapshot?.room.players.find((p) => p.playerId === playerId)
    ?.playerName ?? "A player";

function vibrate(pattern: number | number[]) {
  try {
    if (getPrefs().haptics) navigator.vibrate?.(pattern);
  } catch {
    // unsupported
  }
}

onSocketCreated((socket) => {
  const store = useGameStore;
  const { notify } = store.getState();

  socket.on("connect", () => {
    store.setState({ connection: "connected" });
    // Re-take this tab's seat after any reconnect (network drop, server blip).
    const session = getActiveSession();
    if (!session) return;
    socket.emit(
      EV.joinRoom,
      { roomCode: session.roomCode, playerName: getActiveName(), playerId: session.playerId, token: session.token },
      (res) => {
        if (res.ok) return;
        forgetSession(session.roomCode);
        store.getState().setFatal(
          `${res.error} The host may have closed this room.`,
        );
      },
    );
  });

  socket.on("disconnect", () => {
    store.setState({ connection: store.getState().snapshot ? "reconnecting" : "idle" });
  });

  socket.on("connect_error", () => {
    store.setState({ connection: store.getState().snapshot ? "reconnecting" : "offline" });
  });

  socket.on(EV.roomState, (snapshot) => {
    store.setState({ snapshot, fatal: null, clockOffset: snapshot.serverTime - Date.now() });
    // Keep a finished game in local history (updated if the host corrects it).
    if (snapshot.room.status === "finished") {
      addHistory({
        id: `${snapshot.room.roomCode}-${snapshot.room.createdAt}`,
        finishedAt: snapshot.room.rounds.at(-1)?.stoppedAt ?? Date.now(),
        me: snapshot.me,
        room: snapshot.room,
      });
    }
  });

  socket.on(EV.playerJoined, ({ playerName }) => notify(`${playerName} joined`, "success"));
  socket.on(EV.playerReconnected, ({ playerName }) => notify(`${playerName} is back`, "success"));
  socket.on(EV.playerLeft, ({ playerName, permanent }) =>
    notify(permanent ? `${playerName} left the game` : `${playerName} lost connection`, "warn"),
  );

  socket.on(EV.roundStarted, ({ roundNumber, alphabet }) => {
    vibrate(60);
    store.setState({ cue: { kind: "start", key: Date.now(), roundNumber, alphabet } });
  });

  socket.on(EV.roundLocked, ({ roundNumber, stoppedByPlayerId }) => {
    vibrate([80, 40, 80]);
    store.setState({
      cue: { kind: "stop", key: Date.now(), roundNumber, byName: nameOf(stoppedByPlayerId) },
    });
  });

  socket.on(EV.gameCompleted, () => notify("Game over — see the final results!", "success"));

  socket.on("open-peers", (peerIds) => store.setState({ openPeers: peerIds }));
  socket.on(ROOM_CLOSED_EVENT, ({ reason }) => {
    const session = getActiveSession();
    if (session) forgetSession(session.roomCode);
    store.getState().setFatal(reason);
  });

  socket.on(EV.rtcConfig, ({ iceServers }) => store.setState({ iceServers }));
  socket.on(EV.rtcSignal, (signal) => signalHandler?.(signal));
  socket.on(EV.voiceState, ({ participants }) => store.setState({ voiceParticipants: participants }));
  socket.on(EV.reaction, (msg) => store.getState().addReaction(msg));
});
