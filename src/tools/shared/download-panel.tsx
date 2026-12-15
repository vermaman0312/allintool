"use client";

import { useRef, useState } from "react";
import { CircleCheck, Download, RotateCcw, X } from "lucide-react";
import { pickSaveTarget, type ProgressFn } from "./download";
import { CancelledError, errorMessage } from "./files";
import { Button, Notice, ProgressBar } from "./ui";

export type FileKind = { description: string; mime: string; extension: string };

export const PDF_KIND: FileKind = { description: "PDF document", mime: "application/pdf", extension: ".pdf" };
export const ZIP_KIND: FileKind = { description: "ZIP archive", mime: "application/zip", extension: ".zip" };

type State =
  | { step: "idle" }
  | { step: "preparing"; value: number }
  | { step: "saving"; value: number }
  | { step: "done"; streamed: boolean }
  | { step: "error"; message: string };

/**
 * "Download" button with progress.
 * 1. Asks where to save (Chrome/Edge desktop) or uses the normal download.
 * 2. Optionally builds the file first (e.g. a ZIP), with its own progress.
 * 3. Writes the file, showing real progress when saving via the dialog.
 */
export function DownloadPanel({
  filename,
  kind,
  label,
  blob,
  prepare,
  prepareLabel = "Preparing download…",
  size = "lg",
}: {
  filename: string;
  kind: FileKind;
  label: string;
  /** The finished file, if it already exists. */
  blob?: Blob;
  /** Builds the file on demand (used when there is no `blob`). */
  prepare?: (onProgress: ProgressFn, signal: AbortSignal) => Promise<Blob>;
  prepareLabel?: string;
  size?: "md" | "lg";
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const abortRef = useRef<AbortController | null>(null);

  const start = async () => {
    // Open the save dialog first, while the click still counts as a gesture.
    const target = await pickSaveTarget(filename, kind);
    if (!target) return; // cancelled the dialog

    const abort = new AbortController();
    abortRef.current = abort;
    try {
      let file = blob;
      if (!file) {
        if (!prepare) throw new Error("Nothing to download yet.");
        setState({ step: "preparing", value: 0 });
        file = await prepare((v) => setState({ step: "preparing", value: v }), abort.signal);
      }
      setState({ step: "saving", value: 0 });
      await target.write(file, (v) => setState({ step: "saving", value: v }), abort.signal);
      setState({ step: "done", streamed: target.streamed });
    } catch (err) {
      if (err instanceof CancelledError || (err as { name?: string })?.name === "AbortError") setState({ step: "idle" });
      else setState({ step: "error", message: errorMessage(err, "The download failed. Please try again.") });
    } finally {
      abortRef.current = null;
    }
  };

  if (state.step === "preparing" || state.step === "saving") {
    return (
      <div className="flex w-full items-end gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar
            label={state.step === "preparing" ? prepareLabel : "Saving to your device…"}
            value={state.value}
            detail={filename}
          />
        </div>
        <Button variant="ghost" size="icon" aria-label="Cancel download" onClick={() => abortRef.current?.abort()}>
          <X className="size-4" aria-hidden />
        </Button>
      </div>
    );
  }

  if (state.step === "done") {
    return (
      <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center">
        <Notice tone="success" className="flex-1">
          <span className="font-semibold">{state.streamed ? "Saved" : "Downloaded"}</span>{" "}
          <span className="break-all">{filename}</span>
          {!state.streamed && <span className="block text-xs opacity-80">Check your browser&apos;s downloads.</span>}
        </Notice>
        <Button variant="outline" onClick={start}>
          <RotateCcw className="size-4" aria-hidden />
          Download again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-3">
      {state.step === "error" && <Notice>{state.message}</Notice>}
      <Button size={size} onClick={start} className="w-full sm:w-auto">
        {state.step === "error" ? <RotateCcw className="size-5" aria-hidden /> : <Download className="size-5" aria-hidden />}
        {state.step === "error" ? "Try again" : label}
      </Button>
    </div>
  );
}

export function DoneBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-semibold text-success">
      <CircleCheck className="size-4" aria-hidden />
      {children}
    </span>
  );
}
