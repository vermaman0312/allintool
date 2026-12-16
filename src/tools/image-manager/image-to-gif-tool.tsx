"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Download, Film, Images, Plus, Trash2 } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, IMAGE_ACCEPT, isImageFile, nextFrame, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Configure", "Download"];

type FitMode = "contain" | "cover";
type LoopMode = "forever" | "once";

interface FrameEntry {
  id: string;
  file: File;
  url: string;
}

export function ImageToGifTool() {
  const [frames, setFrames] = useState<FrameEntry[]>([]);
  const [delayMs, setDelayMs] = useState(350);
  const [widthPreset, setWidthPreset] = useState<"320" | "480" | "640" | "800">("480");
  const [fit, setFit] = useState<FitMode>("contain");
  const [loopMode, setLoopMode] = useState<LoopMode>("forever");
  const [bgColor, setBgColor] = useState<"#ffffff" | "#000000">("#ffffff");

  const [gifBlob, setGifBlob] = useState<Blob | null>(null);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const f of frames) URL.revokeObjectURL(f.url);
    };
  }, [frames]);

  useEffect(() => {
    return () => {
      if (gifUrl) URL.revokeObjectURL(gifUrl);
    };
  }, [gifUrl]);

  const clearOutput = () => {
    if (gifUrl) URL.revokeObjectURL(gifUrl);
    setGifUrl(null);
    setGifBlob(null);
  };

  const addFiles = (incoming: File[]) => {
    setError(null);
    clearOutput();
    setFrames((prev) => [
      ...prev,
      ...incoming.map((file) => ({ id: uid("gif"), file, url: URL.createObjectURL(file) })),
    ]);
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= frames.length) return;
    clearOutput();
    setFrames((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const remove = (id: string) => {
    clearOutput();
    setFrames((prev) => {
      const found = prev.find((f) => f.id === id);
      if (found) URL.revokeObjectURL(found.url);
      return prev.filter((f) => f.id !== id);
    });
  };

  const handleGenerateGif = async () => {
    if (!frames.length) return;
    setError(null);
    clearOutput();
    setBusy(true);
    setProgress(0);

    try {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");

      // Load all HTMLImageElements cleanly
      const imgs = await Promise.all(
        frames.map(
          (f) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error(`Could not decode ${f.file.name}`));
              el.src = f.url;
            }),
        ),
      );

      const first = imgs[0];
      const outW = Number(widthPreset);
      const outH = Math.max(1, Math.round((first.naturalHeight / first.naturalWidth) * outW));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable.");

      const gif = GIFEncoder();
      const repeat = loopMode === "forever" ? 0 : -1;

      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, outW, outH);

        const scale =
          fit === "cover"
            ? Math.max(outW / img.naturalWidth, outH / img.naturalHeight)
            : Math.min(outW / img.naturalWidth, outH / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const dx = (outW - drawW) / 2;
        const dy = (outH - drawH) / 2;

        ctx.drawImage(img, dx, dy, drawW, drawH);
        const { data } = ctx.getImageData(0, 0, outW, outH);
        const palette = quantize(data, 256);
        const indexed = applyPalette(data, palette);

        gif.writeFrame(indexed, outW, outH, {
          palette,
          delay: delayMs,
          repeat: i === 0 ? repeat : undefined,
        });

        setProgress((i + 1) / imgs.length);
        await nextFrame();
      }

      gif.finish();
      const bytes = gif.bytes();
      const blob = new Blob([new Uint8Array(bytes)], { type: "image/gif" });
      setGifBlob(blob);
      setGifUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(errorMessage(err, "Failed to create animated GIF."));
    } finally {
      setBusy(false);
    }
  };

  const step = !frames.length ? 0 : gifBlob ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Film}
        tone="image"
        title="Image to GIF"
        description="Combine multiple photos or illustrations into a smooth animated GIF directly on your device."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!frames.length ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple
          icon={Images}
          buttonLabel="Choose images"
          validate={(f) => (isImageFile(f) ? null : "Please select valid image files.")}
          onFiles={addFiles}
          title="Drop images here to make a GIF"
          hint="Add 2 or more images, arrange their order, and customize frame speed."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <Panel className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-sidebar-fg-strong">
                {frames.length} {frames.length === 1 ? "frame" : "frames"}
              </p>
              <div className="flex items-center gap-2">
                <Dropzone
                  accept={IMAGE_ACCEPT}
                  multiple
                  compact
                  icon={Plus}
                  buttonLabel="Add frames"
                  validate={(f) => (isImageFile(f) ? null : "Invalid image")}
                  onFiles={addFiles}
                  title="Add frames"
                  hint="Click or drop images"
                />
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    clearOutput();
                    for (const f of frames) URL.revokeObjectURL(f.url);
                    setFrames([]);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Clear all
                </Button>
              </div>
            </div>

            <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/50">
              {frames.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-sidebar-label font-semibold tabular-nums">{idx + 1}.</span>
                    {/* eslint-disable-next-line @next/next/no-img-element -- local image frame thumbnail */}
                    <img
                      src={item.url}
                      alt={item.file.name}
                      className="size-10 shrink-0 rounded-lg border border-sidebar-border object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-sidebar-fg-strong">{item.file.name}</p>
                      <p className="text-sidebar-fg">{formatBytes(item.file.size)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move up"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move down"
                      disabled={idx === frames.length - 1}
                      onClick={() => move(idx, 1)}
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Remove frame" onClick={() => remove(item.id)}>
                      <Trash2 className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <OptionGroup<"320" | "480" | "640" | "800">
                label="GIF width"
                value={widthPreset}
                onChange={(v) => {
                  setWidthPreset(v);
                  clearOutput();
                }}
                options={[
                  { value: "320", label: "320px" },
                  { value: "480", label: "480px" },
                  { value: "640", label: "640px" },
                  { value: "800", label: "800px" },
                ]}
              />

              <OptionGroup<LoopMode>
                label="Playback loop"
                value={loopMode}
                onChange={(v) => {
                  setLoopMode(v);
                  clearOutput();
                }}
                options={[
                  { value: "forever", label: "Loop forever" },
                  { value: "once", label: "Play once" },
                ]}
              />

              <OptionGroup<FitMode>
                label="Aspect fit"
                value={fit}
                onChange={(v) => {
                  setFit(v);
                  clearOutput();
                }}
                options={[
                  { value: "contain", label: "Contain" },
                  { value: "cover", label: "Cover (Fill)" },
                ]}
              />

              <OptionGroup<"#ffffff" | "#000000">
                label="Background"
                value={bgColor}
                onChange={(v) => {
                  setBgColor(v);
                  clearOutput();
                }}
                options={[
                  { value: "#ffffff", label: "White" },
                  { value: "#000000", label: "Black" },
                ]}
              />
            </div>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-sidebar-fg">
                <span>Frame duration ({(1000 / delayMs).toFixed(1)} FPS)</span>
                <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{delayMs} ms</span>
              </div>
              <input
                type="range"
                min={60}
                max={1500}
                step={20}
                value={delayMs}
                onChange={(e) => {
                  setDelayMs(Number(e.target.value));
                  clearOutput();
                }}
                className="w-full accent-primary"
              />
            </label>

            {busy && <ProgressBar value={progress} label="Encoding animated GIF..." />}

            <div className="flex justify-end">
              <Button size="lg" loading={busy} onClick={() => void handleGenerateGif()}>
                <Film className="size-4" aria-hidden />
                {busy ? "Encoding GIF..." : gifBlob ? "Regenerate GIF" : "Create Animated GIF"}
              </Button>
            </div>
          </Panel>

          <Panel className="flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-sidebar-fg-strong">GIF Preview</h3>
              {gifBlob && (
                <span className="text-xs font-medium text-sidebar-fg">{formatBytes(gifBlob.size)}</span>
              )}
            </div>

            <div className="flex min-h-[260px] flex-1 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-4">
              {gifUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- live generated GIF blob preview
                <img
                  src={gifUrl}
                  alt="Generated animated GIF"
                  className="max-h-[340px] max-w-full rounded-xl shadow-md"
                />
              ) : (
                <p className="text-center text-xs text-sidebar-fg">
                  Click &ldquo;Create Animated GIF&rdquo; to preview and download your animation.
                </p>
              )}
            </div>

            {gifBlob && frames[0] && (
              <Button
                size="lg"
                variant="soft"
                onClick={() => downloadBlob(gifBlob, `${baseName(frames[0].file.name)}-animated.gif`)}
                className="w-full"
              >
                <Download className="size-4" aria-hidden />
                Download GIF ({formatBytes(gifBlob.size)})
              </Button>
            )}
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
