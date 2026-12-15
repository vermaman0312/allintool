import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { getGroup } from "@/lib/nav-data";
import { toneGradient } from "@/lib/tones";
import { cn } from "@/lib/utils";

/** Bold gradient showcase for the AI tools. */
export function AiSection() {
  const group = getGroup("ai-generator");
  const tools = group?.children ?? [];
  if (!group || tools.length === 0) return null;

  return (
    <section
      id={group.id}
      aria-labelledby="ai-title"
      className={cn(
        "relative isolate scroll-mt-6 overflow-hidden rounded-3xl bg-linear-135 p-6 text-white sm:p-8 lg:p-10",
        toneGradient.ai,
      )}
    >
      <div aria-hidden className="absolute -top-24 -left-20 -z-10 size-80 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="absolute -right-24 -bottom-32 -z-10 size-96 rounded-full bg-[#f472b6]/30 blur-3xl" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(rgb(255_255_255/0.06)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.06)_1px,transparent_1px)] mask-radial-from-0% mask-radial-to-80% mask-radial-at-right bg-size-[32px_32px]"
      />

      <div className="grid items-center gap-8 2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wider uppercase ring-1 ring-white/25">
            <Sparkles className="size-3.5" aria-hidden />
            {group.label}
          </span>
          <h2 id="ai-title" className="mt-4 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Create anything with AI
          </h2>
          <p className="mt-3 max-w-md text-white/85 sm:text-lg">
            Describe what you want and get images, short videos or ready-to-post writing in seconds.
          </p>
          <Link
            href={tools[0].href}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-slate-900 shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5"
          >
            Start creating
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <ul className="grid gap-3 sm:grid-cols-3">
          {tools.map((tool) => (
            <li key={tool.href}>
              <Link
                href={tool.href}
                className="group flex h-full items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur-md transition-all outline-none hover:-translate-y-1 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white sm:flex-col sm:items-stretch sm:gap-0 sm:p-5"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                  <tool.icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                {/* Phones: compact row. Larger screens: tall tile. */}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold sm:mt-4">{tool.label}</span>
                  <span className="mt-0.5 flex-1 text-sm text-white/80 sm:mt-1">{tool.description}</span>
                  <span className="mt-4 hidden items-center gap-1.5 text-sm font-semibold sm:inline-flex">
                    Try it
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 sm:hidden" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
