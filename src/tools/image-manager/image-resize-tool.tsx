"use client";

import { useState } from "react";
import { Download, Images, Maximize2, Plus, Trash2 } from "lucide-react";
import { toolInputClass } from "../shared/copy-button";
import { buildZip, downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, IMAGE_ACCEPT, isImageFile, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

type ResizeMode = "pixels" | "percent" | "preset";
type FitMode = "contain" | "cover" | "stretch";
type OutputFormat = "image/png" | "image/jpeg" | "image/webp";

const STEPS = ["Upload", "Resize", "Download"];

const PRESETS: { id: string; label: string; w: number; h: number }[] = [
  { id: "1920x1080", label: "1920 × 1080 (Full HD)", w: 1920, h: 1080 },
  { id: "1280x720", label: "1280 × 720 (HD)", w: 1280, h: 720 },
  { id: "1080x1080", label: "1080 × 1080 (Square)", w: 1080, h: 1080 },
  { id: "1080x1350", label: "1080 × 1350 (Portrait)", w: 1080, h: 1350 },
  { id: "800x600", label: "800 × 600 (Web)", w: 800, h: 600 },
  { id: "512x512", label: "512 × 512 (Icon)", w: 512, h: 512 },
];

type ImageEntry = {
  id: string;
  file: File;
  origW: number;
  origH: number;
};

type ResizedResult = {
  id: string;
  outName: string;
  blob: Blob;
  width: number;
  height: number;
};

function readDimensions(file: File): Promise<{ w: number; h: number }> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read ${file.name}`));
    };
    img.src = url;
  });
}

async function resizeSingleImage(
  file: File,
  targetW: number,
  targetH: number,
  fit: FitMode,
  format: OutputFormat,
  quality: number,
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = url;
    });

    const w = Math.max(1, Math.round(targetW));
    const h = Math.max(1, Math.round(targetH));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
    }

    if (fit === "stretch") {
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      const scale =
        fit === "cover"
          ? Math.max(w / img.naturalWidth, h / img.naturalHeight)
          : Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (w - drawW) / 2;
      const dy = (h - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${file.name}`))),
        format,
        format === "image/png" ? undefined : quality / 100,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImageResizeTool() {
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [mode, setMode] = useState<ResizeMode>("pixels");
  const [widthPx, setWidthPx] = useState(1280);
  const [heightPx, setHeightPx] = useState(720);
  const [lockAspect, setLockAspect] = useState(true);
  const [percent, setPercent] = useState(50);
  const [presetId, setPresetId] = useState("1920x1080");
  const [fit, setFit] = useState<FitMode>("contain");
  const [format, setFormat] = useState<OutputFormat>("image/png");
  const [quality, setQuality] = useState(90);

  const [results, setResults] = useState<ResizedResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const addFiles = async (incoming: File[]) => {
    setError(null);
    setResults(null);
    try {
      const loaded: ImageEntry[] = [];
      for (const file of incoming) {
        const dims = await readDimensions(file);
        loaded.push({ id: uid("rsz"), file, origW: dims.w, origH: dims.h });
      }
      setEntries((prev) => {
        const next = [...prev, ...loaded];
        if (prev.length === 0 && loaded[0]) {
          setWidthPx(loaded[0].origW);
          setHeightPx(loaded[0].origH);
        }
        return next;
      });
    } catch (err) {
      setError(errorMessage(err, "Could not inspect one or more images."));
    }
  };

  const firstRatio = entries[0] ? entries[0].origW / entries[0].origH : 16 / 9;

  const updateWidth = (w: number) => {
    const clean = Math.max(1, Math.min(10_000, Math.round(w) || 1));
    setWidthPx(clean);
    if (lockAspect) setHeightPx(Math.max(1, Math.round(clean / firstRatio)));
    setResults(null);
  };

  const updateHeight = (h: number) => {
    const clean = Math.max(1, Math.min(10_000, Math.round(h) || 1));
    setHeightPx(clean);
    if (lockAspect) setWidthPx(Math.max(1, Math.round(clean * firstRatio)));
    setResults(null);
  };

  const targetDimsFor = (entry: ImageEntry): { w: number; h: number } => {
    if (mode === "percent") {
      const factor = Math.max(0.05, percent / 100);
      return {
        w: Math.max(1, Math.round(entry.origW * factor)),
        h: Math.max(1, Math.round(entry.origH * factor)),
      };
    }
    if (mode === "preset") {
      const p = PRESETS.find((item) => item.id === presetId) ?? PRESETS[0];
      return { w: p.w, h: p.h };
    }
    if (lockAspect && entries.length > 1) {
      const ratio = entry.origW / entry.origH;
      return { w: widthPx, h: Math.max(1, Math.round(widthPx / ratio)) };
    }
    return { w: widthPx, h: heightPx };
  };

  const handleResize = async () => {
    if (!entries.length) return;
    setError(null);
    setBusy(true);
    setProgress(0);
    try {
      const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
      const out: ResizedResult[] = [];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const dims = targetDimsFor(entry);
        const blob = await resizeSingleImage(
          entry.file,
          dims.w,
          dims.h,
          mode === "percent" ? "stretch" : fit,
          format,
          quality,
        );
        out.push({
          id: entry.id,
          outName: `${baseName(entry.file.name)}-${dims.w}x${dims.h}.${ext}`,
          blob,
          width: dims.w,
          height: dims.h,
        });
        setProgress((i + 1) / entries.length);
      }
      setResults(out);
    } catch (err) {
      setError(errorMessage(err, "Failed to resize images."));
    } finally {
      setBusy(false);
    }
  };

  const downloadAll = async () => {
    if (!results?.length) return;
    if (results.length === 1) {
      downloadBlob(results[0].blob, results[0].outName);
      return;
    }
    const zip = await buildZip(
      results.map((r) => ({ name: r.outName, blob: r.blob })),
      () => {},
    );
    downloadBlob(zip, "resized-images.zip");
  };

  const step = !entries.length ? 0 : results ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Maximize2}
        tone="image"
        title="Image Resize"
        description="Resize single or batch images by exact pixels, percentage scale, or social presets right inside your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!entries.length ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple
          icon={Images}
          buttonLabel="Choose images"
          validate={(f) => (isImageFile(f) ? null : "Please select valid image files.")}
          onFiles={(f) => void addFiles(f)}
          title="Drop images here to resize"
          hint="Supports PNG, JPEG, WebP, GIF, BMP, and AVIF."
        />
      ) : (
        <Panel className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-sidebar-fg-strong">
              {entries.length} {entries.length === 1 ? "image" : "images"} loaded
            </p>
            <div className="flex items-center gap-2">
              <Dropzone
                accept={IMAGE_ACCEPT}
                multiple
                compact
                icon={Plus}
                buttonLabel="Add images"
                validate={(f) => (isImageFile(f) ? null : "Invalid image")}
                onFiles={(f) => void addFiles(f)}
                title="Add images"
                hint="Click or drop images"
              />
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setEntries([]);
                  setResults(null);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                Clear all
              </Button>
            </div>
          </div>

          <OptionGroup<ResizeMode>
            label="Resize by"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setResults(null);
            }}
            options={[
              { value: "pixels", label: "Exact pixels" },
              { value: "percent", label: "Percentage" },
              { value: "preset", label: "Size preset" },
            ]}
          />

          {mode === "pixels" && (
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                  Width (px)
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={widthPx}
                    onChange={(e) => updateWidth(Number(e.target.value))}
                    className={toolInputClass}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                  Height (px)
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={heightPx}
                    onChange={(e) => updateHeight(Number(e.target.value))}
                    className={toolInputClass}
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-sidebar-fg-strong">
                <input
                  type="checkbox"
                  checked={lockAspect}
                  onChange={(e) => setLockAspect(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Lock aspect ratio
              </label>
            </div>
          )}

          {mode === "percent" && (
            <div className="flex flex-col gap-2">
              <div className="flex justify-between text-xs text-sidebar-fg">
                <span>Scale percentage</span>
                <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{percent}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={5}
                value={percent}
                onChange={(e) => {
                  setPercent(Number(e.target.value));
                  setResults(null);
                }}
                className="w-full accent-primary"
              />
            </div>
          )}

          {mode === "preset" && (
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    setResults(null);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    presetId === p.id
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {mode !== "percent" && (
              <OptionGroup<FitMode>
                label="Fit behavior"
                value={fit}
                onChange={(v) => {
                  setFit(v);
                  setResults(null);
                }}
                options={[
                  { value: "contain", label: "Contain" },
                  { value: "cover", label: "Cover (Crop)" },
                  { value: "stretch", label: "Stretch" },
                ]}
              />
            )}

            <OptionGroup<OutputFormat>
              label="Output format"
              value={format}
              onChange={(v) => {
                setFormat(v);
                setResults(null);
              }}
              options={[
                { value: "image/png", label: "PNG" },
                { value: "image/jpeg", label: "JPEG" },
                { value: "image/webp", label: "WebP" },
              ]}
            />
          </div>

          {format !== "image/png" && (
            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-sidebar-fg">
                <span>Quality</span>
                <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{quality}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={quality}
                onChange={(e) => {
                  setQuality(Number(e.target.value));
                  setResults(null);
                }}
                className="w-full accent-primary"
              />
            </label>
          )}

          <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/50">
            {entries.map((entry) => {
              const target = targetDimsFor(entry);
              const res = results?.find((r) => r.id === entry.id);
              return (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div>
                    <p className="font-medium text-sidebar-fg-strong">{entry.file.name}</p>
                    <p className="text-sidebar-fg">
                      {entry.origW}×{entry.origH} ({formatBytes(entry.file.size)}) →{" "}
                      <strong className="text-sidebar-fg-strong">
                        {target.w}×{target.h}
                      </strong>
                      {res ? ` · ${formatBytes(res.blob.size)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {res && (
                      <Button variant="outline" size="sm" onClick={() => downloadBlob(res.blob, res.outName)}>
                        <Download className="size-3.5" aria-hidden />
                        Save
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove image"
                      onClick={() => {
                        setEntries((prev) => prev.filter((item) => item.id !== entry.id));
                        setResults(null);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {busy && <ProgressBar value={progress} label="Resizing images..." />}

          <div className="flex flex-wrap justify-end gap-2">
            <Button size="lg" loading={busy} onClick={() => void handleResize()}>
              {busy ? "Resizing..." : results ? "Re-apply Resize" : "Resize Images"}
            </Button>
            {results && (
              <Button variant="soft" size="lg" onClick={() => void downloadAll()}>
                <Download className="size-4" aria-hidden />
                {results.length === 1 ? "Download Image" : "Download ZIP"}
              </Button>
            )}
          </div>
        </Panel>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
