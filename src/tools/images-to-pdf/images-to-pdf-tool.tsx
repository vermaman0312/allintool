"use client";

import { useEffect, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  FileImage,
  FileText,
  GripVertical,
  Images,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Dropzone } from "../shared/dropzone";
import { DoneBadge, DownloadPanel, PDF_KIND } from "../shared/download-panel";
import { baseName, CancelledError, errorMessage, formatBytes, IMAGE_ACCEPT, isImageFile, safeFileName, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import { imagesToPdf, type Margin, type Orientation, type PageSize, type Rotation } from "./convert";

const MAX_FILE_MB = 50;
const MAX_IMAGES = 200;

type Item = { id: string; file: File; url: string; rotation: Rotation };

type Phase =
  | { name: "arrange" }
  | { name: "converting"; value: number; current: number }
  | { name: "done"; blob: Blob; pages: number }
  | { name: "error"; message: string };

const STEPS = ["Upload", "Arrange", "Convert", "Download"];

export function ImagesToPdfTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<Phase>({ name: "arrange" });
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [margin, setMargin] = useState<Margin>("small");
  const [fileName, setFileName] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  // Free the preview URLs when leaving the page.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const addFiles = (files: File[]) => {
    const room = MAX_IMAGES - items.length;
    const added = files.slice(0, room).map((file) => ({ id: uid("img"), file, url: URL.createObjectURL(file), rotation: 0 as Rotation }));
    if (!added.length) return;
    setItems((prev) => [...prev, ...added]);
    if (!fileName) setFileName(baseName(added[0].file.name));
    setPhase({ name: "arrange" });
  };

  const validate = (file: File) => {
    if (!isImageFile(file)) return "not a supported image (use JPG, PNG, WebP, GIF, BMP or AVIF)";
    if (file.size > MAX_FILE_MB * 1024 * 1024) return `larger than ${MAX_FILE_MB} MB`;
    if (items.length >= MAX_IMAGES) return `you can add up to ${MAX_IMAGES} images`;
    return null;
  };

  const remove = (id: string) =>
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return prev.filter((i) => i.id !== id);
    });
  const rotate = (id: string) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, rotation: (((i.rotation + 90) % 360) as Rotation) } : i)));
  const move = (id: string, by: number) =>
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      const to = Math.min(prev.length - 1, Math.max(0, from + by));
      return from === to ? prev : arrayMove(prev, from, to);
    });
  const clearAll = () => {
    items.forEach((i) => URL.revokeObjectURL(i.url));
    setItems([]);
    setFileName("");
    setPhase({ name: "arrange" });
  };

  const convert = async () => {
    const abort = new AbortController();
    abortRef.current = abort;
    setPhase({ name: "converting", value: 0, current: 1 });
    try {
      const bytes = await imagesToPdf(
        items.map((i) => ({ file: i.file, rotation: i.rotation })),
        { pageSize, orientation, margin, title: outputName.replace(/\.pdf$/i, "") },
        (value) => setPhase({ name: "converting", value, current: Math.min(items.length, Math.floor(value * items.length) + 1) }),
        abort.signal,
      );
      setPhase({ name: "done", blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), pages: items.length });
    } catch (err) {
      if (err instanceof CancelledError) setPhase({ name: "arrange" });
      else setPhase({ name: "error", message: errorMessage(err) });
    } finally {
      abortRef.current = null;
    }
  };

  const outputName = `${safeFileName(fileName || "images", "images")}.pdf`;
  const busy = phase.name === "converting";
  const step = items.length === 0 ? 0 : phase.name === "done" ? 3 : busy ? 2 : 1;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FileImage}
        title="Images to PDF"
        description="Turn photos and scans into a single PDF. Drag the images into the order you want; the first image becomes page 1."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {items.length === 0 ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple
          validate={validate}
          onFiles={addFiles}
          icon={Images}
          title="Add your images"
          hint={`JPG, PNG, WebP, GIF, BMP or AVIF · up to ${MAX_IMAGES} images, ${MAX_FILE_MB} MB each`}
          buttonLabel="Choose images"
        />
      ) : phase.name === "done" ? (
        <ResultView
          blob={phase.blob}
          pages={phase.pages}
          filename={outputName}
          onEdit={() => setPhase({ name: "arrange" })}
          onRestart={clearAll}
        />
      ) : (
        <>
          <Panel aria-label="PDF options" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
            <OptionGroup
              label="Page size"
              value={pageSize}
              onChange={setPageSize}
              disabled={busy}
              options={[
                { value: "a4", label: "A4" },
                { value: "letter", label: "Letter" },
                { value: "fit", label: "Fit image", hint: "Each page is exactly the size of its image" },
              ]}
            />
            <OptionGroup
              label="Orientation"
              value={orientation}
              onChange={setOrientation}
              disabled={busy || pageSize === "fit"}
              options={[
                { value: "auto", label: "Auto", hint: "Landscape pages for wide images" },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
              ]}
            />
            <OptionGroup
              label="Margin"
              value={margin}
              onChange={setMargin}
              disabled={busy}
              options={[
                { value: "none", label: "None" },
                { value: "small", label: "Small" },
                { value: "large", label: "Large" },
              ]}
            />
            <div className="min-w-0">
              <label htmlFor="pdf-name" className="mb-2 block text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                File name
              </label>
              <div className="flex h-10 items-center rounded-full border border-sidebar-border bg-sidebar pr-4 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
                <input
                  id="pdf-name"
                  value={fileName}
                  disabled={busy}
                  maxLength={100}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="images"
                  className="h-full min-w-0 flex-1 rounded-full bg-transparent pl-4 text-sm text-sidebar-fg-strong outline-none placeholder:text-sidebar-label"
                />
                <span className="text-sm text-sidebar-label">.pdf</span>
              </div>
            </div>
          </Panel>

          <Panel aria-label="Images">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-sidebar-fg-strong">
                  {items.length} {items.length === 1 ? "image" : "images"} · {items.length} {items.length === 1 ? "page" : "pages"}
                </h3>
                <p className="text-sm text-sidebar-fg">
                  <span className="hidden sm:inline">Drag to reorder.</span>
                  <span className="sm:hidden">Press and hold to drag, or use the arrows.</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setItems((p) => [...p].sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true })))}>
                  <ArrowDownAZ className="size-4" aria-hidden />
                  Sort by name
                </Button>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setItems((p) => [...p].reverse())}>
                  <ArrowUpDown className="size-4" aria-hidden />
                  Reverse
                </Button>
                <Button variant="danger" size="sm" disabled={busy} onClick={clearAll}>
                  <Trash2 className="size-4" aria-hidden />
                  Remove all
                </Button>
              </div>
            </div>

            <SortableGrid items={items} setItems={setItems} disabled={busy} onRemove={remove} onRotate={rotate} onMove={move}>
              {items.length < MAX_IMAGES && (
                <li>
                  <Dropzone
                    compact
                    accept={IMAGE_ACCEPT}
                    multiple
                    disabled={busy}
                    validate={validate}
                    onFiles={addFiles}
                    title="Add more"
                    hint="Click or drop images"
                  />
                </li>
              )}
            </SortableGrid>
          </Panel>

          {/* Action bar: stays visible at the bottom while scrolling long lists */}
          <div className="sticky -bottom-4 z-10 -mx-4 border-t border-sidebar-border bg-sidebar/90 px-4 py-4 backdrop-blur sm:-bottom-6 sm:mx-0 sm:rounded-3xl sm:border sm:px-6 sm:shadow-xl sm:shadow-black/5">
            {phase.name === "converting" ? (
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <ProgressBar
                    label={phase.value >= 0.92 ? "Finishing your PDF…" : `Converting image ${phase.current} of ${items.length}…`}
                    value={phase.value}
                  />
                </div>
                <Button variant="ghost" size="sm" onClick={() => abortRef.current?.abort()}>
                  <X className="size-4" aria-hidden />
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {phase.name === "error" ? (
                  <Notice className="flex-1">{phase.message}</Notice>
                ) : (
                  <p className="text-sm text-sidebar-fg">
                    Ready to create <span className="font-semibold text-sidebar-fg-strong">{outputName}</span> with {items.length}{" "}
                    {items.length === 1 ? "page" : "pages"}.
                  </p>
                )}
                <Button size="lg" onClick={convert} className="w-full sm:w-auto">
                  <FileText className="size-5" aria-hidden />
                  Convert to PDF
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sortable grid                                                       */
/* ------------------------------------------------------------------ */

function SortableGrid({
  items,
  setItems,
  disabled,
  onRemove,
  onRotate,
  onMove,
  children,
}: {
  items: Item[];
  setItems: React.Dispatch<React.SetStateAction<Item[]>>;
  disabled: boolean;
  onRemove: (id: string) => void;
  onRotate: (id: string) => void;
  onMove: (id: string, by: number) => void;
  children?: React.ReactNode;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Touch: press and hold, so a normal swipe still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === active.id);
      const to = prev.findIndex((i) => i.id === over.id);
      return from < 0 || to < 0 ? prev : arrayMove(prev, from, to);
    });
  };
  const active = items.find((i) => i.id === activeId);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable: "To pick up an image, press space or enter. Use the arrow keys to move it, then press space or enter to drop it, or escape to cancel.",
        },
      }}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy} disabled={disabled}>
        <ul className="grid grid-cols-2 gap-3 min-[520px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {items.map((item, index) => (
            <SortableCard
              key={item.id}
              item={item}
              index={index}
              total={items.length}
              disabled={disabled}
              onRemove={onRemove}
              onRotate={onRotate}
              onMove={onMove}
            />
          ))}
          {children}
        </ul>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {active ? <CardBody item={active} index={items.indexOf(active)} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function SortableCard({
  item,
  index,
  total,
  disabled,
  onRemove,
  onRotate,
  onMove,
}: {
  item: Item;
  index: number;
  total: number;
  disabled: boolean;
  onRemove: (id: string) => void;
  onRotate: (id: string) => void;
  onMove: (id: string, by: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10 opacity-30")}
    >
      <CardBody
        item={item}
        index={index}
        dragProps={{ ...attributes, ...listeners }}
        actions={
          <div className="flex items-center justify-between gap-0.5 border-t border-sidebar-border px-1.5 py-1">
            <IconButton label={`Move ${item.file.name} earlier`} disabled={disabled || index === 0} onClick={() => onMove(item.id, -1)}>
              <ArrowLeft className="size-4" />
            </IconButton>
            <IconButton label={`Rotate ${item.file.name}`} disabled={disabled} onClick={() => onRotate(item.id)}>
              <RotateCw className="size-4" />
            </IconButton>
            <IconButton label={`Remove ${item.file.name}`} disabled={disabled} onClick={() => onRemove(item.id)} danger>
              <Trash2 className="size-4" />
            </IconButton>
            <IconButton label={`Move ${item.file.name} later`} disabled={disabled || index === total - 1} onClick={() => onMove(item.id, 1)}>
              <ArrowRight className="size-4" />
            </IconButton>
          </div>
        }
      />
    </li>
  );
}

function CardBody({
  item,
  index,
  overlay,
  dragProps,
  actions,
}: {
  item: Item;
  index: number;
  overlay?: boolean;
  dragProps?: React.HTMLAttributes<HTMLDivElement>;
  actions?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar transition-shadow",
        overlay ? "scale-105 cursor-grabbing shadow-2xl ring-2 ring-primary" : "hover:shadow-lg hover:shadow-black/5",
      )}
    >
      <div
        {...dragProps}
        aria-label={dragProps ? `Page ${index + 1}: ${item.file.name}. Drag to reorder.` : undefined}
        className={cn(
          "relative flex aspect-[3/4] cursor-grab touch-manipulation items-center justify-center overflow-hidden bg-sidebar-accent p-3 outline-none select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
          overlay && "cursor-grabbing",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a user file */}
        <img
          src={item.url}
          alt=""
          draggable={false}
          className="max-h-full max-w-full rounded-md object-contain shadow-md transition-transform duration-300"
          style={{ transform: `rotate(${item.rotation}deg)`, maxWidth: item.rotation % 180 ? "75%" : undefined }}
        />
        <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-fg shadow">
          {index + 1}
        </span>
        <GripVertical className="absolute top-2 right-2 size-4 text-sidebar-label" aria-hidden />
      </div>
      <div className="min-w-0 px-3 pt-2 pb-1.5">
        <p className="truncate text-sm font-medium text-sidebar-fg-strong" title={item.file.name}>
          {item.file.name}
        </p>
        <p className="text-xs text-sidebar-fg">{formatBytes(item.file.size)}</p>
      </div>
      {actions}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-30",
        danger ? "text-sidebar-fg hover:bg-danger-soft hover:text-danger" : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

function ResultView({
  blob,
  pages,
  filename,
  onEdit,
  onRestart,
}: {
  blob: Blob;
  pages: number;
  filename: string;
  onEdit: () => void;
  onRestart: () => void;
}) {
  return (
    <Panel className="flex flex-col items-center px-6 py-10 text-center sm:py-14">
      <span className="flex size-20 items-center justify-center rounded-3xl bg-(--tone-pdf)/12 text-(--tone-pdf) ring-1 ring-(--tone-pdf)/20">
        <FileText className="size-10" strokeWidth={1.5} aria-hidden />
      </span>
      <div className="mt-5">
        <DoneBadge>Conversion complete</DoneBadge>
      </div>
      <h3 className="mt-3 text-2xl font-semibold text-sidebar-fg-strong">Your PDF is ready</h3>
      <p className="mt-1 text-sidebar-fg">
        <span className="font-medium break-all text-sidebar-fg-strong">{filename}</span> · {pages} {pages === 1 ? "page" : "pages"} ·{" "}
        {formatBytes(blob.size)}
      </p>
      <div className="mt-7 flex w-full max-w-md flex-col items-center">
        <DownloadPanel filename={filename} kind={PDF_KIND} label="Download PDF" blob={blob} />
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="ghost" onClick={onEdit}>
          <ArrowLeft className="size-4" aria-hidden />
          Back to images
        </Button>
        <Button variant="ghost" onClick={onRestart}>
          <Images className="size-4" aria-hidden />
          Start over
        </Button>
      </div>
    </Panel>
  );
}
