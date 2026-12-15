import Link from "next/link";
import { Hammer } from "lucide-react";
import { cn } from "@/lib/utils";
import { findRoute, sections } from "@/lib/nav-data";

/**
 * Placeholder body for a tool page. Replace the `<ToolPage />` in a tool's
 * `page.tsx` with the real tool when it's built.
 */
export function ToolPage({ href }: { href: string }) {
  const tool = findRoute(href);
  const Icon = tool.icon ?? Hammer;
  const siblings =
    sections
      .flatMap((s) => s.items)
      .find((item) => item.children?.some((c) => c.href === href))?.children ?? [];

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-8 py-6 text-center">
      <div className="flex flex-col items-center">
        <span className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-lg shadow-primary/25 sm:size-20">
          <Icon className="size-8 sm:size-10" strokeWidth={1.5} aria-hidden />
        </span>
        {tool.parent && (
          <p className="text-[11px] font-medium tracking-wider text-sidebar-label uppercase">
            {tool.parent}
          </p>
        )}
        <h2 className="mt-1 text-2xl font-semibold text-sidebar-fg-strong sm:text-3xl">
          {tool.label}
        </h2>
        <p className="mt-3 max-w-sm text-sidebar-fg">
          This tool is coming soon.
        </p>
      </div>

      {siblings.length > 1 && (
        <nav aria-label={`More in ${tool.parent}`} className="flex flex-wrap justify-center gap-2">
          {siblings.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              aria-current={s.href === href ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm transition-colors",
                s.href === href
                  ? "border-primary bg-primary-soft font-medium text-primary"
                  : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong",
              )}
            >
              <s.icon className="size-4" strokeWidth={1.75} aria-hidden />
              {s.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
