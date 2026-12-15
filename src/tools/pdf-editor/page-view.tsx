"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { cn } from "@/lib/utils";
import type { TextLine } from "./extract";
import { cssStack, type DocFont } from "./fonts";
import type { Box, EditorObject, ShapeObject, TextObject, Tool } from "./model";
import { LINE_HEIGHT } from "./save";

export type PageMeta = { index: number; width: number; height: number };
export type SampledColors = { text: string; background: string };

type Props = {
  doc: PDFDocumentProxy;
  meta: PageMeta;
  zoom: number;
  tool: Tool;
  lines: TextLine[] | undefined;
  replaced: Set<string>;
  objects: EditorObject[];
  fonts: Map<string, DocFont>;
  selectedId: string | null;
  editingId: string | null;
  onRendered: (index: number, page: PDFPageProxy) => void;
  onEditLine: (line: TextLine, colors: SampledColors) => void;
  onSelect: (id: string | null) => void;
  onStartEditing: (id: string) => void;
  onCommitText: (id: string, text: string) => void;
  onChange: (id: string, patch: Partial<EditorObject>) => void;
  onAddText: (page: number, x: number, y: number) => void;
  onAddShape: (page: number, kind: ShapeObject["kind"], box: Box) => void;
};

type Gesture =
  | { kind: "move"; id: string; startX: number; startY: number; dx: number; dy: number; moved: boolean; wasSelected: boolean }
  | { kind: "resize"; id: string; startX: number; startY: number; dx: number; dy: number; keepRatio: boolean }
  | { kind: "draw"; startX: number; startY: number; x: number; y: number };

/** One PDF page: the rendered canvas plus editable layers on top. */
export function PageView(props: Props) {
  const { doc, meta, zoom, tool, lines, replaced, objects, selectedId, editingId } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderScale = useRef(0);
  const [near, setNear] = useState(false);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const cbRef = useRef(props);
  useEffect(() => {
    cbRef.current = props;
  });

  // Render only pages near the screen; free far-away canvases.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near) {
      canvas.width = canvas.height = 0;
      renderScale.current = 0;
      return;
    }
    let task: RenderTask | null = null;
    let cancelled = false;
    // Wait a moment so quick zoom clicks don't render every step.
    const timer = setTimeout(async () => {
      const page = await doc.getPage(meta.index + 1);
      if (cancelled) return;
      const scale = zoom * Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale });
      const off = document.createElement("canvas");
      off.width = Math.floor(viewport.width);
      off.height = Math.floor(viewport.height);
      task = page.render({ canvas: off, viewport, background: "#ffffff" });
      try {
        await task.promise;
      } catch {
        return; // cancelled by a newer render
      }
      if (cancelled) return;
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.getContext("2d")?.drawImage(off, 0, 0);
      off.width = off.height = 0;
      renderScale.current = scale;
      cbRef.current.onRendered(meta.index, page);
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [doc, meta.index, near, zoom]);

  /* ---------- helpers ---------- */

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  };

  /** Reads the text and background colours under a box from the canvas. */
  const sample = (box: Box): SampledColors => {
    const canvas = canvasRef.current;
    const s = renderScale.current;
    const fallback = { text: "#000000", background: "#ffffff" };
    if (!canvas || !s) return fallback;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    const pad = 3;
    const x = Math.max(0, Math.floor((box.x - pad) * s));
    const y = Math.max(0, Math.floor((box.y - pad) * s));
    const w = Math.min(canvas.width - x, Math.ceil((box.w + pad * 2) * s));
    const h = Math.min(canvas.height - y, Math.ceil((box.h + pad * 2) * s));
    if (w <= 0 || h <= 0) return fallback;
    const { data } = ctx.getImageData(x, y, w, h);

    // Background: the most common colour around the edge of the box.
    const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
    const edge = (px: number, py: number) => {
      const i = (py * w + px) * 4;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      c.n++;
      c.r += data[i];
      c.g += data[i + 1];
      c.b += data[i + 2];
      counts.set(key, c);
    };
    for (let px = 0; px < w; px++) {
      edge(px, 0);
      edge(px, h - 1);
    }
    for (let py = 0; py < h; py++) {
      edge(0, py);
      edge(w - 1, py);
    }
    const bg = [...counts.values()].sort((a, b) => b.n - a.n)[0];
    const br = bg.r / bg.n;
    const bgG = bg.g / bg.n;
    const bb = bg.b / bg.n;

    // Text: the pixel that differs most from the background.
    let best = 0;
    let tr = 0;
    let tg = 0;
    let tb = 0;
    for (let i = 0; i < data.length; i += 4) {
      const d = Math.abs(data[i] - br) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bb);
      if (d > best) {
        best = d;
        tr = data[i];
        tg = data[i + 1];
        tb = data[i + 2];
      }
    }
    const hex = (r: number, g: number, b: number) =>
      `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    return { background: hex(br, bgG, bb), text: best > 60 ? hex(tr, tg, tb) : fallback.text };
  };

  /* ---------- gestures ---------- */

  const startObjectGesture = (e: React.PointerEvent, obj: EditorObject, kind: "move" | "resize") => {
    if (e.button !== 0 || editingId === obj.id) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = toPage(e);
    if (kind === "move") {
      setGesture({ kind, id: obj.id, startX: p.x, startY: p.y, dx: 0, dy: 0, moved: false, wasSelected: selectedId === obj.id });
      props.onSelect(obj.id);
    } else {
      setGesture({ kind, id: obj.id, startX: p.x, startY: p.y, dx: 0, dy: 0, keepRatio: obj.kind === "image" });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!gesture) return;
    const p = toPage(e);
    if (gesture.kind === "draw") setGesture({ ...gesture, x: p.x, y: p.y });
    else {
      const dx = p.x - gesture.startX;
      const dy = p.y - gesture.startY;
      if (gesture.kind === "move") setGesture({ ...gesture, dx, dy, moved: gesture.moved || Math.hypot(dx, dy) * zoom > 3 });
      else setGesture({ ...gesture, dx, dy });
    }
  };

  const onPointerUp = () => {
    const g = gesture;
    setGesture(null);
    if (!g) return;
    if (g.kind === "draw") {
      const box = normBox(g.startX, g.startY, g.x, g.y);
      if (box.w > 3 && box.h > 3 && (tool === "whiteout" || tool === "highlight")) props.onAddShape(meta.index, tool, box);
      return;
    }
    const obj = objects.find((o) => o.id === g.id);
    if (!obj) return;
    if (g.kind === "move") {
      if (g.moved) {
        props.onChange(obj.id, obj.kind === "text" ? { x: obj.x + g.dx, baseline: obj.baseline + g.dy } : { x: obj.x + g.dx, y: obj.y + g.dy });
      } else if (obj.kind === "text" && g.wasSelected) {
        props.onStartEditing(obj.id);
      }
    } else if (obj.kind !== "text") {
      props.onChange(obj.id, resized(obj, g.dx, g.dy, g.keepRatio));
    }
  };

  const onSurfaceDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (tool === "whiteout" || tool === "highlight") {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const p = toPage(e);
      setGesture({ kind: "draw", startX: p.x, startY: p.y, x: p.x, y: p.y });
    }
  };
  const onSurfaceClick = (e: React.MouseEvent) => {
    if (tool === "text") {
      const p = toPage(e);
      props.onAddText(meta.index, p.x, p.y);
    } else if (tool === "edit") {
      props.onSelect(null);
    }
  };

  /* ---------- render ---------- */

  const drawBox = gesture?.kind === "draw" ? normBox(gesture.startX, gesture.startY, gesture.x, gesture.y) : null;
  const drawing = tool === "whiteout" || tool === "highlight";

  return (
    <div
      ref={wrapRef}
      data-page={meta.index}
      className="relative shrink-0 overflow-hidden bg-white shadow-lg shadow-black/10 ring-1 ring-black/5 select-none"
      style={{ width: meta.width * zoom, height: meta.height * zoom }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setGesture(null)}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden />

      {/* Click target for empty areas: deselect, add text, draw shapes */}
      <div
        className={cn(
          "absolute inset-0",
          tool === "text" && "cursor-text",
          drawing && "cursor-crosshair touch-none",
        )}
        onPointerDown={onSurfaceDown}
        onClick={onSurfaceClick}
      />

      {/* Existing text lines (edit tool) */}
      {tool === "edit" &&
        lines?.map((line) =>
          replaced.has(line.id) ? null : (
            <button
              key={line.id}
              type="button"
              title="Click to edit"
              aria-label={`Edit text: ${line.text}`}
              onClick={(e) => {
                e.stopPropagation();
                props.onEditLine(line, sample(lineBox(line)));
              }}
              className="absolute cursor-text rounded-[2px] outline-1 outline-offset-1 outline-transparent transition-colors hover:bg-primary/10 hover:outline-primary/70 hover:outline-dashed focus-visible:bg-primary/10 focus-visible:outline-primary"
              style={boxStyle(lineBox(line), zoom)}
            />
          ),
        )}

      {/* Edits and additions, in stacking order */}
      {objects.map((obj) => {
        const g = gesture && "id" in gesture && gesture.id === obj.id ? gesture : null;
        const selected = selectedId === obj.id;
        if (obj.kind === "text") {
          const moved = g?.kind === "move" ? { ...obj, x: obj.x + g.dx, baseline: obj.baseline + g.dy } : obj;
          return (
            <TextView
              key={obj.id}
              obj={moved}
              zoom={zoom}
              fonts={props.fonts}
              selected={selected}
              editing={editingId === obj.id}
              onPointerDown={(e) => startObjectGesture(e, obj, "move")}
              onDoubleClick={() => props.onStartEditing(obj.id)}
              onCommit={(text) => props.onCommitText(obj.id, text)}
            />
          );
        }
        let box: Box = obj;
        if (g?.kind === "move") box = { ...obj, x: obj.x + g.dx, y: obj.y + g.dy };
        if (g?.kind === "resize") box = { ...obj, ...resized(obj, g.dx, g.dy, g.keepRatio) };
        return (
          <div
            key={obj.id}
            role="button"
            tabIndex={-1}
            aria-label={obj.kind === "image" ? "Image" : obj.kind === "whiteout" ? "Whiteout" : "Highlight"}
            onPointerDown={(e) => startObjectGesture(e, obj, "move")}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "absolute touch-none",
              selected ? "cursor-move outline-2 outline-primary" : "cursor-pointer hover:outline-1 hover:outline-primary/60",
              obj.kind === "highlight" && "mix-blend-multiply",
            )}
            style={{
              ...boxStyle(box, zoom),
              background: obj.kind === "image" ? undefined : obj.color,
              opacity: obj.kind === "highlight" ? 0.4 : undefined,
            }}
          >
            {obj.kind === "image" && (
              // eslint-disable-next-line @next/next/no-img-element -- user's own image
              <img src={obj.url} alt="" draggable={false} className="pointer-events-none size-full object-fill" />
            )}
            {selected && (
              <span
                role="presentation"
                onPointerDown={(e) => startObjectGesture(e, obj, "resize")}
                className="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-primary shadow"
              />
            )}
          </div>
        );
      })}

      {drawBox && (
        <div
          className={cn("pointer-events-none absolute border border-dashed border-primary", tool === "highlight" ? "bg-yellow-300/40" : "bg-white/80")}
          style={boxStyle(drawBox, zoom)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Text object                                                         */
/* ------------------------------------------------------------------ */

function TextView({
  obj,
  zoom,
  fonts,
  selected,
  editing,
  onPointerDown,
  onDoubleClick,
  onCommit,
}: {
  obj: TextObject;
  zoom: number;
  fonts: Map<string, DocFont>;
  selected: boolean;
  editing: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onDoubleClick: () => void;
  onCommit: (text: string) => void;
}) {
  const doc = obj.font.kind === "doc" ? fonts.get(obj.font.key) : undefined;
  const top = obj.baseline - textTopOffset(obj);
  const style: React.CSSProperties = {
    left: obj.x * zoom,
    top: top * zoom,
    fontSize: obj.size * zoom,
    lineHeight: LINE_HEIGHT,
    fontFamily: cssStack(doc, obj.font.variant),
    // The PDF's own font already has its weight; only style look-alikes.
    fontWeight: doc ? "normal" : obj.font.variant.weight,
    fontStyle: !doc && obj.font.variant.italic ? "italic" : "normal",
    color: obj.color,
  };

  return (
    <>
      {obj.source && (
        <div className="pointer-events-none absolute" style={{ ...boxStyle(obj.source.cover, zoom), background: obj.source.background }} />
      )}
      {editing ? (
        <EditableText text={obj.text} style={style} onCommit={onCommit} />
      ) : (
        <div
          role="button"
          tabIndex={-1}
          aria-label={`Text: ${obj.text || "empty"}`}
          onPointerDown={onPointerDown}
          onDoubleClick={onDoubleClick}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "absolute touch-none whitespace-pre",
            selected ? "cursor-move outline-2 outline-offset-2 outline-primary" : "cursor-pointer hover:outline-1 hover:outline-offset-2 hover:outline-primary/60",
            !obj.text && "min-w-4 bg-primary/5 outline-1 outline-dashed outline-primary/40",
          )}
          style={style}
        >
          {obj.text || " "}
        </div>
      )}
    </>
  );
}

function EditableText({ text, style, onCommit }: { text: string; style: React.CSSProperties; onCommit: (text: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.textContent = text;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    // Only on mount: the element owns its text while editing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = () => {
    if (done.current || !ref.current) return;
    done.current = true;
    onCommit(ref.current.innerText.replace(/\n$/, "").replaceAll(String.fromCharCode(160), " "));
  };

  return (
    <div
      ref={ref}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      aria-multiline="true"
      aria-label="Edit text"
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation(); // don't trigger editor shortcuts while typing
        if (e.key === "Escape") ref.current?.blur();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-10 min-w-4 cursor-text whitespace-pre bg-white/60 outline-2 outline-offset-2 outline-primary select-text"
      style={style}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

/** Distance from the top of the CSS line box to the baseline. */
export function textTopOffset(obj: { size: number; ascent: number; descent: number }) {
  const content = obj.ascent - obj.descent;
  return ((LINE_HEIGHT - content) / 2 + obj.ascent) * obj.size;
}

/** The area an original line covers (used for the click target and cover). */
export function lineBox(line: TextLine): Box {
  return {
    x: line.x - 1,
    y: line.baseline - line.ascent * line.size - 1,
    w: line.width + 2,
    h: (line.ascent - line.descent) * line.size + 2,
  };
}

function boxStyle(b: Box, zoom: number): React.CSSProperties {
  return { left: b.x * zoom, top: b.y * zoom, width: b.w * zoom, height: b.h * zoom };
}

function normBox(x1: number, y1: number, x2: number, y2: number): Box {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

function resized(obj: Box, dx: number, dy: number, keepRatio: boolean): Box {
  let w = Math.max(8, obj.w + dx);
  let h = Math.max(8, obj.h + dy);
  if (keepRatio) {
    const ratio = obj.w / obj.h;
    if (Math.abs(dx) >= Math.abs(dy)) h = w / ratio;
    else w = h * ratio;
  }
  return { x: obj.x, y: obj.y, w, h };
}
