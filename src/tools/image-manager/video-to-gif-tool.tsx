"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileVideo, Film, Trash2, X } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, nextFrame } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Configure", "Download"];
const VIDEO_ACCEPT = "video/*,.mp4,.webm,.mov,.m4v,.ogv,.mkv";
const MAX_CLIP_FRAMES = 300;

type LoopMode = "forever" | "once";

function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i.test(file.name);
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00.0";
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(0, Math.min(video.duration || timeSec, timeSec));
    if (Math.abs(video.currentTime - target) < 0.005 && video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      clearTimeout(timer);
      resolve();
    };
    const onSeeked = () => finish();
    const onError = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      clearTimeout(timer);
      reject(new Error("Could not seek video frame."));
    };
    const timer = setTimeout(finish, 1500);

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = target;
  });
}

export function VideoToGifTool() {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ duration: number; w: number; h: number } | null>(null);

  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [fpsPreset, setFpsPreset] = useState<"5" | "10" | "12" | "15">("10");
  const [widthPreset, setWidthPreset] = useState<"320" | "480" | "640" | "800">("480");
  const [loopMode, setLoopMode] = useState<LoopMode>("forever");

  const [gifBlob, setGifBlob] = useState<Blob | null>(null);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (gifUrl) URL.revokeObjectURL(gifUrl);
    };
  }, [gifUrl]);

  const clearGif = () => {
    if (gifUrl) URL.revokeObjectURL(gifUrl);
    setGifUrl(null);
    setGifBlob(null);
  };

  const handleFile = (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    clearGif();
    if (videoUrl) URL.revokeObjectURL(videoUrl);

    const url = URL.createObjectURL(picked);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;

    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 5;
      setFile(picked);
      setVideoUrl(url);
      setMeta({
        duration: dur,
        w: probe.videoWidth || 640,
        h: probe.videoHeight || 360,
      });
      setStartSec(0);
      setEndSec(Number(Math.min(dur, 8).toFixed(1)));
    };

    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError("This video format could not be decoded by your browser. Try MP4 or WebM.");
    };

    probe.src = url;
  };

  const fps = Number(fpsPreset);
  const clipDuration = Math.max(0.2, endSec - startSec);
  const plannedFrames = Math.min(MAX_CLIP_FRAMES, Math.max(1, Math.round(clipDuration * fps)));
  const exceedsCap = Math.round(clipDuration * fps) > MAX_CLIP_FRAMES;

  const handleConvert = async () => {
    if (!file || !videoUrl || !meta) return;
    setError(null);
    clearGif();
    setBusy(true);
    setProgress(0);
    cancelledRef.current = false;

    const workerVideo = document.createElement("video");
    workerVideo.muted = true;
    workerVideo.playsInline = true;
    workerVideo.preload = "auto";
    workerVideo.src = videoUrl;

    try {
      await new Promise<void>((resolve, reject) => {
        if (workerVideo.readyState >= 2) return resolve();
        workerVideo.onloadeddata = () => resolve();
        workerVideo.onerror = () => reject(new Error("Could not load video stream for conversion."));
      });

      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");

      const outW = Number(widthPreset);
      const outH = Math.max(1, Math.round((meta.h / meta.w) * outW));
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable.");

      const gif = GIFEncoder();
      const delayMs = Math.round(1000 / fps);
      const repeat = loopMode === "forever" ? 0 : -1;

      for (let i = 0; i < plannedFrames; i++) {
        if (cancelledRef.current) {
          setBusy(false);
          return;
        }
        const t = Math.min(meta.duration, startSec + i / fps);
        await seekVideo(workerVideo, t);
        ctx.drawImage(workerVideo, 0, 0, outW, outH);

        const { data } = ctx.getImageData(0, 0, outW, outH);
        const palette = quantize(data, 256);
        const indexed = applyPalette(data, palette);

        gif.writeFrame(indexed, outW, outH, {
          palette,
          delay: delayMs,
          repeat: i === 0 ? repeat : undefined,
        });

        setProgress((i + 1) / plannedFrames);
        await nextFrame();
      }

      if (cancelledRef.current) return;

      gif.finish();
      const bytes = gif.bytes();
      const blob = new Blob([new Uint8Array(bytes)], { type: "image/gif" });
      setGifBlob(blob);
      setGifUrl(URL.createObjectURL(blob));
    } catch (err) {
      if (!cancelledRef.current) {
        setError(errorMessage(err, "Failed to convert video to GIF."));
      }
    } finally {
      workerVideo.removeAttribute("src");
      workerVideo.load();
      setBusy(false);
    }
  };

  const resetAll = () => {
    cancelledRef.current = true;
    clearGif();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setFile(null);
    setMeta(null);
    setError(null);
  };

  const step = !file || !meta ? 0 : gifBlob ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FileVideo}
        tone="image"
        title="Video to GIF"
        description="Trim any MP4, WebM, or MOV video clip and convert it into a crisp animated GIF in your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file || !meta || !videoUrl ? (
        <Dropzone
          accept={VIDEO_ACCEPT}
          multiple={false}
          icon={FileVideo}
          buttonLabel="Choose video"
          validate={(f) => (isVideoFile(f) ? null : "Please select a video file (MP4, WebM, MOV).")}
          onFiles={handleFile}
          title="Drop a video here to convert to GIF"
          hint="Supports MP4, WebM, MOV, and OGV — processed privately on your device."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <Panel className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)} · {meta.w}×{meta.h} · Duration {formatSec(meta.duration)}
                </p>
              </div>
              <Button variant="ghost" size="sm" disabled={busy} onClick={resetAll}>
                <Trash2 className="size-4" aria-hidden />
                Change video
              </Button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent/50">
              <video
                src={videoUrl}
                controls
                muted
                playsInline
                className="max-h-[280px] w-full bg-black object-contain"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Start time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">
                    {formatSec(startSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, endSec - 0.2)}
                  step={0.1}
                  value={startSec}
                  disabled={busy}
                  onChange={(e) => {
                    setStartSec(Number(e.target.value));
                    clearGif();
                  }}
                  className="w-full accent-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>End time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">
                    {formatSec(endSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={Math.min(meta.duration, startSec + 0.2)}
                  max={Number(meta.duration.toFixed(1))}
                  step={0.1}
                  value={endSec}
                  disabled={busy}
                  onChange={(e) => {
                    setEndSec(Number(e.target.value));
                    clearGif();
                  }}
                  className="w-full accent-primary"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <OptionGroup<"5" | "10" | "12" | "15">
                label="Frame rate"
                value={fpsPreset}
                disabled={busy}
                onChange={(v) => {
                  setFpsPreset(v);
                  clearGif();
                }}
                options={[
                  { value: "5", label: "5 FPS" },
                  { value: "10", label: "10 FPS" },
                  { value: "12", label: "12 FPS" },
                  { value: "15", label: "15 FPS" },
                ]}
              />

              <OptionGroup<"320" | "480" | "640" | "800">
                label="GIF width"
                value={widthPreset}
                disabled={busy}
                onChange={(v) => {
                  setWidthPreset(v);
                  clearGif();
                }}
                options={[
                  { value: "320", label: "320px" },
                  { value: "480", label: "480px" },
                  { value: "640", label: "640px" },
                  { value: "800", label: "800px" },
                ]}
              />
            </div>

            <OptionGroup<LoopMode>
              label="Playback loop"
              value={loopMode}
              disabled={busy}
              onChange={(v) => {
                setLoopMode(v);
                clearGif();
              }}
              options={[
                { value: "forever", label: "Loop forever" },
                { value: "once", label: "Play once" },
              ]}
            />

            {exceedsCap && (
              <Notice tone="warn">
                Clip capped to the first {MAX_CLIP_FRAMES} frames ({(MAX_CLIP_FRAMES / fps).toFixed(1)}s at {fps} FPS) to keep GIF export fast in browser memory.
              </Notice>
            )}

            {busy && <ProgressBar value={progress} label={`Encoding ${plannedFrames} frames...`} />}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-sidebar-fg">
                Clip: <strong className="text-sidebar-fg-strong">{formatSec(clipDuration)}</strong> ·{" "}
                {plannedFrames} frames
              </p>
              <div className="flex items-center gap-2">
                {busy && (
                  <Button variant="outline" size="md" onClick={() => (cancelledRef.current = true)}>
                    <X className="size-4" aria-hidden />
                    Cancel
                  </Button>
                )}
                <Button size="lg" loading={busy} onClick={() => void handleConvert()}>
                  <Film className="size-4" aria-hidden />
                  {busy ? "Converting..." : gifBlob ? "Re-convert GIF" : "Convert to GIF"}
                </Button>
              </div>
            </div>
          </Panel>

          <Panel className="flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-sidebar-fg-strong">GIF Preview</h3>
              {gifBlob && <span className="text-xs font-medium text-sidebar-fg">{formatBytes(gifBlob.size)}</span>}
            </div>

            <div className="flex min-h-[260px] flex-1 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-4">
              {gifUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- live generated GIF blob preview
                <img
                  src={gifUrl}
                  alt="Converted GIF preview"
                  className="max-h-[360px] max-w-full rounded-xl shadow-md"
                />
              ) : (
                <p className="text-center text-xs text-sidebar-fg">
                  Select a start/end range and click &ldquo;Convert to GIF&rdquo; to preview your animation.
                </p>
              )}
            </div>

            {gifBlob && (
              <Button
                size="lg"
                variant="soft"
                onClick={() => downloadBlob(gifBlob, `${baseName(file.name)}.gif`)}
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
