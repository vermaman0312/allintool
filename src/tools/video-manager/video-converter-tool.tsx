"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  FileVideo,
  Film,
  Link2,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { inspectYouTubeInBrowser } from "@/lib/video-client";
import { deduplicateQualities, type VideoInspectResult, type VideoSourceKind } from "@/lib/video-parsers";
import { toolInputClass } from "@/tools/shared/copy-button";
import { downloadBlob } from "@/tools/shared/download";
import { Dropzone } from "@/tools/shared/dropzone";
import { baseName, errorMessage, formatBytes } from "@/tools/shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "@/tools/shared/ui";

const STEPS = ["Input", "Configure", "Download"];
const VIDEO_ACCEPT = "video/*,.mp4,.webm,.mov,.m4v,.ogv,.mkv";

type InputMode = "file" | "url";
type OutputFormat = "mp4" | "webm" | "mov" | "audio";
type ResolutionPreset = "original" | "480" | "720" | "1024" | "1080" | "1440" | "2100";
type CinemaPreset = "none" | "cinema-warm" | "noir" | "vintage" | "vivid";
type BitratePreset = "standard" | "high" | "ultra";

const RES_OPTIONS: { id: ResolutionPreset; label: string; targetHeight?: number }[] = [
  { id: "original", label: "Original" },
  { id: "480", label: "480p SD", targetHeight: 480 },
  { id: "720", label: "720p HD", targetHeight: 720 },
  { id: "1024", label: "1024px HD", targetHeight: 1024 },
  { id: "1080", label: "1080p Full HD", targetHeight: 1080 },
  { id: "1440", label: "1440p 2K", targetHeight: 1440 },
  { id: "2100", label: "2100p 4K", targetHeight: 2100 },
];

const CINEMA_FILTERS: Record<CinemaPreset, { label: string; filter: string }> = {
  none: { label: "Natural (Off)", filter: "none" },
  "cinema-warm": {
    label: "Cinematic Warm",
    filter: "contrast(1.14) saturate(1.18) sepia(0.14) brightness(0.97)",
  },
  noir: {
    label: "Film Noir",
    filter: "grayscale(1) contrast(1.32) brightness(0.95)",
  },
  vintage: {
    label: "35mm Film",
    filter: "contrast(1.08) saturate(0.88) sepia(0.24) brightness(1.02)",
  },
  vivid: {
    label: "Vivid HDR",
    filter: "contrast(1.18) saturate(1.35) brightness(1.03)",
  },
};

const BITRATE_BPS: Record<BitratePreset, number> = {
  standard: 4_000_000,
  high: 8_000_000,
  ultra: 16_000_000,
};

function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i.test(file.name);
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00.0";
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

function pickRecorderMime(format: OutputFormat): { mime: string; actualExt: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mime: "video/webm", actualExt: "webm" };
  }
  const candidatesByFormat: Record<OutputFormat, { mime: string; ext: string }[]> = {
    mp4: [
      { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
      { mime: "video/mp4;codecs=avc1", ext: "mp4" },
      { mime: "video/mp4", ext: "mp4" },
      { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
      { mime: "video/webm", ext: "webm" },
    ],
    mov: [
      { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mov" },
      { mime: "video/mp4", ext: "mov" },
      { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
      { mime: "video/webm", ext: "webm" },
    ],
    webm: [
      { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
      { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
      { mime: "video/webm", ext: "webm" },
    ],
    audio: [
      { mime: "audio/webm;codecs=opus", ext: "webm" },
      { mime: "audio/mp4", ext: "m4a" },
      { mime: "audio/webm", ext: "webm" },
    ],
  };

  for (const cand of candidatesByFormat[format]) {
    if (MediaRecorder.isTypeSupported(cand.mime)) {
      return { mime: cand.mime, actualExt: cand.ext };
    }
  }
  return { mime: format === "audio" ? "audio/webm" : "video/webm", actualExt: "webm" };
}

export function VideoConverterTool() {
  const [inputMode, setInputMode] = useState<InputMode>("file");
  const [urlSource, setUrlSource] = useState<VideoSourceKind>("youtube");
  const [urlInput, setUrlInput] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);

  const [sourceName, setSourceName] = useState("converted-video");
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ duration: number; w: number; h: number } | null>(null);

  // Conversion options
  const [format, setFormat] = useState<OutputFormat>("mp4");
  const [resolution, setResolution] = useState<ResolutionPreset>("1080");
  const [cinema, setCinema] = useState<CinemaPreset>("none");
  const [letterbox, setLetterbox] = useState(false);
  const [vignette, setVignette] = useState(false);
  const [fps, setFps] = useState<"24" | "30" | "60">("30");
  const [speed, setSpeed] = useState<"0.5" | "1" | "1.25" | "1.5" | "2">("1");
  const [bitrate, setBitrate] = useState<BitratePreset>("high");
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [muteAudio, setMuteAudio] = useState(false);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);

  // Progress & output
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outBlob, setOutBlob] = useState<Blob | null>(null);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [outExt, setOutExt] = useState("mp4");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancelFlagRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (outUrl) URL.revokeObjectURL(outUrl);
    };
  }, [outUrl]);

  const clearOutput = () => {
    if (outUrl) URL.revokeObjectURL(outUrl);
    setOutUrl(null);
    setOutBlob(null);
    setNote(null);
  };

  const loadLocalBlobUrl = (blobUrl: string, name: string) => {
    setError(null);
    clearOutput();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;

    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10;
      setSourceUrl(blobUrl);
      setSourceName(baseName(name));
      setMeta({
        duration: dur,
        w: probe.videoWidth || 1280,
        h: probe.videoHeight || 720,
      });
      setStartSec(0);
      setEndSec(Number(dur.toFixed(1)));
    };

    probe.onerror = () => {
      URL.revokeObjectURL(blobUrl);
      setError("Could not decode this video in the browser. Try an MP4 or WebM video.");
    };

    probe.src = blobUrl;
  };

  const handleFile = (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    loadLocalBlobUrl(URL.createObjectURL(picked), picked.name);
  };

  const handleLoadUrl = async (targetUrl: string) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError("Paste a video URL first.");
      return;
    }

    setError(null);
    setNote(null);
    clearOutput();
    setUrlLoading(true);

    try {
      let title = "remote-video";

      if (urlSource === "youtube") {
        const serverReq = fetch("/api/video/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: clean, source: "youtube" }),
        }).then(async (r) => {
          const d = (await r.json()) as VideoInspectResult & { error?: string };
          if (!r.ok || !d.qualities?.length) throw new Error(d.error || "Inspect failed");
          return d;
        });

        const [srv, brw] = await Promise.allSettled([serverReq, inspectYouTubeInBrowser(clean)]);
        const sVal = srv.status === "fulfilled" ? srv.value : null;
        const bVal = brw.status === "fulfilled" ? brw.value : null;
        const qualities = deduplicateQualities([
          ...(sVal?.qualities ?? []),
          ...(bVal?.qualities ?? []),
        ]);

        title = sVal?.title || bVal?.title || "youtube-video";
        const preferred =
          qualities.find((q) => q.hasVideo && q.hasAudio && q.url) ||
          qualities.find((q) => q.hasVideo && q.url) ||
          qualities[0];
        if (!preferred) throw new Error("No playable stream found for this YouTube link.");

        // Fetch bytes via direct CORS or server proxy into a local Blob so canvas conversion never hits tainted-canvas CORS errors!
        let streamRes: Response | null = null;
        if (preferred.url) {
          try {
            const direct = await fetch(preferred.url);
            if (direct.ok) streamRes = direct;
          } catch {
            // Try proxy below
          }
        }
        if (!streamRes) {
          const params = new URLSearchParams({
            source: "youtube",
            ext: preferred.container,
            title,
          });
          if (preferred.url) params.set("url", preferred.url);
          else if (sVal?.videoId && preferred.itag) {
            params.set("videoId", sVal.videoId);
            params.set("itag", String(preferred.itag));
            if (preferred.client) params.set("client", preferred.client);
          }
          const proxyRes = await fetch(`/api/video/download?${params.toString()}`);
          if (proxyRes.ok) streamRes = proxyRes;
        }
        if (!streamRes) {
          throw new Error(
            "Upstream blocked server-side fetch for this stream. Download it via Video Downloader and upload as Custom Video to convert.",
          );
        }
        const blob = await streamRes.blob();
        loadLocalBlobUrl(URL.createObjectURL(blob), title);
        return;
      }

      // "Other" URL
      const inspectRes = await fetch("/api/video/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: clean, source: "other" }),
      });
      const data = (await inspectRes.json()) as VideoInspectResult & { error?: string };
      if (!inspectRes.ok || !data.qualities?.length) {
        throw new Error(data.error || "No video streams found at that URL.");
      }

      title = data.title || "video";
      const pickedUrl = data.qualities[0]?.url;
      if (!pickedUrl) throw new Error("Missing stream URL.");

      let mediaRes: Response | null = null;
      try {
        const direct = await fetch(pickedUrl);
        if (direct.ok) mediaRes = direct;
      } catch {
        // Fall back to proxy
      }
      if (!mediaRes) {
        mediaRes = await fetch(
          `/api/video/download?source=other&url=${encodeURIComponent(pickedUrl)}&title=${encodeURIComponent(title)}`,
        );
      }
      if (!mediaRes.ok) {
        throw new Error(`Could not fetch video stream (HTTP ${mediaRes.status}).`);
      }

      const blob = await mediaRes.blob();
      loadLocalBlobUrl(URL.createObjectURL(blob), title);
    } catch (err) {
      setError(errorMessage(err, "Could not load video from URL."));
    } finally {
      setUrlLoading(false);
    }
  };

  const targetDims = useMemo(() => {
    if (!meta) return { w: 1280, h: 720 };
    const swapped = rotation === 90 || rotation === 270;
    const baseW = swapped ? meta.h : meta.w;
    const baseH = swapped ? meta.w : meta.h;

    const spec = RES_OPTIONS.find((r) => r.id === resolution);
    if (!spec?.targetHeight) {
      return { w: baseW - (baseW % 2), h: baseH - (baseH % 2) };
    }

    // For 1024px preset, target 1024px along longest/width; for 480/720/1080/1440/2100 target height (standard p-rating)
    if (resolution === "1024") {
      const w = 1024;
      const h = Math.max(2, Math.round((baseH / baseW) * w));
      return { w, h: h - (h % 2) };
    }

    const h = spec.targetHeight;
    const w = Math.max(2, Math.round((baseW / baseH) * h));
    return { w: w - (w % 2), h: h - (h % 2) };
  }, [meta, resolution, rotation]);

  const handleConvert = async () => {
    if (!sourceUrl || !meta) return;
    if (typeof MediaRecorder === "undefined") {
      setError("Video conversion is not supported in this browser.");
      return;
    }

    setError(null);
    clearOutput();
    setBusy(true);
    setProgress(0);
    cancelFlagRef.current = false;

    const video = document.createElement("video");
    video.src = sourceUrl;
    video.muted = true; // Play silently via Web Audio graph below when capturing audio
    video.playsInline = true;
    video.preload = "auto";
    video.playbackRate = Number(speed);

    let audioCtx: AudioContext | null = null;
    let rafId = 0;

    try {
      await new Promise<void>((resolve, reject) => {
        if (video.readyState >= 2) return resolve();
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error("Could not play source video."));
      });

      const clipStart = Math.max(0, startSec);
      const clipEnd = Math.max(clipStart + 0.2, Math.min(meta.duration, endSec));
      const clipSpan = clipEnd - clipStart;
      video.currentTime = clipStart;

      await new Promise<void>((resolve) => {
        video.addEventListener("seeked", () => resolve(), { once: true });
      });

      const { mime, actualExt } = pickRecorderMime(format);
      setOutExt(actualExt);
      if ((format === "mp4" || format === "mov") && actualExt === "webm") {
        setNote("This browser's MediaRecorder supports WebM natively — saved as high-quality .webm.");
      }

      let recordStream: MediaStream;
      const canvas = document.createElement("canvas");
      canvas.width = targetDims.w;
      canvas.height = targetDims.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");

      if (format === "audio") {
        audioCtx = new AudioContext();
        const srcNode = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        srcNode.connect(dest);
        video.muted = false;
        recordStream = dest.stream;
      } else {
        const canvasStream = canvas.captureStream(Number(fps));
        const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

        if (!muteAudio) {
          try {
            audioCtx = new AudioContext();
            const srcNode = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            srcNode.connect(dest);
            video.muted = false;
            for (const aTrack of dest.stream.getAudioTracks()) tracks.push(aTrack);
          } catch {
            // Video has no audio track or audio routing blocked; proceed video-only cleanly
          }
        }
        recordStream = new MediaStream(tracks);
      }

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(recordStream, {
        mimeType: mime,
        videoBitsPerSecond: format === "audio" ? undefined : BITRATE_BPS[bitrate],
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      const filterCss = CINEMA_FILTERS[cinema].filter;

      const drawFrame = () => {
        if (cancelFlagRef.current) {
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }

        if (format !== "audio") {
          ctx.save();
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.filter = filterCss;
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((rotation * Math.PI) / 180);

          const drawW = rotation === 90 || rotation === 270 ? canvas.height : canvas.width;
          const drawH = rotation === 90 || rotation === 270 ? canvas.width : canvas.height;
          ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();

          if (vignette) {
            const grad = ctx.createRadialGradient(
              canvas.width / 2,
              canvas.height / 2,
              Math.min(canvas.width, canvas.height) * 0.25,
              canvas.width / 2,
              canvas.height / 2,
              Math.max(canvas.width, canvas.height) * 0.72,
            );
            grad.addColorStop(0, "rgba(0,0,0,0)");
            grad.addColorStop(1, "rgba(0,0,0,0.58)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }

          if (letterbox) {
            const targetCinemaH = canvas.width / 2.35;
            const barH = Math.max(0, Math.round((canvas.height - targetCinemaH) / 2));
            if (barH > 0) {
              ctx.fillStyle = "#000000";
              ctx.fillRect(0, 0, canvas.width, barH);
              ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
            }
          }
        }

        const pct = Math.min(1, Math.max(0, (video.currentTime - clipStart) / clipSpan));
        setProgress(pct);

        if (video.currentTime >= clipEnd || video.ended) {
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }

        rafId = requestAnimationFrame(drawFrame);
      };

      recorder.start(250);
      await video.play();
      rafId = requestAnimationFrame(drawFrame);

      await donePromise;

      if (!cancelFlagRef.current) {
        const blob = new Blob(chunks, { type: mime });
        setOutBlob(blob);
        setOutUrl(URL.createObjectURL(blob));
        setProgress(1);
      }
    } catch (err) {
      if (!cancelFlagRef.current) {
        setError(errorMessage(err, "Failed to convert video."));
      }
    } finally {
      cancelAnimationFrame(rafId);
      recorderRef.current = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
      await audioCtx?.close().catch(() => {});
      setBusy(false);
    }
  };

  const resetAll = () => {
    cancelFlagRef.current = true;
    if (recorderRef.current?.state && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    clearOutput();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(null);
    setMeta(null);
    setError(null);
  };

  const step = !sourceUrl || !meta ? 0 : outBlob ? 2 : 1;
  const previewCssFilter = CINEMA_FILTERS[cinema].filter;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={RefreshCw}
        tone="video"
        title="Video Converter"
        description="Convert custom videos or video links into MP4, WebM, MOV, HD, 1024p, 1440p, or 2100p with cinematic color grading."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!sourceUrl || !meta ? (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4">
            <OptionGroup<InputMode>
              label="Video input source"
              value={inputMode}
              onChange={(m) => {
                setInputMode(m);
                setError(null);
              }}
              options={[
                { value: "file", label: "Custom Video (Upload)" },
                { value: "url", label: "Video URL" },
              ]}
            />

            {inputMode === "url" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLoadUrl(urlInput);
                }}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong sm:w-44">
                  Link type
                  <select
                    aria-label="URL source"
                    value={urlSource}
                    onChange={(e) => setUrlSource(e.target.value as VideoSourceKind)}
                    className={toolInputClass}
                  >
                    <option value="youtube">YouTube</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                  Video URL
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData("text").trim();
                      if (pasted && /^https?:\/\//i.test(pasted)) {
                        e.preventDefault();
                        setUrlInput(pasted);
                        void handleLoadUrl(pasted);
                      }
                    }}
                    placeholder={
                      urlSource === "youtube"
                        ? "Paste YouTube link..."
                        : "Paste direct MP4/WebM URL or webpage link..."
                    }
                    className={toolInputClass}
                  />
                </label>

                <Button type="submit" size="lg" loading={urlLoading} className="h-11 px-6">
                  {!urlLoading && <Link2 className="size-4" aria-hidden />}
                  {urlLoading ? "Loading..." : "Load Video"}
                </Button>
              </form>
            )}
          </Panel>

          {inputMode === "file" ? (
            <Dropzone
              accept={VIDEO_ACCEPT}
              multiple={false}
              icon={FileVideo}
              buttonLabel="Choose custom video"
              validate={(f) => (isVideoFile(f) ? null : "Please select a video file (MP4, WebM, MOV, MKV).")}
              onFiles={handleFile}
              title="Drop a custom video here to convert"
              hint="Supports MP4, WebM, MOV, and MKV — converted privately inside your browser."
            />
          ) : urlLoading ? (
            <Panel className="flex items-center justify-center gap-3 py-12 text-sm text-sidebar-fg">
              <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
              Fetching video stream for conversion…
            </Panel>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Left: Live Video Preview + Cinematic Grade Visualization */}
          <Panel className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{sourceName}</p>
                <p className="text-xs text-sidebar-fg">
                  Source: {meta.w}×{meta.h} · {formatSec(meta.duration)} → Output:{" "}
                  <strong className="text-sidebar-fg-strong">
                    {format === "audio" ? "Audio Track" : `${targetDims.w}×${targetDims.h}`}
                  </strong>
                </p>
              </div>
              <Button variant="ghost" size="sm" disabled={busy} onClick={resetAll}>
                <Trash2 className="size-4" aria-hidden />
                Change video
              </Button>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-sidebar-border bg-black">
              <video
                src={sourceUrl}
                controls
                playsInline
                style={{
                  filter: previewCssFilter,
                  transform: rotation ? `rotate(${rotation}deg)` : undefined,
                }}
                className="max-h-[320px] w-full object-contain transition-all duration-200"
              />
              {vignette && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: "radial-gradient(circle, transparent 42%, rgba(0,0,0,0.58) 100%)",
                  }}
                />
              )}
              {letterbox && (
                <>
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[12%] bg-black" />
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%] bg-black" />
                </>
              )}
            </div>

            {/* Converted Output Player */}
            {outBlob && outUrl && (
              <div className="flex flex-col gap-3 rounded-2xl border border-success/40 bg-success-soft/40 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-success">
                    Conversion Complete · {formatBytes(outBlob.size)}
                  </span>
                  <span className="font-mono uppercase text-sidebar-fg-strong">{outExt}</span>
                </div>
                {format === "audio" ? (
                  <audio src={outUrl} controls className="w-full" />
                ) : (
                  <video src={outUrl} controls className="max-h-[220px] w-full rounded-xl bg-black" />
                )}
                <Button
                  size="lg"
                  onClick={() =>
                    downloadBlob(
                      outBlob,
                      `${sourceName}-${resolution === "original" ? "converted" : resolution}.${outExt}`,
                    )
                  }
                  className="w-full"
                >
                  <Download className="size-4" aria-hidden />
                  Download Converted File ({formatBytes(outBlob.size)})
                </Button>
              </div>
            )}
          </Panel>

          {/* Right: Quality, Format & Cinematic Controls */}
          <Panel className="flex flex-col gap-5">
            <OptionGroup<OutputFormat>
              label="Output format"
              value={format}
              disabled={busy}
              onChange={(v) => {
                setFormat(v);
                clearOutput();
              }}
              options={[
                { value: "mp4", label: "MP4" },
                { value: "webm", label: "WebM" },
                { value: "mov", label: "MOV" },
                { value: "audio", label: "Audio Only" },
              ]}
            />

            {format !== "audio" && (
              <>
                <fieldset disabled={busy} className="min-w-0">
                  <legend className="mb-2 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                    Target Quality / Resolution
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {RES_OPTIONS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setResolution(r.id);
                          clearOutput();
                        }}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          resolution === r.id
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {/* Cinematic Effects */}
                <fieldset disabled={busy} className="min-w-0 rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-3.5">
                  <legend className="px-1 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                    <span className="inline-flex items-center gap-1">
                      <Clapperboard className="size-3.5" aria-hidden />
                      Cinematic Mode
                    </span>
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(CINEMA_FILTERS) as CinemaPreset[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setCinema(key);
                          clearOutput();
                        }}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          cinema === key
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-sidebar-border text-sidebar-fg hover:border-primary/40"
                        }`}
                      >
                        {CINEMA_FILTERS[key].label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
                      <input
                        type="checkbox"
                        checked={letterbox}
                        onChange={(e) => {
                          setLetterbox(e.target.checked);
                          clearOutput();
                        }}
                        className="size-4 accent-primary"
                      />
                      <Sparkles className="size-3.5 text-primary" aria-hidden />
                      21:9 Cinema Letterbox Bars
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
                      <input
                        type="checkbox"
                        checked={vignette}
                        onChange={(e) => {
                          setVignette(e.target.checked);
                          clearOutput();
                        }}
                        className="size-4 accent-primary"
                      />
                      Cinematic Vignette
                    </label>
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <OptionGroup<"24" | "30" | "60">
                    label="Frame rate"
                    value={fps}
                    disabled={busy}
                    onChange={(v) => {
                      setFps(v);
                      clearOutput();
                    }}
                    options={[
                      { value: "24", label: "24 FPS (Film)" },
                      { value: "30", label: "30 FPS" },
                      { value: "60", label: "60 FPS" },
                    ]}
                  />

                  <OptionGroup<BitratePreset>
                    label="Encoding bitrate"
                    value={bitrate}
                    disabled={busy}
                    onChange={(v) => {
                      setBitrate(v);
                      clearOutput();
                    }}
                    options={[
                      { value: "standard", label: "Standard" },
                      { value: "high", label: "High" },
                      { value: "ultra", label: "Ultra" },
                    ]}
                  />
                </div>
              </>
            )}

            {/* Trim, Speed, Rotate & Audio */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Trim Start</span>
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
                    clearOutput();
                  }}
                  className="w-full accent-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Trim End</span>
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
                    clearOutput();
                  }}
                  className="w-full accent-primary"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <OptionGroup<"0.5" | "1" | "1.25" | "1.5" | "2">
                label="Speed"
                value={speed}
                disabled={busy}
                onChange={(v) => {
                  setSpeed(v);
                  clearOutput();
                }}
                options={[
                  { value: "0.5", label: "0.5×" },
                  { value: "1", label: "1×" },
                  { value: "1.25", label: "1.25×" },
                  { value: "1.5", label: "1.5×" },
                  { value: "2", label: "2×" },
                ]}
              />

              <div className="flex items-center gap-2">
                {format !== "audio" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270);
                      clearOutput();
                    }}
                  >
                    <RotateCw className="size-3.5" aria-hidden />
                    Rotate ({rotation}°)
                  </Button>
                )}
                {format !== "audio" && (
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sidebar-fg-strong">
                    <input
                      type="checkbox"
                      checked={muteAudio}
                      disabled={busy}
                      onChange={(e) => setMuteAudio(e.target.checked)}
                      className="size-4 accent-primary"
                    />
                    Mute audio
                  </label>
                )}
              </div>
            </div>

            {note && <Notice tone="warn">{note}</Notice>}
            {busy && <ProgressBar value={progress} label="Converting video..." />}

            <div className="flex justify-end gap-2 pt-1">
              {busy && (
                <Button
                  variant="outline"
                  onClick={() => {
                    cancelFlagRef.current = true;
                    if (recorderRef.current?.state && recorderRef.current.state !== "inactive") {
                      recorderRef.current.stop();
                    }
                  }}
                >
                  <X className="size-4" aria-hidden />
                  Cancel
                </Button>
              )}
              <Button size="lg" loading={busy} onClick={() => void handleConvert()}>
                <Film className="size-4" aria-hidden />
                {busy ? "Converting..." : outBlob ? "Re-convert Video" : "Convert Video"}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
