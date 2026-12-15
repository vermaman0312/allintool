import Link from "next/link";
import { ArrowRight, CircleCheck, Hand, LogIn, Plus, Timer, Worm } from "lucide-react";
import { getGroup, type SubItem } from "@/lib/nav-data";
import { toneGradient, toneStyle } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { NewBadge, SectionHeading } from "./section-heading";

const FEATURED_HREF = "/games/name-sudoku";

export function GamesSection() {
  const group = getGroup("games");
  const games = group?.children ?? [];
  const featured = games.find((g) => g.href === FEATURED_HREF);
  const others = games.filter((g) => g !== featured);
  if (!group) return null;

  return (
    <section id={group.id} aria-labelledby="games-title" style={toneStyle(group.tone)} className="scroll-mt-6">
      <SectionHeading
        id="games-title"
        eyebrow="Game zone"
        title="Take a break, play a game"
        text="Quick solo classics and live multiplayer with friends, right in your browser."
      />

      <div className="flex flex-col gap-4">
        {featured && <FeaturedGame game={featured} />}
        {others.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-3">
            {others.map((game) => (
              <li key={game.href}>
                <GameCard game={game} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

const FEATURES = [
  "Up to 50 players per room",
  "Same letter for everyone",
  "Unique answers score 10",
  "Play on phone or desktop",
];

function FeaturedGame({ game }: { game: SubItem }) {
  return (
    <article className="grid overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-(--tone)/12 px-2.5 py-1 text-xs font-semibold text-(--tone)">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-(--tone) opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-(--tone)" />
            </span>
            Live multiplayer
          </span>
          {game.isNew && <NewBadge />}
        </div>

        <h3 className="mt-4 text-2xl font-semibold tracking-tight text-sidebar-fg-strong sm:text-3xl">{game.label}</h3>
        <p className="mt-2 max-w-md text-sidebar-fg">
          Name a place, an animal, a fruit and more, all starting with the same letter. Fill your sheet
          first, hit STOP, and see who scored the most.
        </p>

        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm text-sidebar-fg-strong">
              <CircleCheck className="size-4 shrink-0 text-(--tone)" aria-hidden />
              {f}
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href={`${game.href}/create`}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5"
          >
            <Plus className="size-4" aria-hidden />
            Create a room
          </Link>
          <Link
            href={`${game.href}/join`}
            className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-sidebar-border px-6 text-sm font-semibold text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary"
          >
            <LogIn className="size-4" aria-hidden />
            Join with a code
          </Link>
        </div>
      </div>

      <AnswerSheetArt />
    </article>
  );
}

/** Illustration of a filled-in Name Sudoku sheet with a STOP button. */
function AnswerSheetArt() {
  const rows = [
    { cat: "Animal", answer: "Narwhal", pts: 10 },
    { cat: "Movie", answer: "Notting Hill", pts: 10 },
    { cat: "Fruit", answer: "Nectarine", pts: 5 },
    { cat: "Place", answer: "Nepal", pts: 10 },
  ];
  return (
    <div
      aria-hidden
      className={cn(
        "relative isolate flex min-h-[300px] items-center justify-center overflow-hidden bg-linear-135 p-8 select-none",
        toneGradient.games,
      )}
    >
      <div className="absolute -top-20 -right-20 -z-10 size-72 rounded-full bg-white/10" />
      <div className="absolute -bottom-24 -left-16 -z-10 size-64 rounded-full bg-white/5" />

      <div className="w-full max-w-[290px] -rotate-3 rounded-2xl bg-white p-4 text-slate-900 shadow-2xl shadow-black/30 transition-transform duration-500 hover:rotate-0">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-[#15803d] text-2xl font-bold text-white">N</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-semibold tracking-wider whitespace-nowrap text-slate-500 uppercase">Round 2 of 5</p>
            <p className="font-semibold">Letter N</p>
          </div>
          <span className="flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Timer className="size-3.5" />
            0:42
          </span>
        </div>
        <ul>
          {rows.map((r) => (
            <li key={r.cat} className="flex items-center gap-3 border-b border-dashed border-slate-200 py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">{r.cat}</p>
                <p className="truncate text-sm font-medium">{r.answer}</p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  r.pts === 10 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700",
                )}
              >
                +{r.pts}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <span className="absolute right-6 bottom-6 inline-flex rotate-6 items-center gap-1.5 rounded-full bg-[#e5484d] px-4 py-2 text-sm font-bold tracking-wide text-white shadow-xl shadow-black/30">
        <Hand className="size-4" />
        STOP
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function GameCard({ game }: { game: SubItem }) {
  return (
    <Link
      href={game.href}
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar transition-all outline-none hover:-translate-y-1 hover:shadow-xl hover:shadow-(--tone)/10 focus-visible:ring-2 focus-visible:ring-(--tone)/40"
    >
      <div className="relative flex h-36 items-center justify-center overflow-hidden bg-(--tone)/8">
        <div aria-hidden className="absolute -right-8 -bottom-10 size-32 rounded-full bg-(--tone)/10" />
        <GameArt href={game.href} Icon={game.icon} />
      </div>
      <div className="flex flex-1 items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-semibold text-sidebar-fg-strong">
            {game.label}
            {game.isNew && <NewBadge />}
          </h3>
          <p className="mt-0.5 line-clamp-2 text-sm text-sidebar-fg">{game.description}</p>
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--tone)/12 text-(--tone) transition-transform group-hover:translate-x-0.5">
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

/** Small CSS illustrations for the game cards. */
function GameArt({ href, Icon }: { href: string; Icon: SubItem["icon"] }) {
  const art = "relative transition-transform duration-500 group-hover:scale-105";

  if (href.endsWith("/ludo")) {
    const colors = ["#ef4444", "#22c55e", "#3b82f6", "#eab308"];
    return (
      <div aria-hidden className={cn(art, "grid size-24 rotate-6 grid-cols-2 gap-1.5 group-hover:rotate-0")}>
        {colors.map((c) => (
          <span key={c} className="grid grid-cols-2 place-items-center rounded-lg p-2 shadow-md" style={{ background: c }}>
            {[0, 1, 2, 3].map((d) => (
              <span key={d} className="size-2.5 rounded-full bg-white/90" />
            ))}
          </span>
        ))}
      </div>
    );
  }

  if (href.endsWith("/snakes")) {
    return (
      <div aria-hidden className={cn(art, "size-24")}>
        <div className="grid size-full grid-cols-5 overflow-hidden rounded-xl shadow-md">
          {Array.from({ length: 25 }, (_, i) => (
            <span key={i} className={(i + Math.floor(i / 5)) % 2 ? "bg-(--tone)/35" : "bg-(--tone)/15"} />
          ))}
        </div>
        <Worm className="absolute inset-0 m-auto size-14 -rotate-12 text-(--tone) drop-shadow-md" strokeWidth={2.25} />
      </div>
    );
  }

  if (href.endsWith("/sudoku")) {
    const cells = ["5", "", "3", "", "7", "", "1", "", "9"];
    return (
      <div
        aria-hidden
        className={cn(art, "grid size-24 -rotate-3 grid-cols-3 overflow-hidden rounded-xl border-2 border-(--tone)/50 bg-sidebar shadow-md group-hover:rotate-0")}
      >
        {cells.map((n, i) => (
          <span
            key={i}
            className={cn(
              "flex items-center justify-center border border-(--tone)/15 text-lg font-semibold",
              i % 2 ? "text-(--tone)" : "text-sidebar-fg-strong",
            )}
          >
            {n}
          </span>
        ))}
      </div>
    );
  }

  return (
    <span aria-hidden className={cn(art, "flex size-20 items-center justify-center rounded-3xl bg-(--tone)/15 text-(--tone)")}>
      <Icon className="size-10" strokeWidth={1.5} />
    </span>
  );
}
