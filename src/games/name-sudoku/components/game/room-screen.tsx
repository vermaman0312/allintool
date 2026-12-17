"use client";

import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, ServerCrash } from "lucide-react";
import { retryConnection, useGameRoom } from "../../hooks/use-game-room";
import { leaveVoiceChat, useVoiceChat } from "../../hooks/use-voice-chat";
import { api, disconnectSocket } from "../../services/socket/socket-client";
import { forgetHostRoom, forgetSession, getSession } from "../../services/storage/storage";
import { useGameStore } from "../../store/game-store";
import { AnswerSheet } from "../answer-sheet/answer-sheet";
import { Button, Card, Spinner } from "../common/ui";
import { LobbyScreen } from "../lobby/lobby-screen";
import { FinalResults } from "../scoreboard/final-results";
import { RoundResults } from "../scoreboard/round-results";
import { ConnectionBanner, Notices, ReactionLayer, RoundCueOverlay } from "./overlays";
import { VoiceChatBar } from "./voice-bar";

function Problem({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="mx-auto flex w-full max-w-md flex-col items-center gap-3 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-danger-soft text-danger">
        <ServerCrash className="size-6" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold text-sidebar-fg-strong">{title}</h2>
      <p className="text-sm text-sidebar-fg">{children}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {action}
        <Link
          href="/games/name-sudoku"
          className="inline-flex h-10 items-center rounded-full border-2 border-primary px-5 text-sm font-medium text-primary hover:bg-primary-soft"
        >
          Back to Name Sudoku
        </Link>
      </div>
    </Card>
  );
}

/** A new phase (lobby → sheet → results → final) starts at the top. */
function ScrollToTopOn({ phase }: { phase: string }) {
  useEffect(() => {
    document.querySelector("main")?.scrollTo({ top: 0 });
  }, [phase]);
  return null;
}

/** The game room: shows the screen for the current phase. */
export function RoomScreen() {
  use(browser("The room session (player id + token) is stored in localStorage."));
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("code") ?? "").toUpperCase();
  const hasSession = !!code && !!getSession(code);

  useGameRoom(code, hasSession);

  const snapshot = useGameStore((s) => s.snapshot);
  const connection = useGameStore((s) => s.connection);
  const fatal = useGameStore((s) => s.fatal);
  const [leaving, setLeaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  useVoiceChat(Boolean(snapshot && snapshot.room.roomCode === code && !fatal));

  async function leave(to = "/games/name-sudoku") {
    if (leaving) return;
    setLeaving(true);
    try {
      leaveVoiceChat();
      await api.leaveRoom();
      forgetSession(code);
      forgetHostRoom(code);
      disconnectSocket();
      useGameStore.getState().reset();
      router.push(to);
    } catch {
      setLeaving(false);
    }
  }

  if (!code) {
    return <Problem title="No room selected">Open a game from the Name Sudoku page or join one with a code.</Problem>;
  }
  if (!hasSession) {
    return (
      <Problem
        title="You're not in this room yet"
        action={
          <Link
            href={`/games/name-sudoku/join?code=${code}`}
            className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-fg hover:opacity-90"
          >
            Join room {code}
          </Link>
        }
      >
        Enter your name to join room <strong>{code}</strong>.
      </Problem>
    );
  }
  if (fatal) {
    return <Problem title="This game isn't available">{fatal}</Problem>;
  }
  if (!snapshot || snapshot.room.roomCode !== code) {
    if (connection === "offline") {
      return (
        <Problem
          title="Can't connect to the room"
          action={
            <Button
              loading={retrying}
              onClick={() => {
                setRetrying(true);
                retryConnection();
                setTimeout(() => setRetrying(false), 1200);
              }}
            >
              {!retrying && <RefreshCw className="size-4" aria-hidden />}
              {retrying ? "Retrying…" : "Try again"}
            </Button>
          }
        >
          Make sure the host still has this game open and check your internet connection, then try again.
        </Problem>
      );
    }
    return <Spinner label={`Joining room ${code}…`} />;
  }

  const { room, me } = snapshot;
  const round = room.rounds.at(-1);
  const showFinal = room.status === "finished" && Boolean(room.finalResultsOpen);

  let screen: React.ReactNode;
  if (room.status === "lobby" || !round) {
    screen = <LobbyScreen snapshot={snapshot} leaving={leaving} onLeave={() => void leave()} />;
  } else if (showFinal) {
    screen = (
      <FinalResults
        room={room}
        me={me}
        live
        isHost={room.hostPlayerId === me}
        leaving={leaving}
        onLeave={(to) => void leave(to)}
        onPlayAgain={async () => {
          const res = await api.playAgain();
          return res.ok ? null : res.error;
        }}
      />
    );
  } else if (round.status === "active") {
    screen = <AnswerSheet key={round.roundId} snapshot={snapshot} round={round} />;
  } else {
    screen = (
      <RoundResults
        snapshot={snapshot}
        round={round}
        leaving={leaving}
        onShowFinal={async () => {
          const res = await api.showFinalResults();
          return res.ok ? null : res.error;
        }}
        onLeave={() => void leave()}
      />
    );
  }

  const inLobby = room.status === "lobby" || !round;

  return (
    <div className="flex flex-col gap-4">
      <ScrollToTopOn phase={`${room.status}:${round?.roundId}:${round?.status}:${showFinal}`} />
      <ConnectionBanner />
      {!inLobby && <VoiceChatBar />}
      {screen}
      <RoundCueOverlay />
      <ReactionLayer />
      <Notices />
    </div>
  );
}
