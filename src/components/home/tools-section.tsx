import { Fragment } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { groups, type NavItem } from "@/lib/nav-data";
import { sponsoredSlots } from "@/lib/promotions";
import { toneStyle } from "@/lib/tones";
import { AdSlot } from "./ad-slot";
import { NewBadge, SectionHeading } from "./section-heading";

// AI and games get their own showcase sections further down.
const mediaGroups = groups.filter((g) => g.id !== "ai-generator" && g.id !== "games");

/** Insert the sponsored banner after this many tool cards. */
const AD_AFTER = 2;

export function ToolsSection() {
  return (
    <section id="tools" aria-labelledby="tools-title" className="scroll-mt-6">
      <SectionHeading
        id="tools-title"
        eyebrow="Toolbox"
        title="Pick a tool and get going"
        text="Everything for video, audio, PDFs, images, utilities and life management, ready in your browser."
      />

      <CategoryNav />

      <div className="mb-4">
        <AdSlot ad={sponsoredSlots.managementSpotlight} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {mediaGroups.map((group, i) => (
          <Fragment key={group.id}>
            <GroupCard group={group} />
            {i === AD_AFTER - 1 && mediaGroups.length > AD_AFTER && (
              <AdSlot ad={sponsoredSlots.inline} className="lg:col-span-2" />
            )}
          </Fragment>
        ))}
      </div>
    </section>
  );
}

/** Pill links that jump to each category on the page. */
function CategoryNav() {
  return (
    <nav
      aria-label="Jump to a category"
      className="scrollbar-none -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
    >
      {groups.map((group) => (
        <a
          key={group.id}
          href={`#${group.id}`}
          style={toneStyle(group.tone)}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-sidebar-border bg-sidebar pr-3.5 pl-1.5 text-sm font-medium text-sidebar-fg-strong transition-colors hover:border-(--tone)/50 hover:bg-(--tone)/8"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-(--tone)/15 text-(--tone)">
            <group.icon className="size-3.5" strokeWidth={2} aria-hidden />
          </span>
          {group.label}
          <span className="text-xs text-sidebar-label">{group.children?.length}</span>
        </a>
      ))}
    </nav>
  );
}

function GroupCard({ group }: { group: NavItem }) {
  const tools = group.children ?? [];
  const wide = tools.length > 8;

  return (
    <article
      id={group.id}
      aria-labelledby={`${group.id}-title`}
      style={toneStyle(group.tone)}
      className={`relative flex scroll-mt-6 flex-col overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar p-4 transition-shadow hover:shadow-xl hover:shadow-(--tone)/10 sm:p-5 ${
        wide ? "lg:col-span-2" : ""
      }`}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-(--tone) to-transparent" />
      <div aria-hidden className="absolute -top-16 -right-16 size-40 rounded-full bg-(--tone)/8 blur-2xl" />

      <header className="relative mb-3 flex items-start gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/15">
          <group.icon className="size-6" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={`${group.id}-title`} className="text-lg font-semibold text-sidebar-fg-strong">
            {group.label}
          </h3>
          {group.description && <p className="text-sm text-sidebar-fg">{group.description}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-sidebar-accent px-2.5 py-1 text-xs font-medium whitespace-nowrap text-sidebar-fg">
          {tools.length} tools
        </span>
      </header>

      <ul className={`relative -mx-1 ${wide ? "grid gap-x-4 gap-y-0.5 sm:grid-cols-2" : "flex flex-col gap-0.5"}`}>
        {tools.map((tool) => (
          <li key={tool.href}>
            <Link
              href={tool.href}
              className="group/tool flex items-center gap-3 rounded-2xl p-2.5 transition-colors outline-none hover:bg-(--tone)/6 focus-visible:ring-2 focus-visible:ring-(--tone)/40"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-accent text-sidebar-fg transition-colors group-hover/tool:bg-(--tone)/15 group-hover/tool:text-(--tone)">
                <tool.icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium text-sidebar-fg-strong">{tool.label}</span>
                  {tool.isNew && <NewBadge />}
                </span>
                <span className="line-clamp-2 text-sm text-sidebar-fg">{tool.description}</span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 -translate-x-1 text-(--tone) opacity-0 transition-all group-hover/tool:translate-x-0 group-hover/tool:opacity-100 group-focus-visible/tool:opacity-100"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
