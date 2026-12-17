"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { ArrowRight, History, LoaderCircle, LogIn, Plus, RotateCcw } from "lucide-react";
import { GAME_TITLE } from "../../shared/constants";
import {
  forgetSession,
  getCurrentRoom,
  getHistory,
  getSession,
} from "../../services/storage/storage";
import { GameLogo } from "../common/game-logo";
import { Button, Card } from "../common/ui";

const BASE = "/games/name-sudoku";

const steps = [
  { title: "Create or join", text: "Start a private room and share its code, or join a friend's." },
  { title: "Get a letter", text: "Everyone receives the same letter at the same moment." },
  { title: "Fill your sheet", text: "Write an answer for each category. Nobody can see yours." },
  { title: "Shout STOP", text: "First to finish presses STOP. Unique answers score 10, shared 5." },
];

export function NameSudokuHome() {
  use(browser("Reads saved games and the current room from localStorage."));
  const [resumeCode, setResumeCode] = useState(() => {
    const code = getCurrentRoom();
    return code && getSession(code) ? code : null;
  });
  const [navTarget, setNavTarget] = useState<"create" | "join" | "rejoin" | null>(null);
  const historyCount = getHistory().length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 sm:gap-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-app-canvas px-5 py-10 text-center sm:px-10 sm:py-14">
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <GameLogo size="lg" />
          <h2 className="mt-6 text-3xl font-semibold tracking-tight text-sidebar-fg-strong sm:text-5xl">
            {GAME_TITLE}
          </h2>
          <p className="mt-3 text-base text-sidebar-fg sm:text-lg">
            The classic <strong className="font-medium text-sidebar-fg-strong">Name · Place · Animal · Thing</strong>{" "}
            paper game — now online with friends, in real time.
          </p>
          <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href={`${BASE}/create`}
              onClick={() => setNavTarget("create")}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-base font-medium text-primary-fg shadow-md shadow-primary/25 transition-opacity hover:opacity-90"
            >
              {navTarget === "create" ? (
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
              ) : (
                <Plus className="size-5" aria-hidden />
              )}
              {navTarget === "create" ? "Opening…" : "Create New Game"}
            </Link>
            <Link
              href={`${BASE}/join`}
              onClick={() => setNavTarget("join")}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border-2 border-primary bg-sidebar/60 px-7 text-base font-medium text-primary transition-colors hover:bg-primary-soft"
            >
              {navTarget === "join" ? (
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
              ) : (
                <LogIn className="size-5" aria-hidden />
              )}
              {navTarget === "join" ? "Opening…" : "Join Game"}
            </Link>
          </div>
        </div>
      </section>

      {resumeCode && (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <RotateCcw className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-medium text-sidebar-fg-strong">You have a game in progress</p>
              <p className="text-sm text-sidebar-fg">
                Room <span className="font-mono font-semibold tracking-wider">{resumeCode}</span>
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="md"
              className="flex-1 sm:flex-none"
              onClick={() => {
                forgetSession(resumeCode);
                setResumeCode(null);
              }}
            >
              Dismiss
            </Button>
            <Link
              href={`${BASE}/room?code=${resumeCode}`}
              onClick={() => setNavTarget("rejoin")}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-fg hover:opacity-90 sm:flex-none"
            >
              {navTarget === "rejoin" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
              {navTarget === "rejoin" ? "Rejoining…" : "Rejoin"}
              {navTarget !== "rejoin" && <ArrowRight className="size-4" aria-hidden />}
            </Link>
          </div>
        </Card>
      )}

      {/* How to play */}
      <section aria-labelledby="how-to-play">
        <h3 id="how-to-play" className="mb-3 text-lg font-semibold text-sidebar-fg-strong">
          How to play
        </h3>
        <ol className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-sidebar-border bg-sidebar p-4">
              <span className="mb-3 flex size-8 items-center justify-center rounded-lg bg-primary-soft text-sm font-semibold text-primary">
                {i + 1}
              </span>
              <p className="font-medium text-sidebar-fg-strong">{step.title}</p>
              <p className="mt-1 text-sm text-sidebar-fg">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <Link
        href={`${BASE}/history`}
        className="group flex items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar p-4 transition-colors hover:border-primary/40"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-accent text-sidebar-fg group-hover:bg-primary group-hover:text-primary-fg">
          <History className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-sidebar-fg-strong">Game history</span>
          <span className="block text-sm text-sidebar-fg">
            {historyCount ? `${historyCount} finished game${historyCount === 1 ? "" : "s"} saved on this device` : "Finished games are saved on this device"}
          </span>
        </span>
        <ArrowRight className="size-4 text-sidebar-fg" aria-hidden />
      </Link>
    </div>
  );
}
