import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { sections } from "@/lib/nav-data";

export default function Home() {
  const groups = sections.flatMap((s) => s.items).filter((i) => i.children);
  const first = groups[1]?.children?.[0] ?? groups[0]?.children?.[0];

  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-app-canvas px-5 py-8 sm:px-8 sm:py-12 lg:px-12">
        <p className="mb-3 inline-flex rounded-md bg-sidebar px-2.5 py-1 text-[10px] font-medium tracking-wider text-sidebar-label uppercase shadow-sm">
          All in one
        </p>
        <h2 className="max-w-xl text-3xl leading-tight font-semibold tracking-tight text-sidebar-fg-strong sm:text-4xl lg:text-5xl">
          Fast &amp;{" "}
          <span className="text-primary underline decoration-2 underline-offset-[6px]">
            Reliable
          </span>{" "}
          tools for every file
        </h2>
        <p className="mt-4 max-w-md text-base text-sidebar-fg sm:text-lg">
          Download, convert and edit video, audio, PDFs and images, generate
          content with AI, and take a break with a game.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {first && (
            <Link
              href={first.href}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-fg shadow-md shadow-primary/25 transition-opacity hover:opacity-90"
            >
              Get Started
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          <a
            href="#tools"
            className="inline-flex h-10 items-center rounded-full border-2 border-primary px-5 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
          >
            Browse Tools
          </a>
        </div>
      </section>

      {/* Tool groups */}
      <section id="tools" className="flex scroll-mt-4 flex-col gap-8">
        {groups.map((group) => (
          <div key={group.id}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <group.icon className="size-4" strokeWidth={1.75} aria-hidden />
              </span>
              <h3 className="text-lg font-semibold text-sidebar-fg-strong">{group.label}</h3>
            </div>
            <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {group.children?.map((tool) => (
                <li key={tool.href}>
                  <Link
                    href={tool.href}
                    className="group flex h-full items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar p-4 transition-all outline-none hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10 focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-fg transition-colors group-hover:bg-primary group-hover:text-primary-fg">
                      <tool.icon className="size-5" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-sidebar-fg-strong">
                      {tool.label}
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-sidebar-fg opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
