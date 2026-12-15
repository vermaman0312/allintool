import { CancelledError, nextFrame, throwIfAborted } from "./files";

export type ProgressFn = (fraction: number) => void;

/** Hands a file to the browser's download manager (instant, no progress). */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start reading the file before freeing it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ------------------------------------------------------------------ */
/* Saving with real progress                                           */
/* ------------------------------------------------------------------ */

// The File System Access API ("Save as" dialog) isn't in TypeScript's DOM
// types yet. Chrome and Edge on desktop support it.
type SaveFilePicker = (options: {
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable(): Promise<WritableFile> }>;
type WritableFile = { write(data: BufferSource | Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> };

/** Where a file will be saved. Pick it in the click handler, write later. */
export type SaveTarget = {
  /** True when the user picked a location, so writing reports real progress. */
  streamed: boolean;
  write(blob: Blob, onProgress: ProgressFn, signal?: AbortSignal): Promise<void>;
};

const CHUNK = 1024 * 1024;

/**
 * Asks where to save (when the browser supports it). Must be called straight
 * from a click, before any `await`, because browsers only allow the dialog
 * in response to a user gesture. Returns `null` if the user cancels.
 */
export async function pickSaveTarget(
  filename: string,
  type: { description: string; mime: string; extension: string },
): Promise<SaveTarget | null> {
  const picker = (globalThis as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (typeof picker !== "function" || window.self !== window.top) return browserDownload(filename);

  let handle;
  try {
    handle = await picker({
      suggestedName: filename,
      types: [{ description: type.description, accept: { [type.mime]: [type.extension] } }],
    });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") return null; // user closed the dialog
    return browserDownload(filename); // e.g. blocked by policy: fall back
  }

  return {
    streamed: true,
    async write(blob, onProgress, signal) {
      const writable = await handle.createWritable();
      const total = blob.size || 1;
      let written = 0;
      onProgress(0);
      try {
        for (let offset = 0; offset < blob.size; offset += CHUNK) {
          throwIfAborted(signal);
          const part = blob.slice(offset, offset + CHUNK);
          await writable.write(part);
          written += part.size;
          onProgress(written / total);
        }
        await writable.close();
        onProgress(1);
      } catch (err) {
        await writable.abort().catch(() => {});
        throw err;
      }
    },
  };
}

function browserDownload(filename: string): SaveTarget {
  return {
    streamed: false,
    async write(blob, onProgress) {
      downloadBlob(blob, filename);
      onProgress(1);
    },
  };
}

/* ------------------------------------------------------------------ */
/* ZIP                                                                 */
/* ------------------------------------------------------------------ */

export type ZipEntry = { name: string; blob: Blob };

/**
 * Builds a .zip of already-compressed files (PNG/JPG/PDF). Entries are
 * stored rather than re-compressed: fast, and progress is per byte.
 */
export async function buildZip(entries: ZipEntry[], onProgress: ProgressFn, signal?: AbortSignal): Promise<Blob> {
  const { Zip, ZipPassThrough } = await import("fflate");
  const total = entries.reduce((n, e) => n + e.blob.size, 0) || 1;
  let done = 0;
  const chunks: Uint8Array[] = [];

  return new Promise<Blob>((resolve, reject) => {
    const zip = new Zip((err, data, final) => {
      if (err) return reject(err);
      chunks.push(data);
      if (final) resolve(new Blob(chunks as BlobPart[], { type: "application/zip" }));
    });

    (async () => {
      const used = new Set<string>();
      for (const entry of entries) {
        if (signal?.aborted) {
          zip.terminate();
          throw new CancelledError();
        }
        const file = new ZipPassThrough(uniqueName(entry.name, used));
        file.mtime = new Date();
        zip.add(file);
        const reader = entry.blob.stream().getReader();
        for (;;) {
          const { done: finished, value } = await reader.read();
          if (finished) break;
          file.push(value);
          done += value.length;
          onProgress(done / total);
        }
        file.push(new Uint8Array(0), true);
        await nextFrame();
      }
      zip.end();
    })().catch(reject);
  });
}

/** "page.png" twice → "page.png", "page (2).png" (case-insensitive). */
function uniqueName(name: string, used: Set<string>): string {
  let candidate = name;
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${stem} (${i})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}
