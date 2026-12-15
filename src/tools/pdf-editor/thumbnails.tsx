"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/utils";
import type { PageMeta } from "./page-view";

const THUMB_WIDTH = 112;

/** Page thumbnails for quick navigation (large screens). */
export function Thumbnails({
  doc,
  pages,
  current,
  editedPages,
  onGo,
}: {
  doc: PDFDocumentProxy;
  pages: PageMeta[];
  current: number;
  editedPages: Set<number>;
  onGo: (index: number) => void;
}) {
  return (
    <nav aria-label="Pages" className="scrollbar-themed flex max-h-full flex-col gap-3 overflow-y-auto p-1 pr-2">
      {pages.map((p) => (
        <button
          key={p.index}
          type="button"
          onClick={() => onGo(p.index)}
          aria-label={`Go to page ${p.index + 1}`}
          aria-current={current === p.index ? "page" : undefined}
          className="group flex flex-col items-center gap-1.5 rounded-xl p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Thumb doc={doc} page={p} active={current === p.index} />
          <span className={cn("flex items-center gap-1 text-xs font-medium", current === p.index ? "text-primary" : "text-sidebar-fg")}>
            {p.index + 1}
            {editedPages.has(p.index) && <span className="size-1.5 rounded-full bg-primary" aria-label="edited" />}
          </span>
        </button>
      ))}
    </nav>
  );
}

function Thumb({ doc, page, active }: { doc: PDFDocumentProxy; page: PageMeta; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const height = (page.height / page.width) * THUMB_WIDTH;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const p = await doc.getPage(page.index + 1);
      if (cancelled || !ref.current) return;
      const viewport = p.getViewport({ scale: (THUMB_WIDTH * 2) / page.width });
      ref.current.width = Math.floor(viewport.width);
      ref.current.height = Math.floor(viewport.height);
      const t = p.render({ canvas: ref.current, viewport, background: "#ffffff" });
      task = t;
      await t.promise.catch(() => {});
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, visible]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn(
        "rounded-md bg-white shadow-sm ring-2 transition-shadow",
        active ? "ring-primary" : "ring-transparent group-hover:ring-primary/40",
      )}
      style={{ width: THUMB_WIDTH, height }}
    />
  );
}
