"use client";

import { useEffect, useState } from "react";
import { Download, Film, Images, Trash2 } from "lucide-react";
import { buildZip, downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, nextFrame } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Extract", "Download"];

type OutputFormat = "image/png" | "image/jpeg" | "image/webp";

interface ExtractedFrame {
  index: number;
  delayMs: number;
  blob: Blob;
  url: string;
}

function isGifFile(file: File): boolean {
  return file.type === "image/gif" || /\.gif$/i.test(file.name);
}

export function GifToImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<OutputFormat>("image/png");
  const [frames, setFrames] = useState<ExtractedFrame[]>([]);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const f of frames) URL.revokeObjectURL(f.url);
    };
  }, [frames]);

  const clearFrames = () => {
    for (const f of frames) URL.revokeObjectURL(f.url);
    setFrames([]);
  };

  const extractGif = async (targetFile: File, targetFormat: OutputFormat) => {
    setError(null);
    setBusy(true);
    setProgress(0);
    clearFrames();

    try {
      const { parseGIF, decompressFrames } = await import("gifuct-js");
      const buffer = await targetFile.arrayBuffer();
      const parsed = parseGIF(buffer);
      const rawFrames = decompressFrames(parsed, true);

      if (!rawFrames.length) {
        throw new Error("No frames were found inside this GIF file.");
      }

      const width = parsed.lsd.width;
      const height = parsed.lsd.height;
      setDims({ w: width, h: height });

      // Cumulative canvas so partial/delta GIF frames composite cleanly.
      const compCanvas = document.createElement("canvas");
      compCanvas.width = width;
      compCanvas.height = height;
      const compCtx = compCanvas.getContext("2d");
      if (!compCtx) throw new Error("Canvas context unavailable.");

      const patchCanvas = document.createElement("canvas");
      const patchCtx = patchCanvas.getContext("2d");
      if (!patchCtx) throw new Error("Canvas context unavailable.");

      let prevRestoreSnapshot: ImageData | null = null;
      const out: ExtractedFrame[] = [];

      for (let i = 0; i < rawFrames.length; i++) {
        const frame = rawFrames[i];
        const { top, left, width: fw, height: fh } = frame.dims;

        if (frame.disposalType === 3) {
          prevRestoreSnapshot = compCtx.getImageData(0, 0, width, height);
        }

        patchCanvas.width = Math.max(1, fw);
        patchCanvas.height = Math.max(1, fh);
        const imgData = new ImageData(new Uint8ClampedArray(frame.patch), fw, fh);
        patchCtx.putImageData(imgData, 0, 0);
        compCtx.drawImage(patchCanvas, left, top);

        // Render final composed image (with white fill for JPEG)
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = width;
        exportCanvas.height = height;
        const exCtx = exportCanvas.getContext("2d");
        if (!exCtx) throw new Error("Canvas context unavailable.");
        if (targetFormat === "image/jpeg") {
          exCtx.fillStyle = "#ffffff";
          exCtx.fillRect(0, 0, width, height);
        }
        exCtx.drawImage(compCanvas, 0, 0);

        const blob = await new Promise<Blob>((resolve, reject) => {
          exportCanvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error(`Failed to encode frame #${i + 1}`))),
            targetFormat,
            targetFormat === "image/png" ? undefined : 0.92,
          );
        });

        out.push({
          index: i + 1,
          delayMs: Math.max(20, frame.delay || 100),
          blob,
          url: URL.createObjectURL(blob),
        });

        // Apply disposal after capturing the current frame
        if (frame.disposalType === 2) {
          compCtx.clearRect(left, top, fw, fh);
        } else if (frame.disposalType === 3 && prevRestoreSnapshot) {
          compCtx.putImageData(prevRestoreSnapshot, 0, 0);
          prevRestoreSnapshot = null;
        }

        setProgress((i + 1) / rawFrames.length);
        if (i % 6 === 0) await nextFrame();
      }

      setFrames(out);
    } catch (err) {
      setError(errorMessage(err, "Could not extract frames from this GIF."));
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setFile(picked);
    void extractGif(picked, format);
  };

  const handleFormatChange = (nextFmt: OutputFormat) => {
    setFormat(nextFmt);
    if (file) void extractGif(file, nextFmt);
  };

  const downloadAllZip = async () => {
    if (!frames.length || !file) return;
    const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
    const stem = baseName(file.name);
    const zip = await buildZip(
      frames.map((f) => ({
        name: `${stem}-frame-${String(f.index).padStart(3, "0")}.${ext}`,
        blob: f.blob,
      })),
      () => {},
    );
    downloadBlob(zip, `${stem}-frames.zip`);
  };

  const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
  const step = !file ? 0 : frames.length > 0 ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Images}
        tone="image"
        title="GIF to Image"
        description="Split any animated GIF into individual PNG, JPEG, or WebP frames right inside your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file ? (
        <Dropzone
          accept="image/gif,.gif"
          multiple={false}
          icon={Film}
          buttonLabel="Choose GIF"
          validate={(f) => (isGifFile(f) ? null : "Please select a .gif file.")}
          onFiles={handleFile}
          title="Drop an animated GIF here"
          hint="Extracts every frame cleanly in full resolution."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
              <p className="text-xs text-sidebar-fg">
                {formatBytes(file.size)}
                {dims ? ` · ${dims.w} × ${dims.h}px` : ""}
                {frames.length ? ` · ${frames.length} frames` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <OptionGroup<OutputFormat>
                label="Frame format"
                value={format}
                onChange={handleFormatChange}
                disabled={busy}
                options={[
                  { value: "image/png", label: "PNG" },
                  { value: "image/jpeg", label: "JPEG" },
                  { value: "image/webp", label: "WebP" },
                ]}
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  clearFrames();
                  setFile(null);
                  setDims(null);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                Change GIF
              </Button>
            </div>
          </Panel>

          {busy && (
            <Panel>
              <ProgressBar value={progress} label="Extracting GIF frames..." />
            </Panel>
          )}

          {frames.length > 0 && (
            <Panel className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-sidebar-fg-strong">
                  Extracted {frames.length} {frames.length === 1 ? "frame" : "frames"}
                </p>
                <Button size="md" onClick={() => void downloadAllZip()}>
                  <Download className="size-4" aria-hidden />
                  Download All as ZIP
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {frames.map((frame) => (
                  <div
                    key={frame.index}
                    className="flex flex-col gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-2.5"
                  >
                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-sidebar">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local decoded frame blob preview */}
                      <img
                        src={frame.url}
                        alt={`Frame ${frame.index}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] text-sidebar-fg">
                      <span className="font-semibold text-sidebar-fg-strong">#{frame.index}</span>
                      <span>{frame.delayMs}ms</span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadBlob(
                          frame.blob,
                          `${baseName(file.name)}-frame-${String(frame.index).padStart(3, "0")}.${ext}`,
                        )
                      }
                      className="w-full"
                    >
                      <Download className="size-3.5" aria-hidden />
                      Save
                    </Button>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
