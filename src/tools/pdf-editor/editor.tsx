"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { Dialog } from "radix-ui";
import {
  ArrowLeft,
  Bold,
  Eraser,
  Highlighter,
  ImagePlus,
  Italic,
  LoaderCircle,
  Maximize,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  TextCursorInput,
  Trash2,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DownloadPanel, PDF_KIND } from "../shared/download-panel";
import { baseName, CancelledError, errorMessage, nextFrame, safeFileName, uid } from "../shared/files";
import { loadPdfjs, openPdf } from "../shared/pdfjs";
import { Button, Notice, ProgressBar } from "../shared/ui";
import { extractLines, type TextLine } from "./extract";
import { ALT_FAMILIES, ensureCssFont, type AltFamily, type DocFont, type FontVariant } from "./fonts";
import { emptyHistory, hasChanges, historyReducer, type Box, type EditorObject, type FontRef, type ImageObject, type ShapeObject, type TextObject, type Tool } from "./model";
import { lineBox, PageView, type PageMeta, type SampledColors } from "./page-view";
import { saveEdits, type PageGeometry } from "./save";
import { Thumbnails } from "./thumbnails";

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const DEFAULT_VARIANT: FontVariant = { family: "arimo", weight: 400, italic: false };
const HIGHLIGHTS = ["#fde047", "#86efac", "#f9a8d4", "#93c5fd"];

type Loaded = { doc: PDFDocumentProxy; pages: PageMeta[]; geometry: PageGeometry[] };
type SaveState = { step: "saving"; value: number } | { step: "done"; blob: Blob } | { step: "error"; message: string } | null;

const TOOLS: { id: Tool; label: string; icon: LucideIcon; hint: string }[] = [
  { id: "edit", label: "Edit text", icon: TextCursorInput, hint: "Click any text to change it. Click an item to select it, drag to move it." },
  { id: "text", label: "Add text", icon: Type, hint: "Click on the page where the new text should go." },
  { id: "image", label: "Image", icon: ImagePlus, hint: "Pick an image; it is placed on the page you are viewing." },
  { id: "whiteout", label: "Whiteout", icon: Eraser, hint: "Drag over anything to cover it. Press Esc when done." },
  { id: "highlight", label: "Highlight", icon: Highlighter, hint: "Drag over text to highlight it. Press Esc when done." },
];

export function PdfEditor({ bytes, fileName, onClose }: { bytes: Uint8Array; fileName: string; onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Open the PDF (keeping font files so edits can reuse them).
  useEffect(() => {
    let cancelled = false;
    let close: (() => Promise<void>) | null = null;
    (async () => {
      try {
        const opened = await openPdf(bytes, { keepFonts: true });
        close = opened.close;
        const pages: PageMeta[] = [];
        const geometry: PageGeometry[] = [];
        for (let i = 1; i <= opened.doc.numPages; i++) {
          const vp = (await opened.doc.getPage(i)).getViewport({ scale: 1 });
          pages.push({ index: i - 1, width: vp.width, height: vp.height });
          geometry.push({ transform: vp.transform });
        }
        if (cancelled) return;
        setLoaded({ doc: opened.doc, pages, geometry });
      } catch (err) {
        if (!cancelled) setLoadError(errorMessage(err));
      }
    })();
    return () => {
      cancelled = true;
      void close?.();
    };
  }, [bytes]);

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Notice>{loadError}</Notice>
        <Button variant="outline" onClick={onClose}>
          <ArrowLeft className="size-4" aria-hidden />
          Back
        </Button>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-sidebar-fg">
        <LoaderCircle className="size-8 animate-spin text-primary" aria-hidden />
        Opening the editor…
      </div>
    );
  }
  return <EditorWorkspace {...loaded} bytes={bytes} fileName={fileName} onClose={onClose} />;
}

/* ------------------------------------------------------------------ */

function EditorWorkspace({ doc, pages, geometry, bytes, fileName, onClose }: Loaded & { bytes: Uint8Array; fileName: string; onClose: () => void }) {
  const [history, dispatch] = useReducer(historyReducer, emptyHistory);
  const objects = history.present;
  const [draft, setDraft] = useState<{ obj: TextObject; initial: TextObject } | null>(null);
  const [tool, setToolState] = useState<Tool>("edit");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lines, setLines] = useState<Record<number, TextLine[]>>({});
  // Filled in as pages are read; `fontsVersion` re-renders when it grows.
  const [fonts] = useState(() => new Map<string, DocFont>());
  const [fontsVersion, bumpFonts] = useReducer((n: number) => n + 1, 0);
  const extracting = useRef(new Set<number>());
  const [zoomChoice, setZoomChoice] = useState<number | null>(null);
  const [fitZoom, setFitZoom] = useState(1);
  const [current, setCurrent] = useState(0);
  const [save, setSave] = useState<SaveState>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const pagesRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const saveAbort = useRef<AbortController | null>(null);

  const zoom = zoomChoice ?? fitZoom;
  const maxWidth = useMemo(() => Math.max(...pages.map((p) => p.width)), [pages]);

  /* ---------- draft (text being edited that isn't committed yet) ---------- */

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const draftChanged = (d: { obj: TextObject; initial: TextObject }) =>
    d.obj.source
      ? (["text", "size", "color", "x", "baseline"] as const).some((k) => d.obj[k] !== d.initial[k]) ||
        JSON.stringify(d.obj.font) !== JSON.stringify(d.initial.font)
      : !!d.obj.text.trim();

  /** Commits the draft to history if it changed anything; returns objects. */
  const finalizeDraft = useCallback((): EditorObject[] => {
    const d = draftRef.current;
    if (!d) return history.present;
    draftRef.current = null;
    setDraft(null);
    if (draftChanged(d)) {
      dispatch({ type: "add", object: d.obj });
      return [...history.present, d.obj];
    }
    return history.present;
  }, [history.present]);

  const allObjects = useMemo(() => (draft ? [...objects, draft.obj] : objects), [objects, draft]);
  const selected = allObjects.find((o) => o.id === selectedId) ?? null;

  const select = (id: string | null) => {
    if (draftRef.current && draftRef.current.obj.id !== id) finalizeDraft();
    if (editingId && editingId !== id) setEditingId(null);
    setSelectedId(id);
  };

  const setTool = (t: Tool) => {
    finalizeDraft();
    setEditingId(null);
    setSelectedId(null);
    if (t === "image") {
      imageInput.current?.click();
      setToolState("edit");
      return;
    }
    setToolState(t);
  };

  const update = (id: string, patch: Partial<EditorObject>) => {
    const d = draftRef.current;
    if (d && d.obj.id === id) setDraft({ ...d, obj: { ...d.obj, ...patch } as TextObject });
    else dispatch({ type: "update", id, patch });
  };

  const remove = (id: string) => {
    const d = draftRef.current;
    if (d && d.obj.id === id) {
      draftRef.current = null;
      setDraft(null);
    } else dispatch({ type: "remove", id });
    setSelectedId(null);
    setEditingId(null);
  };

  const undo = () => {
    finalizeDraft();
    setEditingId(null);
    dispatch({ type: "undo" });
  };
  const redo = () => {
    finalizeDraft();
    setEditingId(null);
    dispatch({ type: "redo" });
  };

  /* ---------- fonts & lines ---------- */

  const onRendered = useCallback(
    (index: number, page: PDFPageProxy) => {
      if (extracting.current.has(index)) return;
      extracting.current.add(index);
      (async () => {
        const { Util } = await loadPdfjs();
        const found = await extractLines(page, index, fonts, Util);
        setLines((prev) => ({ ...prev, [index]: found }));
        bumpFonts();
      })().catch(() => {
        extracting.current.delete(index);
      });
    },
    [fonts],
  );

  // Load look-alike fonts used on screen, so previews match the saved file.
  useEffect(() => {
    const variants = new Map<string, FontVariant>();
    for (const o of allObjects) if (o.kind === "text") variants.set(JSON.stringify(o.font.variant), o.font.variant);
    variants.forEach((v) => void ensureCssFont(v).catch(() => {}));
  }, [allObjects]);

  /** The font and size most used in the document (for new text). */
  const defaults = useMemo(() => {
    void fontsVersion;
    const weight = new Map<string, number>();
    const sizes = new Map<number, number>();
    for (const list of Object.values(lines))
      for (const l of list) {
        weight.set(l.fontKey, (weight.get(l.fontKey) ?? 0) + l.text.length);
        const s = Math.round(l.size * 2) / 2;
        sizes.set(s, (sizes.get(s) ?? 0) + l.text.length);
      }
    const topFont = [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const doc = topFont ? fonts.get(topFont) : undefined;
    const font: FontRef = doc ? { kind: "doc", key: doc.key, variant: doc.variant } : { kind: "alt", variant: DEFAULT_VARIANT };
    const size = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
    return { font, size: Math.min(48, Math.max(8, size)) };
  }, [lines, fonts, fontsVersion]);

  /* ---------- creating objects ---------- */

  const editLine = (line: TextLine, colors: SampledColors) => {
    finalizeDraft();
    const docFont = fonts.get(line.fontKey);
    const obj: TextObject = {
      id: uid("t"),
      kind: "text",
      page: line.page,
      x: line.x,
      baseline: line.baseline,
      text: line.text,
      size: Math.round(line.size * 100) / 100,
      color: colors.text,
      font: docFont ? { kind: "doc", key: docFont.key, variant: docFont.variant } : { kind: "alt", variant: DEFAULT_VARIANT },
      ascent: line.ascent,
      descent: line.descent,
      source: { lineId: line.id, original: line.text, cover: lineBox(line), background: colors.background },
    };
    const next = { obj, initial: obj };
    draftRef.current = next;
    setDraft(next);
    setSelectedId(obj.id);
    setEditingId(obj.id);
  };

  const addText = (page: number, x: number, y: number) => {
    finalizeDraft();
    const { font, size } = defaults;
    const doc = font.kind === "doc" ? fonts.get(font.key) : undefined;
    // Use the font's own metrics when we have them, so the edit box fits the glyphs.
    const em = doc?.fk?.unitsPerEm;
    const ascent = doc?.fk && em ? doc.fk.ascent / em : 0.9;
    const descent = doc?.fk && em ? doc.fk.descent / em : -0.21;
    const obj: TextObject = {
      id: uid("t"),
      kind: "text",
      page,
      x,
      baseline: y + size * 0.35,
      text: "",
      size,
      color: "#000000",
      font,
      ascent,
      descent,
    };
    const next = { obj, initial: obj };
    draftRef.current = next;
    setDraft(next);
    setSelectedId(obj.id);
    setEditingId(obj.id);
    setToolState("edit");
  };

  const addShape = (page: number, kind: ShapeObject["kind"], box: Box) => {
    const obj: ShapeObject = { id: uid("s"), kind, page, ...box, color: kind === "whiteout" ? "#ffffff" : HIGHLIGHTS[0] };
    dispatch({ type: "add", object: obj });
    setSelectedId(obj.id);
  };

  const commitText = (id: string, text: string) => {
    setEditingId(null);
    const d = draftRef.current;
    if (d && d.obj.id === id) {
      const next = { ...d, obj: { ...d.obj, text } };
      draftRef.current = next;
      setDraft(next);
      // New text left empty disappears straight away.
      if (!next.obj.source && !text.trim()) {
        draftRef.current = null;
        setDraft(null);
        setSelectedId(null);
      }
      return;
    }
    const obj = objects.find((o) => o.id === id);
    if (obj?.kind !== "text") return;
    if (!obj.source && !text.trim()) dispatch({ type: "remove", id });
    else dispatch({ type: "update", id, patch: { text } });
  };

  const addImage = async (file: File) => {
    try {
      const prepared = await prepareImage(file);
      const target = pages[currentPageIndex()] ?? pages[0];
      const maxW = target.width * 0.5;
      const maxH = target.height * 0.5;
      const scale = Math.min(1, maxW / prepared.width, maxH / prepared.height);
      const w = prepared.width * scale;
      const h = prepared.height * scale;
      const obj: ImageObject = {
        id: uid("i"),
        kind: "image",
        page: target.index,
        x: (target.width - w) / 2,
        y: (target.height - h) / 2,
        w,
        h,
        url: URL.createObjectURL(new Blob([prepared.bytes as BlobPart], { type: prepared.mime })),
        bytes: prepared.bytes,
        mime: prepared.mime,
      };
      dispatch({ type: "add", object: obj });
      setSelectedId(obj.id);
    } catch (err) {
      setSave({ step: "error", message: errorMessage(err, "That image couldn't be added.") });
    }
  };

  /* ---------- page tracking & zoom ---------- */

  const currentPageIndex = () => {
    const els = pagesRef.current?.querySelectorAll<HTMLElement>("[data-page]");
    if (!els?.length) return 0;
    const mid = window.innerHeight / 2;
    let best = 0;
    let bestDist = Infinity;
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      const dist = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
      if (dist < bestDist) {
        bestDist = dist;
        best = Number(el.dataset.page);
      }
    });
    return best;
  };

  useEffect(() => {
    const el = pagesRef.current;
    if (!el) return;
    const measure = () => setFitZoom(Math.min(2, Math.max(0.3, (el.clientWidth - 16) / maxWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const scroller = el.closest("main");
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setCurrent(currentPageIndex()));
    };
    scroller?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      scroller?.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [maxWidth]);

  const zoomBy = (dir: 1 | -1) => {
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > zoom + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.01);
    if (next) setZoomChoice(next);
  };

  const goToPage = (index: number) => {
    pagesRef.current?.querySelector(`[data-page="${index}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* ---------- keyboard ---------- */

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.isContentEditable || t?.closest("input, textarea, select") || save) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        remove(selected.id);
      } else if (e.key === "Escape") {
        select(null);
        setToolState("edit");
      } else if (selected && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (selected.kind === "text") update(selected.id, { x: selected.x + dx, baseline: selected.baseline + dy });
        else update(selected.id, { x: selected.x + dx, y: selected.y + dy });
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- unsaved changes ---------- */

  const dirty = hasChanges(objects) || (!!draft && draftChanged(draft));
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Free image previews when the editor closes.
  const objectsRef = useRef(objects);
  useEffect(() => {
    objectsRef.current = objects;
  }, [objects]);
  useEffect(() => () => objectsRef.current.forEach((o) => o.kind === "image" && URL.revokeObjectURL(o.url)), []);

  /* ---------- save ---------- */

  const outputName = `${safeFileName(baseName(fileName), "document")}-edited.pdf`;

  const startSave = async () => {
    const final = finalizeDraft();
    setEditingId(null);
    setSelectedId(null);
    const abort = new AbortController();
    saveAbort.current = abort;
    setSave({ step: "saving", value: 0 });
    await nextFrame();
    try {
      const out = await saveEdits(bytes, final, fonts, geometry, (value) => setSave({ step: "saving", value }), abort.signal);
      setSave({ step: "done", blob: new Blob([out as BlobPart], { type: "application/pdf" }) });
    } catch (err) {
      if (err instanceof CancelledError) setSave(null);
      else setSave({ step: "error", message: errorMessage(err, "Saving failed. Please try again.") });
    } finally {
      saveAbort.current = null;
    }
  };

  /* ---------- render ---------- */

  const replaced = useMemo(() => {
    const ids = new Set<string>();
    for (const o of allObjects) if (o.kind === "text" && o.source) ids.add(o.source.lineId);
    return ids;
  }, [allObjects]);
  const editedPages = useMemo(() => new Set(objects.map((o) => o.page)), [objects]);
  const activeTool = TOOLS.find((t) => t.id === tool)!;

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="sticky -top-4 z-30 -mx-4 bg-sidebar/95 px-4 pt-3 pb-2 backdrop-blur sm:-top-6 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" aria-label="Close editor" title="Close editor" onClick={() => (dirty ? setConfirmClose(true) : onClose())}>
            <ArrowLeft className="size-5" aria-hidden />
          </Button>
          <div role="toolbar" aria-label="Editing tools" className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-full border border-sidebar-border bg-sidebar p-1 shadow-sm">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tool === t.id}
                aria-label={t.label}
                title={t.label}
                onClick={() => setTool(t.id)}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  tool === t.id ? "bg-primary text-primary-fg shadow" : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
                )}
              >
                <t.icon className="size-4" aria-hidden />
                <span className="hidden xl:inline">{t.label}</span>
              </button>
            ))}
            <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-sidebar-line" />
            <IconAction label="Undo (Ctrl+Z)" onClick={undo} disabled={!history.past.length && !draft}>
              <Undo2 className="size-4" />
            </IconAction>
            <IconAction label="Redo (Ctrl+Y)" onClick={redo} disabled={!history.future.length}>
              <Redo2 className="size-4" />
            </IconAction>
            <span aria-hidden className="mx-1 hidden h-6 w-px shrink-0 bg-sidebar-line sm:block" />
            <div className="hidden shrink-0 items-center sm:flex">
              <IconAction label="Zoom out" onClick={() => zoomBy(-1)} disabled={zoom <= ZOOM_STEPS[0] + 0.01}>
                <Minus className="size-4" />
              </IconAction>
              <span className="w-12 text-center text-xs font-semibold text-sidebar-fg-strong tabular-nums">{Math.round(zoom * 100)}%</span>
              <IconAction label="Zoom in" onClick={() => zoomBy(1)} disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1] - 0.01}>
                <Plus className="size-4" />
              </IconAction>
              <IconAction label="Fit width" onClick={() => setZoomChoice(null)} disabled={zoomChoice === null}>
                <Maximize className="size-4" />
              </IconAction>
            </div>
          </div>
          <Button onClick={startSave} disabled={!dirty} className="shrink-0">
            <Save className="size-4" aria-hidden />
            <span className="hidden sm:inline">Save PDF</span>
          </Button>
        </div>

        {/* Settings for the selected item, or a hint for the current tool */}
        <div className="mt-2 min-h-10">
          {selected ? (
            <PropsBar
              obj={selected}
              fonts={fonts}
              fontsVersion={fontsVersion}
              onChange={(patch) => update(selected.id, patch)}
              onRemove={() => remove(selected.id)}
            />
          ) : (
            <p className="flex min-h-10 items-center px-2 py-1.5 text-xs text-sidebar-fg sm:text-sm">
              <activeTool.icon className="mr-2 size-4 shrink-0 text-primary" aria-hidden />
              {activeTool.hint}
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-4">
        <aside className="sticky top-32 hidden h-[calc(100dvh-14rem)] w-36 shrink-0 lg:block">
          <Thumbnails doc={doc} pages={pages} current={current} editedPages={editedPages} onGo={goToPage} />
        </aside>
        <div ref={pagesRef} className="flex min-w-0 flex-1 flex-col items-center gap-6 overflow-x-auto pb-10">
          {pages.map((meta) => (
            <PageView
              key={meta.index}
              doc={doc}
              meta={meta}
              zoom={zoom}
              tool={tool}
              lines={lines[meta.index]}
              replaced={replaced}
              objects={allObjects.filter((o) => o.page === meta.index)}
              fonts={fonts}
              selectedId={selectedId}
              editingId={editingId}
              onRendered={onRendered}
              onEditLine={editLine}
              onSelect={select}
              onStartEditing={(id) => {
                setSelectedId(id);
                setEditingId(id);
              }}
              onCommitText={commitText}
              onChange={update}
              onAddText={addText}
              onAddShape={addShape}
            />
          ))}
        </div>
      </div>

      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void addImage(f);
        }}
      />

      <SaveDialog state={save} filename={outputName} onCancel={() => saveAbort.current?.abort()} onClose={() => setSave(null)} />

      <Dialog.Root open={confirmClose} onOpenChange={setConfirmClose}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-sidebar-border bg-sidebar p-6 font-sans shadow-2xl">
            <Dialog.Title className="text-lg font-semibold text-sidebar-fg-strong">Discard your changes?</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-sidebar-fg">
              You have edits that aren&apos;t saved. Save the PDF first to keep them.
            </Dialog.Description>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="ghost">Keep editing</Button>
              </Dialog.Close>
              <Button variant="danger" onClick={onClose}>
                Discard
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Properties of the selected item                                     */
/* ------------------------------------------------------------------ */

function PropsBar({
  obj,
  fonts,
  fontsVersion,
  onChange,
  onRemove,
}: {
  obj: EditorObject;
  fonts: Map<string, DocFont>;
  fontsVersion: number;
  onChange: (patch: Partial<EditorObject>) => void;
  onRemove: () => void;
}) {
  // Keep focus in the text being edited when pressing toolbar buttons.
  const keepFocus = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) e.preventDefault();
  };

  return (
    <div
      onPointerDown={keepFocus}
      className="scrollbar-none flex h-10 items-center gap-2 overflow-x-auto rounded-full border border-sidebar-border bg-sidebar-accent/60 px-2"
    >
      {obj.kind === "text" && <TextProps obj={obj} fonts={fonts} fontsVersion={fontsVersion} onChange={onChange} />}
      {obj.kind === "whiteout" && (
        <label className="flex shrink-0 items-center gap-2 px-2 text-sm text-sidebar-fg">
          Colour
          <input type="color" value={obj.color} onChange={(e) => onChange({ color: e.target.value })} className="size-7 cursor-pointer rounded border-0 bg-transparent" aria-label="Whiteout colour" />
        </label>
      )}
      {obj.kind === "highlight" && (
        <div className="flex shrink-0 items-center gap-1.5 px-2" role="radiogroup" aria-label="Highlight colour">
          {HIGHLIGHTS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={obj.color === c}
              aria-label={`Colour ${c}`}
              onClick={() => onChange({ color: c })}
              className={cn("size-6 rounded-full ring-offset-2 ring-offset-sidebar", obj.color === c && "ring-2 ring-primary")}
              style={{ background: c }}
            />
          ))}
        </div>
      )}
      {obj.kind === "image" && <span className="shrink-0 px-2 text-sm text-sidebar-fg">Drag to move, use the corner handle to resize.</span>}
      <span className="flex-1" />
      <Button variant="danger" size="sm" onClick={onRemove}>
        {obj.kind === "text" && obj.source ? <RotateCcw className="size-4" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
        <span className="hidden sm:inline">{obj.kind === "text" && obj.source ? "Restore original" : "Delete"}</span>
      </Button>
    </div>
  );
}

function TextProps({
  obj,
  fonts,
  fontsVersion,
  onChange,
}: {
  obj: TextObject;
  fonts: Map<string, DocFont>;
  fontsVersion: number;
  onChange: (patch: Partial<TextObject>) => void;
}) {
  const docFonts = useMemo(() => {
    void fontsVersion;
    const seen = new Set<string>();
    return [...fonts.values()]
      .filter((f) => (seen.has(f.label) ? false : (seen.add(f.label), true)))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [fonts, fontsVersion]);

  const value = obj.font.kind === "doc" ? `doc:${obj.font.key}` : `alt:${obj.font.variant.family}`;
  const v = obj.font.variant;

  const pick = (val: string) => {
    if (val.startsWith("doc:")) {
      const f = fonts.get(val.slice(4));
      if (f) onChange({ font: { kind: "doc", key: f.key, variant: f.variant } });
    } else {
      onChange({ font: { kind: "alt", variant: { ...v, family: val.slice(4) as AltFamily } } });
    }
  };

  /** Bold/italic: use a matching font from the PDF if it has one, else the look-alike. */
  const toggle = (key: "weight" | "italic") => {
    const next: FontVariant = key === "weight" ? { ...v, weight: v.weight === 700 ? 400 : 700 } : { ...v, italic: !v.italic };
    const match = [...fonts.values()].find(
      (f) => f.variant.family === next.family && f.variant.weight === next.weight && f.variant.italic === next.italic,
    );
    onChange({ font: match ? { kind: "doc", key: match.key, variant: match.variant } : { kind: "alt", variant: next } });
  };

  return (
    <>
      <select
        aria-label="Font"
        value={value}
        onChange={(e) => pick(e.target.value)}
        className="h-8 max-w-44 shrink-0 rounded-full border border-sidebar-border bg-sidebar px-3 text-sm text-sidebar-fg-strong outline-none focus:border-primary"
      >
        {docFonts.length > 0 && (
          <optgroup label="Fonts in this PDF">
            {docFonts.map((f) => (
              <option key={f.key} value={`doc:${f.key}`}>
                {f.label}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Other fonts">
          {(Object.keys(ALT_FAMILIES) as AltFamily[]).map((fam) => (
            <option key={fam} value={`alt:${fam}`}>
              {ALT_FAMILIES[fam].label}
            </option>
          ))}
        </optgroup>
      </select>
      <label className="flex shrink-0 items-center gap-1 text-sm text-sidebar-fg">
        <span className="sr-only">Size</span>
        <input
          type="number"
          min={4}
          max={200}
          step={0.5}
          value={obj.size}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n >= 4 && n <= 200) onChange({ size: n });
          }}
          className="h-8 w-16 rounded-full border border-sidebar-border bg-sidebar px-2 text-center text-sm text-sidebar-fg-strong outline-none focus:border-primary"
          aria-label="Font size"
        />
        pt
      </label>
      <ToggleButton label="Bold" pressed={v.weight === 700} onClick={() => toggle("weight")}>
        <Bold className="size-4" />
      </ToggleButton>
      <ToggleButton label="Italic" pressed={v.italic} onClick={() => toggle("italic")}>
        <Italic className="size-4" />
      </ToggleButton>
      <label className="flex shrink-0 items-center" title="Text colour">
        <span className="sr-only">Text colour</span>
        <input type="color" value={obj.color} onChange={(e) => onChange({ color: e.target.value })} className="size-7 cursor-pointer rounded border-0 bg-transparent" />
      </label>
    </>
  );
}

function ToggleButton({ label, pressed, onClick, children }: { label: string; pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
        pressed ? "bg-primary text-primary-fg" : "text-sidebar-fg hover:bg-sidebar hover:text-sidebar-fg-strong",
      )}
    >
      {children}
    </button>
  );
}

function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-sidebar-fg transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-fg-strong focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Save dialog                                                         */
/* ------------------------------------------------------------------ */

function SaveDialog({ state, filename, onCancel, onClose }: { state: SaveState; filename: string; onCancel: () => void; onClose: () => void }) {
  return (
    <Dialog.Root open={!!state} onOpenChange={(open) => !open && state?.step !== "saving" && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onEscapeKeyDown={(e) => state?.step === "saving" && e.preventDefault()}
          onPointerDownOutside={(e) => state?.step === "saving" && e.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-sidebar-border bg-sidebar p-6 font-sans shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-7"
        >
          <Dialog.Title className="text-lg font-semibold text-sidebar-fg-strong">
            {state?.step === "done" ? "Your PDF is ready" : state?.step === "error" ? "Couldn't save" : "Saving your PDF"}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm break-all text-sidebar-fg">{filename}</Dialog.Description>
          <div className="mt-5">
            {state?.step === "saving" && (
              <div className="flex flex-col gap-4">
                <ProgressBar label={state.value >= 0.9 ? "Writing the file…" : "Applying your edits…"} value={state.value} />
                <Button variant="ghost" size="sm" className="self-end" onClick={onCancel}>
                  Cancel
                </Button>
              </div>
            )}
            {state?.step === "error" && (
              <div className="flex flex-col gap-4">
                <Notice>{state.message}</Notice>
                <Button variant="outline" className="self-end" onClick={onClose}>
                  Back to editing
                </Button>
              </div>
            )}
            {state?.step === "done" && (
              <div className="flex flex-col gap-4">
                <DownloadPanel filename={filename} kind={PDF_KIND} label="Download PDF" blob={state.blob} />
                <Button variant="ghost" className="self-center" onClick={onClose}>
                  Keep editing
                </Button>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

/** Converts any image to PNG/JPEG bytes the PDF can embed, upright. */
async function prepareImage(file: File): Promise<{ bytes: Uint8Array; mime: "image/png" | "image/jpeg"; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" couldn't be read as an image.`);
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  const { width, height } = bitmap;
  bitmap.close();
  const mime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.92));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("That image is too large.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime, width, height };
}
