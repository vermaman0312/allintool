"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CloudUpload, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Rejection = { name: string; reason: string };

/**
 * Drag-and-drop area with a "Browse" fallback. Every file goes through
 * `validate` first; accepted files reach `onFiles`, the others are listed
 * under the zone with the reason.
 */
export function Dropzone({
  accept,
  multiple = true,
  validate,
  onFiles,
  title,
  hint,
  icon: Icon = CloudUpload,
  compact = false,
  disabled = false,
  buttonLabel,
}: {
  accept: string;
  multiple?: boolean;
  validate: (file: File) => string | null;
  onFiles: (files: File[]) => void;
  title: string;
  hint: string;
  icon?: LucideIcon;
  /** Small "Add more" variant shown next to a file list. */
  compact?: boolean;
  disabled?: boolean;
  buttonLabel?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState<Rejection[]>([]);

  // Dropping a file anywhere else on the page would make the browser open it
  // and leave the app. Block that while a drop zone is on screen.
  useEffect(() => {
    const block = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const take = (list: FileList | File[] | null) => {
    if (!list || disabled) return;
    let files = Array.from(list);
    if (!multiple) files = files.slice(0, 1);
    const ok: File[] = [];
    const bad: Rejection[] = [];
    for (const f of files) {
      const reason = validate(f);
      if (reason) bad.push({ name: f.name, reason });
      else ok.push(f);
    }
    setRejected(bad);
    if (ok.length) onFiles(ok);
  };

  const dragProps = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = disabled ? "none" : "copy";
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      take(e.dataTransfer.files);
    },
  };

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      type="file"
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      className="sr-only"
      onChange={(e) => {
        take(e.target.files);
        e.target.value = ""; // allow picking the same file again
      }}
    />
  );

  return (
    <div>
      {compact ? (
        <label
          htmlFor={inputId}
          {...dragProps}
          className={cn(
            "flex h-full min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition-colors has-focus-visible:ring-4 has-focus-visible:ring-primary/20",
            dragging ? "border-primary bg-primary-soft" : "border-sidebar-border hover:border-primary/50 hover:bg-sidebar-accent",
            disabled && "pointer-events-none opacity-50",
          )}
        >
          {input}
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Plus className="size-5" aria-hidden />
          </span>
          <span className="text-sm font-semibold text-sidebar-fg-strong">{title}</span>
          <span className="text-xs text-sidebar-fg">{hint}</span>
        </label>
      ) : (
        <div
          {...dragProps}
          className={cn(
            "relative flex flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors sm:py-16",
            dragging ? "border-primary bg-primary-soft" : "border-sidebar-border bg-app-canvas",
            disabled && "opacity-50",
          )}
        >
          {input}
          <span
            className={cn(
              "flex size-16 items-center justify-center rounded-3xl bg-primary text-primary-fg shadow-lg shadow-primary/30 transition-transform sm:size-20",
              dragging && "scale-110",
            )}
          >
            <Icon className="size-8 sm:size-10" strokeWidth={1.5} aria-hidden />
          </span>
          <p className="mt-5 text-lg font-semibold text-sidebar-fg-strong sm:text-xl">
            {dragging ? "Drop to add" : title}
          </p>
          <p className="mt-1 max-w-md text-sm text-sidebar-fg">{hint}</p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-base font-semibold text-primary-fg shadow-lg shadow-primary/25 transition-transform outline-none hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-primary/25"
          >
            <CloudUpload className="size-5" aria-hidden />
            {buttonLabel ?? (multiple ? "Choose files" : "Choose file")}
          </button>
          <p className="mt-3 hidden text-xs text-sidebar-label sm:block">or drag and drop {multiple ? "them" : "it"} here</p>
        </div>
      )}

      {rejected.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {rejected.slice(0, 5).map((r, i) => (
            <li key={`${r.name}-${i}`} className="truncate">
              <span className="font-medium">{r.name}</span>: {r.reason}
            </li>
          ))}
          {rejected.length > 5 && <li>…and {rejected.length - 5} more</li>}
        </ul>
      )}
    </div>
  );
}
