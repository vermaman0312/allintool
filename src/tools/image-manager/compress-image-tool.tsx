"use client";

import { useState } from "react";
import { Download, Images, Minimize2, Plus, Trash2 } from "lucide-react";
import { buildZip, downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, IMAGE_ACCEPT, isImageFile, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Compress", "Download"];

type OutputFormat = "image/webp" | "image/jpeg" | "image/png";

type CompressedResult = {
  id: string;
  originalFile: File;
  blob: Blob;
  outName: string;
  width: number;
  height: number;
};

async function compressSingleImage(
  file: File,
  format: OutputFormat,
  quality: number,
  maxDimension: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = url;
    });

    let width = img.naturalWidth;
    let height = img.naturalHeight;
    if (maxDimension > 0 && Math.max(width, height) > maxDimension) {
      const ratio = maxDimension / Math.max(width, height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Compression failed for ${file.name}`))),
        format,
        format === "image/png" ? undefined : quality / 100,
      );
    });
    return { blob, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function CompressImageTool() {
  const [files, setFiles] = useState<{ id: string; file: File }[]>([]);
  const [format, setFormat] = useState<OutputFormat>("image/webp");
  const [quality, setQuality] = useState(80);
  const [maxDimension, setMaxDimension] = useState("0");
  const [results, setResults] = useState<CompressedResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const addFiles = (incoming: File[]) => {
    setError(null);
    setResults(null);
    setFiles((prev) => [...prev, ...incoming.map((file) => ({ id: uid("img"), file }))]);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
    setResults(null);
  };

  const handleCompress = async () => {
    if (!files.length) return;
    setError(null);
    setBusy(true);
    setProgress(0);
    try {
      const ext = format === "image/webp" ? "webp" : format === "image/jpeg" ? "jpg" : "png";
      const compressed: CompressedResult[] = [];
      const maxDimNum = Number(maxDimension);
      for (let i = 0; i < files.length; i++) {
        const entry = files[i];
        const out = await compressSingleImage(entry.file, format, quality, maxDimNum);
        compressed.push({
          id: entry.id,
          originalFile: entry.file,
          blob: out.blob,
          outName: `${baseName(entry.file.name)}-compressed.${ext}`,
          width: out.width,
          height: out.height,
        });
        setProgress((i + 1) / files.length);
      }
      setResults(compressed);
    } catch (err) {
      setError(errorMessage(err, "Failed to compress one or more images."));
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
    downloadBlob(zip, "compressed-images.zip");
  };

  const totalOrig = files.reduce((n, f) => n + f.file.size, 0);
  const totalOut = results?.reduce((n, r) => n + r.blob.size, 0) ?? 0;

  const step = !files.length ? 0 : results ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Minimize2}
        tone="image"
        title="Compress Image"
        description="Shrink PNG, JPG, and WebP file sizes offline with custom quality and optional resizing."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!files.length ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple
          icon={Images}
          buttonLabel="Choose images"
          validate={(f) => (isImageFile(f) ? null : "Please select valid image files.")}
          onFiles={addFiles}
          title="Drop images here to compress"
          hint="Batch-compress multiple images at once with full privacy."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-sidebar-fg-strong">
                {files.length} {files.length === 1 ? "image" : "images"} · {formatBytes(totalOrig)} total
              </p>
              <div className="flex items-center gap-2">
                <Dropzone
                  accept={IMAGE_ACCEPT}
                  multiple
                  compact
                  icon={Plus}
                  buttonLabel="Add images"
                  validate={(f) => (isImageFile(f) ? null : "Invalid image")}
                  onFiles={addFiles}
                  title="Add images"
                  hint="Click or drop images"
                />
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setFiles([]);
                    setResults(null);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Clear all
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <OptionGroup<OutputFormat>
                label="Output format"
                value={format}
                onChange={(v) => {
                  setFormat(v);
                  setResults(null);
                }}
                options={[
                  { value: "image/webp", label: "WebP", hint: "Smallest files" },
                  { value: "image/jpeg", label: "JPEG", hint: "Best for photos" },
                  { value: "image/png", label: "PNG", hint: "Lossless" },
                ]}
              />

              <OptionGroup
                label="Max dimension"
                value={maxDimension}
                onChange={(v) => {
                  setMaxDimension(v);
                  setResults(null);
                }}
                options={[
                  { value: "0", label: "Original" },
                  { value: "2560", label: "2560px" },
                  { value: "1920", label: "1920px" },
                  { value: "1280", label: "1280px" },
                ]}
              />
            </div>

            {format !== "image/png" && (
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Compression quality</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={15}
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
              {files.map((item) => {
                const res = results?.find((r) => r.id === item.id);
                const savedPct =
                  res && item.file.size > 0 ? Math.round(((item.file.size - res.blob.size) / item.file.size) * 100) : null;
                return (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <p className="font-medium text-sidebar-fg-strong">{item.file.name}</p>
                      <p className="text-sidebar-fg">
                        Original: {formatBytes(item.file.size)}
                        {res ? (
                          <>
                            {" "}
                            → <strong className="text-sidebar-fg-strong">{formatBytes(res.blob.size)}</strong> ({res.width}×
                            {res.height})
                            {savedPct !== null && (
                              <span className={savedPct >= 0 ? " font-semibold text-success" : " font-semibold text-warn"}>
                                {" "}
                                · {savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`}
                              </span>
                            )}
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {res && (
                        <Button variant="outline" size="sm" onClick={() => downloadBlob(res.blob, res.outName)}>
                          <Download className="size-3.5" aria-hidden />
                          Save
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => removeFile(item.id)}>
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {busy && <ProgressBar value={progress} label="Compressing images..." />}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-sidebar-fg">
                {results && totalOrig > 0 && (
                  <span>
                    Total compressed size: <strong className="text-sidebar-fg-strong">{formatBytes(totalOut)}</strong> (
                    {Math.round(((totalOrig - totalOut) / totalOrig) * 100)}% reduction)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="lg" loading={busy} onClick={handleCompress}>
                  {busy ? "Compressing..." : results ? "Re-compress" : "Compress Images"}
                </Button>
                {results && (
                  <Button variant="soft" size="lg" onClick={downloadAll}>
                    <Download className="size-4" aria-hidden />
                    {results.length === 1 ? "Download Image" : "Download ZIP"}
                  </Button>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
