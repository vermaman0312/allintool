import Link from "next/link";
import { ArrowRight, FileVideo, Gamepad2 } from "lucide-react";
import { appDescription, appName, appSubtitle, getGroup, groups, newTools } from "@/lib/nav-data";
import { toneStyle } from "@/lib/tones";
import { Greeting } from "./greeting";

const toolCount = groups.filter((g) => g.id !== "games").reduce((n, g) => n + (g.children?.length ?? 0), 0);
const gameCount = getGroup("games")?.children?.length ?? 0;

export function Hero() {
  const firstTool = groups[0]?.children?.[0];
  // Announce a new game if there is one, otherwise the first new tool.
  const launch = newTools.find((n) => n.group.id === "games") ?? newTools[0];

  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-sidebar-border bg-app-canvas">
      {/* Background: colour glows and a faint dot grid */}
      <div aria-hidden className="absolute -top-32 -right-24 -z-10 size-96 rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden className="absolute -bottom-40 left-1/4 -z-10 size-80 rounded-full bg-(--tone-ai)/15 blur-3xl" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(var(--sidebar-line)_1px,transparent_1px)] mask-radial-from-0% mask-radial-to-70% mask-radial-at-top-right bg-size-[22px_22px]"
      />

      <div className="grid items-center gap-10 px-5 py-8 sm:px-8 sm:py-12 xl:grid-cols-[minmax(0,1fr)_380px] xl:px-12 2xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0">
          <Greeting />

          <p className="mt-2 inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase">
            <span>{appName}</span>
            <span aria-hidden className="text-sidebar-label">·</span>
            <span className="text-sidebar-fg-strong">{appSubtitle}</span>
          </p>

          {launch && (
            <Link
              href={launch.tool.href}
              className="group mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-sidebar-border bg-sidebar/80 py-1 pr-3 pl-1 text-xs shadow-sm backdrop-blur transition-colors hover:border-primary/40 sm:text-sm"
            >
              <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wider text-primary-fg uppercase">
                New
              </span>
              <span className="truncate text-sidebar-fg-strong">
                {launch.tool.promo?.title ?? `${launch.tool.label} is here`}
              </span>
              <ArrowRight className="size-3.5 shrink-0 text-sidebar-fg transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          )}

          <h2 className="mt-5 text-[2.1rem] leading-[1.08] font-semibold tracking-tight text-balance text-sidebar-fg-strong sm:text-5xl xl:text-[3.5rem]">
            Every file tool you need,{" "}
            <span className="bg-linear-to-r from-primary via-(--tone-ai) to-(--tone-video) bg-clip-text text-transparent">
              all in one place
            </span>
          </h2>
          <p className="mt-4 max-w-xl text-base text-sidebar-fg sm:text-lg">
            {appDescription}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            {firstTool && (
              <Link
                href={firstTool.href}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg shadow-lg shadow-primary/30 transition-transform hover:-translate-y-0.5"
              >
                Get Started
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
            <a
              href="#tools"
              className="inline-flex h-11 items-center rounded-full border-2 border-primary px-6 text-sm font-semibold text-primary transition-colors hover:bg-primary-soft"
            >
              Browse Tools
            </a>
            <a
              href="#games"
              className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-sidebar-fg-strong transition-colors hover:bg-sidebar-accent"
            >
              <Gamepad2 className="size-4" aria-hidden />
              Play a game
            </a>
          </div>

          <dl className="mt-8 grid max-w-md grid-cols-3 divide-x divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar/70 shadow-sm backdrop-blur">
            <Stat value={toolCount} label="Tools" />
            <Stat value={gameCount} label="Games" />
            <Stat value={50} label="Players / room" />
          </dl>
        </div>

        <HeroArt />
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse items-center px-2 py-3 text-center">
      <dt className="truncate text-[11px] text-sidebar-fg sm:text-xs">{label}</dt>
      <dd className="text-xl font-semibold text-sidebar-fg-strong sm:text-2xl">{value}</dd>
    </div>
  );
}

/** Decorative collage: floating category tiles around a mock conversion card. */
function HeroArt() {
  const tiles = groups.map((g, i) => ({ group: g, ...TILE_SPOTS[i % TILE_SPOTS.length] }));

  return (
    <div aria-hidden className="relative hidden h-[380px] select-none xl:block">
      {tiles.map(({ group, className, delay }) => (
        <div
          key={group.id}
          style={{ ...toneStyle(group.tone), animationDelay: delay }}
          className={`absolute flex size-14 animate-float items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar shadow-lg shadow-black/5 motion-reduce:animate-none ${className}`}
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone)">
            <group.icon className="size-5" strokeWidth={1.75} />
          </span>
        </div>
      ))}

      {/* Mock "converting" card */}
      <div
        style={toneStyle("video")}
        className="absolute top-[72px] right-10 left-10 rounded-3xl border border-sidebar-border bg-sidebar p-5 shadow-2xl shadow-primary/10"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone)">
            <FileVideo className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-sidebar-fg-strong">holiday-trip.mov</p>
            <p className="text-xs text-sidebar-fg">Converting to MP4 · 1080p</p>
          </div>
          <span className="text-sm font-semibold text-(--tone)">72%</span>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-sidebar-accent">
          <div className="h-full w-[72%] rounded-full bg-linear-to-r from-(--tone) to-(--tone-ai)" />
        </div>
        <div className="mt-4 flex gap-2">
          {["MP4", "1080p", "48 MB"].map((t) => (
            <span key={t} className="rounded-full bg-sidebar-accent px-2.5 py-1 text-[11px] font-medium text-sidebar-fg">
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Mock game room card */}
      <div
        style={toneStyle("games")}
        className="absolute right-4 bottom-14 left-14 flex items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar p-3 shadow-xl shadow-black/5"
      >
        <span className="flex size-10 items-center justify-center rounded-xl bg-(--tone) text-lg font-bold text-white">N</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-sidebar-fg-strong">Name Sudoku</p>
          <p className="text-xs text-sidebar-fg">Room live · 5 players</p>
        </div>
        <div className="flex -space-x-2">
          {["#3b4fd8", "#e11d58", "#f59e0b"].map((c, i) => (
            <span
              key={c}
              className="flex size-7 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-sidebar"
              style={{ background: c }}
            >
              {"ASR"[i]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Where the floating category tiles sit around the cards.
const TILE_SPOTS = [
  { className: "top-0 left-4", delay: "0s" },
  { className: "top-2 right-2", delay: "1.2s" },
  { className: "top-[46%] -left-2", delay: "2.4s" },
  { className: "top-[40%] -right-3", delay: "0.6s" },
  { className: "bottom-0 left-8", delay: "1.8s" },
  { className: "-bottom-1 right-4", delay: "3s" },
];
