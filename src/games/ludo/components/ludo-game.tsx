"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  Globe,
  Link2,
  LoaderCircle,
  LogOut,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Share2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toolInputClass } from "@/tools/shared/copy-button";
import { Button, Notice, OptionGroup, Panel, ToolHeader } from "@/tools/shared/ui";
import { COLOR_STYLE, colorsForCount, LUDO_COLORS } from "../engine/ludo-board";
import {
  applyMove,
  applyRoll,
  chooseBotToken,
  createLudoPlayers,
  createPlayingState,
  HOME_GOAL_PROGRESS,
} from "../engine/ludo-rules";
import type {
  GameMode,
  LudoColor,
  LudoGameState,
  LudoReaction,
  SeatControl,
  VoiceParticipantsMap,
} from "../engine/ludo-types";
import {
  applyLudoHostModeration,
  forwardLudoVoiceSignal,
  leaveLudoVoiceChat,
  syncLudoVoicePeers,
  toggleLudoVoiceMute,
  useLudoVoiceStore,
} from "../hooks/use-ludo-voice";
import {
  hostLudoRoom,
  joinLudoRoom,
  makeRoomCode,
  makeShortId,
  startRandomMatchmaking,
  type LudoRoomConnection,
} from "../services/ludo-mqtt";
import { LudoBoard } from "./ludo-board";
import { LudoVoiceBar } from "./ludo-voice-bar";

const REACTIONS = ["👏", "😂", "🔥", "😮", "🎉", "👍"];
const STORAGE_NAME_KEY = "allintools:ludo-player-name";

function DiceFaces({ value, rolling }: { value: number | null; rolling: boolean }) {
  const pips: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const dots = value ? pips[value] ?? [4] : [4];

  return (
    <div
      className={cn(
        "grid size-16 grid-cols-3 grid-rows-3 gap-1.5 rounded-2xl border-2 border-sidebar-border bg-white p-2.5 shadow-md transition-transform",
        rolling && "animate-spin",
      )}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={cn(
            "m-auto size-2.5 rounded-full transition-opacity",
            dots.includes(i) ? "bg-slate-900 opacity-100" : "opacity-0",
          )}
        />
      ))}
    </div>
  );
}

export function LudoGame() {
  const searchParams = useSearchParams();
  const initialCodeParam = (searchParams.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  const [playerName, setPlayerName] = useState("Player 1");
  const [view, setView] = useState<"menu" | "matchmaking" | "room">(initialCodeParam ? "menu" : "menu");
  const [notice, setNotice] = useState<{ text: string; tone: "danger" | "warn" | "success" } | null>(null);

  // Mode options in hub
  const [vsBotCount, setVsBotCount] = useState<"2" | "3" | "4">("4");
  const [vsBotColor, setVsBotColor] = useState<LudoColor>("red");
  const [botSpeed, setBotSpeed] = useState<"normal" | "fast">("normal");

  const [localCount, setLocalCount] = useState<"2" | "3" | "4">("2");
  const [localSeats, setLocalSeats] = useState<{ name: string; control: SeatControl }[]>([
    { name: "Player 1", control: "human" },
    { name: "Player 2", control: "human" },
    { name: "Player 3", control: "human" },
    { name: "Player 4", control: "human" },
  ]);

  const [friendCount, setFriendCount] = useState<"2" | "3" | "4">("4");
  const [friendRoomName, setFriendRoomName] = useState("Ludo Party");
  const [joinCode, setJoinCode] = useState(initialCodeParam);
  const [friendBusy, setFriendBusy] = useState(false);

  const [randomCount, setRandomCount] = useState<"2" | "3" | "4">("2");
  const [mmSeekers, setMmSeekers] = useState(1);
  const [mmSeconds, setMmSeconds] = useState(0);
  const stopMatchmakingRef = useRef<(() => void) | null>(null);

  // Active game state (local or online)
  const [gameState, setGameState] = useState<LudoGameState | null>(null);
  const [voiceMap, setVoiceMap] = useState<VoiceParticipantsMap>({});
  const [onlineConn, setOnlineConn] = useState<LudoRoomConnection | null>(null);
  const onlineConnRef = useRef<LudoRoomConnection | null>(null);
  const [diceAnim, setDiceAnim] = useState(false);
  const [reactions, setReactions] = useState<LudoReaction[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const voiceJoined = useLudoVoiceStore((s) => s.joined);
  const voiceMuted = useLudoVoiceStore((s) => s.muted);
  const voiceDeafened = useLudoVoiceStore((s) => s.deafened);
  const speakingIds = useLudoVoiceStore((s) => s.speakingIds);

  // Restore saved player name after mount (safe with Next.js prerender).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(STORAGE_NAME_KEY);
        if (saved) setPlayerName(saved);
      } catch {
        // ignore
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem(STORAGE_NAME_KEY, val);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    onlineConnRef.current = onlineConn;
  }, [onlineConn]);

  // Keep WebRTC voice peers synced with room participants.
  useEffect(() => {
    if (!onlineConn || !gameState) return;
    syncLudoVoicePeers(onlineConn.selfId, gameState.players, voiceMap);
  }, [onlineConn, gameState, voiceMap]);

  // Cleanup connections on unmount
  useEffect(() => {
    return () => {
      stopMatchmakingRef.current?.();
      leaveLudoVoiceChat({ silent: true });
      onlineConnRef.current?.close();
    };
  }, []);

  const pushReaction = useCallback((reaction: LudoReaction) => {
    setReactions((prev) => [...prev.slice(-12), reaction]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 2400);
  }, []);

  const createCallbacks = useCallback(
    () => ({
      onState: (next: LudoGameState, nextVoice: VoiceParticipantsMap) => {
        setGameState(next);
        setVoiceMap(nextVoice);
      },
      onVoice: (nextVoice: VoiceParticipantsMap) => setVoiceMap(nextVoice),
      onSignal: (sig: Parameters<typeof forwardLudoVoiceSignal>[0]) => forwardLudoVoiceSignal(sig),
      onVoiceModerated: (muted: boolean) => applyLudoHostModeration(muted),
      onReaction: pushReaction,
      onRoomClosed: (reason: string) => {
        leaveLudoVoiceChat({ silent: true });
        setOnlineConn(null);
        setGameState(null);
        setVoiceMap({});
        setView("menu");
        setNotice({ text: reason, tone: "warn" });
      },
      onConnectionError: (msg: string) => setNotice({ text: msg, tone: "warn" }),
    }),
    [pushReaction],
  );

  const leaveCurrentRoom = () => {
    stopMatchmakingRef.current?.();
    stopMatchmakingRef.current = null;
    leaveLudoVoiceChat({ silent: false });
    if (onlineConn) {
      onlineConn.close(
        onlineConn.role === "host" ? "The host left and closed this Ludo room." : undefined,
      );
      setOnlineConn(null);
    }
    setGameState(null);
    setVoiceMap({});
    setView("menu");
  };

  /* ---------------- Offline Mode Starters ---------------- */

  const startVsComputer = () => {
    setNotice(null);
    const count = Number(vsBotCount);
    const opposite: Record<LudoColor, LudoColor> = {
      red: "yellow",
      yellow: "red",
      green: "blue",
      blue: "green",
    };
    const startIdx = LUDO_COLORS.indexOf(vsBotColor);
    const clockwise = [...LUDO_COLORS.slice(startIdx), ...LUDO_COLORS.slice(0, startIdx)];
    const orderedColors =
      count === 2 ? [vsBotColor, opposite[vsBotColor]] : clockwise.slice(0, count);
    const myName = playerName.trim() || "You";
    const players = createLudoPlayers(
      orderedColors.map((color, i) => ({
        id: i === 0 ? "local-human" : `bot-${i}`,
        name: i === 0 ? myName : `Computer ${i}`,
        color,
        control: i === 0 ? "human" : "bot",
      })),
    );
    setOnlineConn(null);
    setGameState(createPlayingState({ mode: "computer", players, maxPlayers: count }));
    setView("room");
  };

  const startLocalPlayers = () => {
    setNotice(null);
    const count = Number(localCount);
    const palette = colorsForCount(count);
    const players = createLudoPlayers(
      palette.map((color, i) => ({
        id: `local-${i}`,
        name: localSeats[i]?.name.trim() || `Player ${i + 1}`,
        color,
        control: localSeats[i]?.control ?? "human",
      })),
    );
    setOnlineConn(null);
    setGameState(createPlayingState({ mode: "local", players, maxPlayers: count }));
    setView("room");
  };

  /* ---------------- Online Friends & Random ---------------- */

  const handleCreateFriendRoom = async () => {
    const cleanName = playerName.trim() || "Host";
    setFriendBusy(true);
    setNotice(null);
    try {
      const code = makeRoomCode();
      const hostId = makeShortId("host");
      const conn = await hostLudoRoom({
        roomCode: code,
        roomName: friendRoomName,
        hostId,
        hostName: cleanName,
        maxPlayers: Number(friendCount),
        mode: "friends",
        callbacks: createCallbacks(),
      });
      setOnlineConn(conn);
      setView("room");
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : "Could not create online room.",
        tone: "danger",
      });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleJoinFriendRoom = async (codeOverride?: string) => {
    const code = (codeOverride ?? joinCode).trim().toUpperCase();
    const cleanName = playerName.trim() || "Guest";
    if (code.length < 4) {
      setNotice({ text: "Enter a valid room code from your friend.", tone: "warn" });
      return;
    }
    setFriendBusy(true);
    setNotice(null);
    try {
      const conn = await joinLudoRoom({
        roomCode: code,
        playerName: cleanName,
        callbacks: createCallbacks(),
      });
      setOnlineConn(conn);
      setView("room");
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : "Could not join room.",
        tone: "danger",
      });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleStartRandomMatch = async () => {
    const cleanName = playerName.trim() || "Player";
    const target = Number(randomCount);
    setNotice(null);
    setMmSeekers(1);
    setMmSeconds(0);
    setView("matchmaking");

    try {
      const stop = await startRandomMatchmaking({
        playerName: cleanName,
        maxPlayers: target,
        onSeekCountChange: setMmSeekers,
        onError: (msg) => {
          setNotice({ text: msg, tone: "danger" });
          setView("menu");
        },
        onMatched: async ({ role, roomCode, selfId }) => {
          stopMatchmakingRef.current = null;
          try {
            const conn =
              role === "host"
                ? await hostLudoRoom({
                    roomCode,
                    roomName: "Random Online Match",
                    hostId: selfId,
                    hostName: cleanName,
                    maxPlayers: target,
                    mode: "random",
                    autoStart: true,
                    callbacks: createCallbacks(),
                  })
                : await joinLudoRoom({
                    roomCode,
                    playerName: cleanName,
                    playerId: selfId,
                    callbacks: createCallbacks(),
                  });
            setOnlineConn(conn);
            setView("room");
          } catch (err) {
            setNotice({
              text: err instanceof Error ? err.message : "Failed to connect to matched room.",
              tone: "danger",
            });
            setView("menu");
          }
        },
      });
      stopMatchmakingRef.current = stop;
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : "Failed to start random matchmaking.",
        tone: "danger",
      });
      setView("menu");
    }
  };

  useEffect(() => {
    if (view !== "matchmaking") return;
    const t = setInterval(() => setMmSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [view]);

  /* ---------------- Offline Bot Turn Driver ---------------- */

  useEffect(() => {
    if (onlineConn || !gameState || gameState.phase !== "playing") return;
    const active = gameState.players[gameState.turnIndex];
    if (!active || active.control !== "bot") return;

    const delay = botSpeed === "fast" ? 320 : 650;
    const timer = setTimeout(() => {
      setGameState((prev) => {
        if (!prev || prev.phase !== "playing") return prev;
        const cur = prev.players[prev.turnIndex];
        if (!cur || cur.control !== "bot") return prev;
        if (prev.canRoll) {
          return applyRoll(prev, cur.id);
        }
        const tok = chooseBotToken(prev);
        if (tok === null) return prev;
        return applyMove(prev, cur.id, tok);
      });
    }, delay);

    return () => clearTimeout(timer);
  }, [gameState, onlineConn, botSpeed]);

  /* ---------------- Local Human + Online Actions ---------------- */

  const handleRoll = async () => {
    if (!gameState || gameState.phase !== "playing" || !gameState.canRoll) return;
    const active = gameState.players[gameState.turnIndex];
    if (!active || active.control !== "human") return;

    setDiceAnim(true);
    setTimeout(() => setDiceAnim(false), 260);

    if (onlineConn) {
      if (active.id !== onlineConn.selfId) return;
      const res = await onlineConn.rollDice();
      if (!res.ok) setNotice({ text: res.error, tone: "warn" });
      return;
    }

    setGameState((prev) => (prev ? applyRoll(prev, active.id) : prev));
  };

  const handleMoveToken = async (tokenIndex: number) => {
    if (!gameState || gameState.phase !== "playing" || gameState.canRoll) return;
    const active = gameState.players[gameState.turnIndex];
    if (!active || active.control !== "human") return;

    if (onlineConn) {
      if (active.id !== onlineConn.selfId) return;
      const res = await onlineConn.moveToken(tokenIndex);
      if (!res.ok) setNotice({ text: res.error, tone: "warn" });
      return;
    }

    setGameState((prev) => (prev ? applyMove(prev, active.id, tokenIndex) : prev));
  };

  const handlePlayAgain = async () => {
    if (!gameState) return;
    if (onlineConn) {
      await onlineConn.playAgain();
      return;
    }
    const fresh = createLudoPlayers(
      gameState.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        control: p.control,
        isHost: p.isHost,
      })),
    );
    setGameState(
      createPlayingState({
        mode: gameState.mode as GameMode,
        players: fresh,
        maxPlayers: gameState.maxPlayers,
      }),
    );
  };

  const sendEmoji = (emoji: string) => {
    if (onlineConn) {
      onlineConn.sendReaction(emoji);
    } else if (gameState) {
      const active = gameState.players[gameState.turnIndex];
      pushReaction({ id: makeShortId("rx"), from: active?.id ?? "local", emoji });
    }
  };

  const copyText = (txt: string, kind: "code" | "link") => {
    void navigator.clipboard?.writeText(txt);
    if (kind === "code") {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1600);
    }
  };

  /* ==================== RENDER: MATCHMAKING ==================== */
  if (view === "matchmaking") {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <ToolHeader
          icon={Dices}
          tone="games"
          title="Ludo Online Matchmaking"
          description={`Finding ${randomCount} random players online with live voice chat ready.`}
          privacyNote={null}
        />

        <Panel className="flex flex-col items-center gap-5 py-12 text-center">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <LoaderCircle className="size-8 animate-spin" aria-hidden />
          </span>
          <div>
            <h3 className="text-xl font-semibold text-sidebar-fg-strong">
              Searching for online players…
            </h3>
            <p className="mt-1.5 text-sm text-sidebar-fg">
              {mmSeekers} / {randomCount} players in queue · Elapsed {mmSeconds}s
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                stopMatchmakingRef.current?.();
                stopMatchmakingRef.current = null;
                setView("menu");
              }}
            >
              Cancel search
            </Button>
            <Button
              variant="soft"
              onClick={() => {
                stopMatchmakingRef.current?.();
                stopMatchmakingRef.current = null;
                setVsBotCount(randomCount);
                startVsComputer();
              }}
            >
              <Bot className="size-4" aria-hidden />
              Play vs Computer instead
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  /* ==================== RENDER: LOBBY OR ACTIVE GAME ==================== */
  if (view === "room" && gameState) {
    const activePlayer = gameState.players[gameState.turnIndex];
    const isOnline = Boolean(onlineConn);
    const isHost = onlineConn?.role === "host";
    const myPlayer = onlineConn ? gameState.players.find((p) => p.id === onlineConn.selfId) : activePlayer;
    const canControlTurn = isOnline
      ? activePlayer?.id === onlineConn?.selfId
      : activePlayer?.control === "human";

    const inviteUrl =
      typeof window !== "undefined" && gameState.roomCode
        ? `${window.location.origin}/games/ludo?code=${gameState.roomCode}`
        : "";

    /* --- Online Waiting Lobby --- */
    if (gameState.phase === "setup" && onlineConn) {
      return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <ToolHeader
            icon={Dices}
            tone="games"
            title="Ludo Online Lobby"
            description="Share your room code or invite link. Turn on voice chat to talk live while playing."
            privacyNote={null}
          />

          <Panel className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                  Waiting Lobby
                </p>
                <h3 className="mt-0.5 text-2xl font-bold text-sidebar-fg-strong">
                  {gameState.roomName || "Ludo Room"}
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="rounded-full bg-sidebar-accent px-3 py-1 text-xs font-medium text-sidebar-fg-strong">
                    {gameState.players.length} / {gameState.maxPlayers} players
                  </span>
                  <span className="rounded-full bg-sidebar-accent px-3 py-1 text-xs font-medium text-sidebar-fg">
                    Live Voice Ready
                  </span>
                </div>
              </div>

              {gameState.roomCode && (
                <div className="flex flex-col items-end gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
                  <p className="text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
                    Room Code
                  </p>
                  <p className="font-mono text-2xl font-bold tracking-[0.28em] text-sidebar-fg-strong">
                    {gameState.roomCode}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" onClick={() => copyText(gameState.roomCode!, "code")}>
                      {copiedCode ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {copiedCode ? "Copied" : "Copy code"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copyText(inviteUrl, "link")}>
                      <Share2 className="size-3.5" />
                      {copiedLink ? "Link copied" : "Invite link"}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <LudoVoiceBar conn={onlineConn} players={gameState.players} voiceMap={voiceMap} embedded />
          </Panel>

          <Panel className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sidebar-fg-strong">Players</h3>
              <span className="text-xs font-medium text-sidebar-fg">
                {gameState.players.length}/{gameState.maxPlayers}
              </span>
            </div>

            <div className="divide-y divide-sidebar-border">
              {gameState.players.map((p) => {
                const v = voiceMap[p.id];
                const isSelf = p.id === onlineConn.selfId;
                const isSpeaking = speakingIds.includes(p.id);
                const selfMuted = isSelf ? voiceMuted || voiceDeafened : Boolean(v?.muted);
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex size-9 items-center justify-center rounded-full text-sm font-bold",
                          isSpeaking && "ring-2 ring-success ring-offset-2",
                        )}
                        style={{ background: COLOR_STYLE[p.color].fill, color: COLOR_STYLE[p.color].text }}
                      >
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-sidebar-fg-strong">
                          {p.name} {isSelf && <span className="font-normal text-sidebar-fg">(You)</span>}
                        </p>
                        <p className="text-xs text-sidebar-fg">
                          {COLOR_STYLE[p.color].label} · {p.connected ? "Connected" : "Offline"}
                          {v?.joined && (selfMuted ? " · Muted" : " · Voice")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isSelf && voiceJoined && (
                        <Button
                          size="sm"
                          variant={selfMuted ? "danger" : "outline"}
                          onClick={() => void toggleLudoVoiceMute()}
                        >
                          {selfMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                          {selfMuted ? "Unmute" : "Mute"}
                        </Button>
                      )}
                      {!isSelf && isHost && v?.joined && (
                        <Button
                          size="sm"
                          variant={v.muted ? "danger" : "outline"}
                          onClick={() => void onlineConn.setPlayerVoiceMuted(p.id, !v.muted)}
                        >
                          {v.muted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                          {v.muted ? "Unmute" : "Mute"}
                        </Button>
                      )}
                      <span className="rounded-full bg-sidebar-accent px-3 py-1 text-xs font-medium text-sidebar-fg-strong">
                        {p.isHost ? "Host" : "Player"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="ghost" onClick={leaveCurrentRoom}>
                <LogOut className="size-4" aria-hidden />
                Leave room
              </Button>
              {isHost ? (
                <Button
                  size="lg"
                  disabled={gameState.players.length < 2}
                  onClick={async () => {
                    const res = await onlineConn.startGame();
                    if (!res.ok) setNotice({ text: res.error, tone: "warn" });
                  }}
                >
                  <Play className="size-4" aria-hidden />
                  Start Match ({gameState.players.length} players)
                </Button>
              ) : (
                <p className="text-sm text-sidebar-fg">Waiting for the host to start the match…</p>
              )}
            </div>
          </Panel>

          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        </div>
      );
    }

    /* --- Active Playing or Finished Board --- */
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {onlineConn && (
          <LudoVoiceBar conn={onlineConn} players={gameState.players} voiceMap={voiceMap} />
        )}

        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)] lg:items-start">
          {/* Left: 15x15 Interactive Board */}
          <Panel className="flex flex-col items-center gap-4">
            <LudoBoard
              state={gameState}
              canControlTurn={canControlTurn}
              onMoveToken={(idx) => void handleMoveToken(idx)}
            />
          </Panel>

          {/* Right: Dice, Turn Status, Players + Voice Controls */}
          <div className="flex flex-col gap-4">
            {gameState.phase === "finished" ? (
              <Panel className="flex flex-col gap-4 border-primary/40">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                    <Trophy className="size-6" aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                      Match Finished
                    </p>
                    <h3 className="text-xl font-bold text-sidebar-fg-strong">
                      {gameState.players.find((p) => p.finishedOrder === 1)?.name ?? "Winner"} Wins!
                    </h3>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {[...gameState.players]
                    .sort((a, b) => (a.finishedOrder ?? 99) - (b.finishedOrder ?? 99))
                    .map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-2xl border border-sidebar-border bg-sidebar-accent/50 px-3.5 py-2.5 text-sm"
                      >
                        <span className="flex items-center gap-2 font-semibold text-sidebar-fg-strong">
                          {idx === 0 && <Crown className="size-4 text-warn" aria-hidden />}
                          #{p.finishedOrder ?? idx + 1} {p.name}
                        </span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={{ background: COLOR_STYLE[p.color].fill, color: COLOR_STYLE[p.color].text }}
                        >
                          {COLOR_STYLE[p.color].label}
                        </span>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(!onlineConn || isHost) && (
                    <Button variant="primary" className="flex-1" onClick={() => void handlePlayAgain()}>
                      <RotateCcw className="size-4" aria-hidden />
                      Play Again
                    </Button>
                  )}
                  <Button variant="outline" onClick={leaveCurrentRoom}>
                    Back to Menu
                  </Button>
                </div>
              </Panel>
            ) : (
              <Panel className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                      Current Turn · Round {gameState.turnCount}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 truncate text-lg font-bold text-sidebar-fg-strong">
                      <span
                        className="inline-block size-3.5 shrink-0 rounded-full"
                        style={{ background: activePlayer ? COLOR_STYLE[activePlayer.color].fill : "#64748b" }}
                      />
                      {activePlayer?.name}
                      {myPlayer?.id === activePlayer?.id && (
                        <span className="text-xs font-medium text-primary">(Your turn)</span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!canControlTurn || !gameState.canRoll}
                    onClick={() => void handleRoll()}
                    aria-label="Roll dice"
                    className={cn(
                      "rounded-2xl transition-all outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
                      canControlTurn && gameState.canRoll
                        ? "cursor-pointer hover:scale-105 active:scale-95"
                        : "cursor-default opacity-80",
                    )}
                  >
                    <DiceFaces value={gameState.dice} rolling={diceAnim} />
                  </button>
                </div>

                <Button
                  size="lg"
                  disabled={!canControlTurn || !gameState.canRoll}
                  onClick={() => void handleRoll()}
                  className="w-full"
                >
                  <Dices className="size-5" aria-hidden />
                  {!gameState.canRoll
                    ? canControlTurn
                      ? "Tap a glowing token on the board"
                      : `Waiting for ${activePlayer?.name} to move…`
                    : canControlTurn
                      ? "Roll Dice"
                      : activePlayer?.control === "bot"
                        ? `${activePlayer.name} is rolling…`
                        : `Waiting for ${activePlayer?.name} to roll…`}
                </Button>

                {gameState.lastEvent && (
                  <p className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 px-3.5 py-2.5 text-xs text-sidebar-fg-strong">
                    {gameState.lastEvent.text}
                  </p>
                )}
              </Panel>
            )}

            {/* Players list + Progress + Voice Mute controls */}
            <Panel className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-sidebar-fg-strong">Players</h3>
                {gameState.roomCode && (
                  <span className="font-mono text-xs font-semibold text-sidebar-fg">
                    Code: {gameState.roomCode}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {gameState.players.map((p, idx) => {
                  const isTurn = gameState.phase === "playing" && idx === gameState.turnIndex;
                  const homeCount = p.tokens.filter((pos) => pos === HOME_GOAL_PROGRESS).length;
                  const v = voiceMap[p.id];
                  const isSelf = onlineConn ? p.id === onlineConn.selfId : false;
                  const selfMuted = isSelf ? voiceMuted || voiceDeafened : Boolean(v?.muted);
                  const latestReaction = [...reactions].reverse().find((r) => r.from === p.id);

                  return (
                    <div
                      key={p.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 transition-colors",
                        isTurn
                          ? "border-primary bg-primary-soft/50"
                          : "border-sidebar-border bg-sidebar-accent/40",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                            speakingIds.includes(p.id) && "ring-2 ring-success ring-offset-1",
                          )}
                          style={{ background: COLOR_STYLE[p.color].fill, color: COLOR_STYLE[p.color].text }}
                        >
                          {p.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-sidebar-fg-strong">
                            {p.name}
                            {isSelf && <span className="font-normal text-sidebar-fg"> (You)</span>}
                            {latestReaction && <span className="ml-1.5">{latestReaction.emoji}</span>}
                          </p>
                          <p className="text-xs text-sidebar-fg">
                            {homeCount}/4 home · {p.control === "bot" ? "Computer" : p.connected ? "Online" : "Offline"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {onlineConn && isSelf && voiceJoined && (
                          <Button
                            size="sm"
                            variant={selfMuted ? "danger" : "outline"}
                            onClick={() => void toggleLudoVoiceMute()}
                          >
                            {selfMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                          </Button>
                        )}
                        {onlineConn && !isSelf && isHost && v?.joined && (
                          <Button
                            size="sm"
                            variant={v.muted ? "danger" : "outline"}
                            onClick={() => void onlineConn.setPlayerVoiceMuted(p.id, !v.muted)}
                          >
                            {v.muted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Emoji reaction bar */}
              <div className="flex items-center justify-between border-t border-sidebar-border pt-2.5">
                <div className="flex items-center gap-1">
                  {REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => sendEmoji(emoji)}
                      className="flex size-8 items-center justify-center rounded-full text-base transition-transform hover:scale-125 hover:bg-sidebar-accent"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <Button variant="ghost" size="sm" onClick={leaveCurrentRoom}>
                  <LogOut className="size-4" aria-hidden />
                  Leave
                </Button>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    );
  }

  /* ==================== RENDER: 4-MODE MENU HUB ==================== */
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Dices}
        tone="games"
        title="Ludo"
        description="Play classic Ludo solo against Computer, Pass & Play with local friends, online with a room code + WebRTC voice chat, or quick match random players."
        privacyNote={null}
      />

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {/* Player Name Banner */}
      <Panel className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-56 flex-1">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Your player name
            <input
              type="text"
              value={playerName}
              maxLength={24}
              onChange={(e) => persistName(e.target.value)}
              placeholder="Enter your name"
              className={toolInputClass}
            />
          </label>
        </div>
        <p className="text-xs text-sidebar-fg">
          Used across Random Online Matchmaking, Friend Rooms, Voice Chat, and VS Computer.
        </p>
      </Panel>

      {/* 4 Game Modes Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Play Online with Friends (Code + Voice) */}
        <Panel className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Link2 className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-sidebar-fg-strong">Play Online with Friends</h3>
                <p className="text-xs text-sidebar-fg">
                  Create or join a private room by code with live WebRTC voice chat.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success">
              <Mic className="size-3" aria-hidden />
              Voice Talk
            </span>
          </div>

          <div className="grid gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                Room name
                <input
                  type="text"
                  value={friendRoomName}
                  maxLength={28}
                  onChange={(e) => setFriendRoomName(e.target.value)}
                  className={toolInputClass}
                />
              </label>
              <OptionGroup<"2" | "3" | "4">
                label="Players"
                value={friendCount}
                onChange={setFriendCount}
                options={[
                  { value: "2", label: "2P" },
                  { value: "3", label: "3P" },
                  { value: "4", label: "4P" },
                ]}
              />
            </div>
            <Button loading={friendBusy} onClick={() => void handleCreateFriendRoom()}>
              <UserPlus className="size-4" aria-hidden />
              Create Friend Room
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2 border-t border-sidebar-border pt-3">
            <label className="min-w-40 flex-1 flex-col gap-1 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
              Join by room code
              <input
                type="text"
                value={joinCode}
                maxLength={6}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. A7K9P2"
                className={cn(toolInputClass, "mt-1 font-mono tracking-widest uppercase")}
              />
            </label>
            <Button variant="outline" loading={friendBusy} onClick={() => void handleJoinFriendRoom()}>
              Join Room
            </Button>
          </div>
        </Panel>

        {/* 2. Play Online with Random People */}
        <Panel className="flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <Globe className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-sidebar-fg-strong">
                    Play Online (Random Match)
                  </h3>
                  <p className="text-xs text-sidebar-fg">
                    Match automatically with other live online players + WebRTC voice chat.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success">
                <Mic className="size-3" aria-hidden />
                Voice Talk
              </span>
            </div>

            <OptionGroup<"2" | "3" | "4">
              label="Match size"
              value={randomCount}
              onChange={setRandomCount}
              options={[
                { value: "2", label: "2 Players" },
                { value: "3", label: "3 Players" },
                { value: "4", label: "4 Players" },
              ]}
            />
          </div>

          <Button size="lg" onClick={() => void handleStartRandomMatch()}>
            <Globe className="size-4" aria-hidden />
            Find Random Match
          </Button>
        </Panel>

        {/* 3. Play vs Local Computer */}
        <Panel className="flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Bot className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-sidebar-fg-strong">Play vs Local Computer</h3>
                <p className="text-xs text-sidebar-fg">
                  Play offline against smart Ludo AI bots with instant turns.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <OptionGroup<"2" | "3" | "4">
                label="Total players"
                value={vsBotCount}
                onChange={setVsBotCount}
                options={[
                  { value: "2", label: "2P" },
                  { value: "3", label: "3P" },
                  { value: "4", label: "4P" },
                ]}
              />
              <OptionGroup<"normal" | "fast">
                label="Bot speed"
                value={botSpeed}
                onChange={setBotSpeed}
                options={[
                  { value: "normal", label: "Normal" },
                  { value: "fast", label: "Fast" },
                ]}
              />
            </div>

            <OptionGroup<LudoColor>
              label="Your color"
              value={vsBotColor}
              onChange={setVsBotColor}
              options={[
                { value: "red", label: "Red" },
                { value: "green", label: "Green" },
                { value: "yellow", label: "Yellow" },
                { value: "blue", label: "Blue" },
              ]}
            />
          </div>

          <Button size="lg" variant="soft" onClick={startVsComputer}>
            <Play className="size-4" aria-hidden />
            Start vs Computer
          </Button>
        </Panel>

        {/* 4. Play with Local Players (Pass & Play) */}
        <Panel className="flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Users className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-sidebar-fg-strong">Play with Local Players</h3>
                <p className="text-xs text-sidebar-fg">
                  Pass &amp; play together on one device with custom player names.
                </p>
              </div>
            </div>

            <OptionGroup<"2" | "3" | "4">
              label="Number of players"
              value={localCount}
              onChange={setLocalCount}
              options={[
                { value: "2", label: "2 Players" },
                { value: "3", label: "3 Players" },
                { value: "4", label: "4 Players" },
              ]}
            />

            <div className="grid gap-2 sm:grid-cols-2">
              {colorsForCount(Number(localCount)).map((color, idx) => {
                const seat = localSeats[idx];
                return (
                  <div
                    key={color}
                    className="flex items-center gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-2"
                  >
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                      style={{ background: COLOR_STYLE[color].fill, color: COLOR_STYLE[color].text }}
                    >
                      {COLOR_STYLE[color].label[0]}
                    </span>
                    <input
                      type="text"
                      value={seat.name}
                      maxLength={20}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocalSeats((prev) => prev.map((s, i) => (i === idx ? { ...s, name: val } : s)));
                      }}
                      className="min-w-0 flex-1 bg-transparent text-xs font-medium text-sidebar-fg-strong outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLocalSeats((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, control: s.control === "human" ? "bot" : "human" } : s,
                          ),
                        )
                      }
                      className="rounded-full bg-sidebar px-2 py-0.5 text-[10px] font-semibold text-sidebar-fg ring-1 ring-sidebar-border"
                    >
                      {seat.control === "human" ? "Human" : "Bot"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <Button size="lg" variant="outline" onClick={startLocalPlayers}>
            <Users className="size-4" aria-hidden />
            Start Local Match
          </Button>
        </Panel>
      </div>
    </div>
  );
}
