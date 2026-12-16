"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  Link2,
  LoaderCircle,
  Music,
  Play,
  Scissors,
  Sliders,
  Square,
  Trash2,
} from "lucide-react";
import type { VideoSourceKind } from "@/lib/video-parsers";
import { toneStyle } from "@/lib/tones";
import { toolInputClass } from "../shared/copy-button";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, safeFileName } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import { loadAudioBufferFromUrl } from "./audio-url";
import {
  AUDIO_ACCEPT,
  decodeAudioFile,
  encodeAudioBufferToMp3,
  encodeAudioBufferToWav,
  formatDuration,
  isAudioFile,
  processAudioBuffer,
} from "./audio-wav";

const STEPS = ["Upload", "Edit", "Download"];

type InputMode = "file" | "url";
type TrimMode = "keep" | "cut-middle";
type OutputChoice = "wav" | "mp3-320" | "mp3-192" | "mp3-128";

export function TrimAudioTool() {
  const [inputMode, setInputMode] = useState<InputMode>("file");
  const [urlSource, setUrlSource] = useState<VideoSourceKind>("youtube");
  const [urlInput, setUrlInput] = useState("");
  const [loadStatus, setLoadStatus] = useState<string | null>(null);

  const [title, setTitle] = useState("audio");
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);

  // Basic + advanced trim controls
  const [trimMode, setTrimMode] = useState<TrimMode>("keep");
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);
  const [gainPct, setGainPct] = useState(100);
  const [speed, setSpeed] = useState<"0.75" | "1" | "1.25" | "1.5" | "2">("1");
  const [normalize, setNormalize] = useState(false);
  const [outputChoice, setOutputChoice] = useState<OutputChoice>("mp3-192");

  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playbackRef = useRef<{ ctx: AudioContext; source: AudioBufferSourceNode } | null>(null);

  const stopPlayback = () => {
    const active = playbackRef.current;
    if (active) {
      try {
        active.source.stop();
      } catch {
        // already ended
      }
      void active.ctx.close().catch(() => {});
      playbackRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => () => stopPlayback(), []);

  const applyDecodedBuffer = (decoded: AudioBuffer, name: string) => {
    setBuffer(decoded);
    setTitle(name);
    setStartSec(0);
    setEndSec(Number(decoded.duration.toFixed(1)));
    setFadeInSec(0);
    setFadeOutSec(0);
    setGainPct(100);
    setSpeed("1");
    setNormalize(false);
    setDownloaded(false);
    setExportProgress(null);
  };

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    stopPlayback();
    setError(null);
    setBusy(true);
    setLoadStatus("Decoding audio file...");
    try {
      const decoded = await decodeAudioFile(picked);
      applyDecodedBuffer(decoded, baseName(picked.name));
    } catch (err) {
      setError(errorMessage(err, "Could not decode this audio file."));
    } finally {
      setBusy(false);
      setLoadStatus(null);
    }
  };

  const handleLoadUrl = async (targetUrl: string) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError("Paste a YouTube or audio/video URL first.");
      return;
    }
    stopPlayback();
    setError(null);
    setBusy(true);
    setLoadStatus("Inspecting URL...");
    try {
      const loaded = await loadAudioBufferFromUrl(clean, urlSource, setLoadStatus);
      applyDecodedBuffer(loaded.buffer, loaded.title);
    } catch (err) {
      setError(errorMessage(err, "Failed to load audio from URL."));
    } finally {
      setBusy(false);
      setLoadStatus(null);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !buffer) return;

    const width = 760;
    const height = 140;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    const data = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / width));
    const mid = height / 2;

    const startPx = (startSec / buffer.duration) * width;
    const endPx = (endSec / buffer.duration) * width;

    ctx.fillStyle = trimMode === "keep" ? "rgba(124, 58, 237, 0.14)" : "rgba(211, 58, 58, 0.14)";
    ctx.fillRect(startPx, 0, Math.max(1, endPx - startPx), height);

    for (let x = 0; x < width; x++) {
      let min = 1;
      let max = -1;
      const offset = x * step;
      for (let i = 0; i < step && offset + i < data.length; i++) {
        const v = data[offset + i];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const inside = x >= startPx && x <= endPx;
      const kept = trimMode === "keep" ? inside : !inside;
      ctx.fillStyle = kept ? "#7c3aed" : "rgba(100, 116, 139, 0.3)";
      const top = mid + min * (mid - 8);
      const barH = Math.max(2, (max - min) * (mid - 8));
      ctx.fillRect(x, top, 1, barH);
    }
  }, [buffer, startSec, endSec, trimMode]);

  const togglePreview = async () => {
    if (!buffer) return;
    if (playing) {
      stopPlayback();
      return;
    }
    try {
      const processed = await processAudioBuffer(buffer, {
        startSec,
        endSec,
        mode: trimMode,
        fadeInSec,
        fadeOutSec,
        gain: gainPct / 100,
        speed: Number(speed),
        normalize,
      });
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createBufferSource();
      source.buffer = processed;
      source.connect(ctx.destination);
      source.onended = () => {
        if (playbackRef.current?.source === source) {
          void ctx.close().catch(() => {});
          playbackRef.current = null;
          setPlaying(false);
        }
      };
      playbackRef.current = { ctx, source };
      setPlaying(true);
      source.start(0);
    } catch (err) {
      setError(errorMessage(err, "Could not preview processed audio."));
    }
  };

  const handleDownload = async () => {
    if (!buffer) return;
    setError(null);
    setExportProgress(0.05);
    try {
      const processed = await processAudioBuffer(buffer, {
        startSec,
        endSec,
        mode: trimMode,
        fadeInSec,
        fadeOutSec,
        gain: gainPct / 100,
        speed: Number(speed),
        normalize,
      });

      const stem = safeFileName(title, "audio");
      if (outputChoice === "wav") {
        setExportProgress(0.6);
        const wav = encodeAudioBufferToWav(processed);
        setExportProgress(1);
        downloadBlob(wav, `${stem}-trimmed.wav`);
      } else {
        const kbps = outputChoice === "mp3-320" ? 320 : outputChoice === "mp3-128" ? 128 : 192;
        const mp3 = await encodeAudioBufferToMp3(processed, kbps, (p) =>
          setExportProgress(0.1 + p * 0.9),
        );
        downloadBlob(mp3, `${stem}-trimmed-${kbps}kbps.mp3`);
      }
      setDownloaded(true);
    } catch (err) {
      setError(errorMessage(err, "Failed to export trimmed audio."));
      setExportProgress(null);
    }
  };

  const step = !buffer ? 0 : downloaded ? 2 : 1;
  const outputSeconds =
    buffer === null
      ? 0
      : (trimMode === "keep"
          ? Math.max(0, endSec - startSec)
          : Math.max(0, buffer.duration - (endSec - startSec))) / Number(speed);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Scissors}
        tone="audio"
        title="Trim Audio"
        description="Load audio from a URL or custom upload, trim precisely with fades, speed & normalization, and download WAV or MP3."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!buffer ? (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4">
            <OptionGroup<InputMode>
              label="Audio source"
              value={inputMode}
              disabled={busy}
              onChange={(m) => {
                setInputMode(m);
                setError(null);
              }}
              options={[
                { value: "file", label: "Custom Upload" },
                { value: "url", label: "From URL" },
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
                    disabled={busy}
                    onChange={(e) => setUrlSource(e.target.value as VideoSourceKind)}
                    className={toolInputClass}
                  >
                    <option value="youtube">YouTube</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                  Audio / Video URL
                  <input
                    type="url"
                    value={urlInput}
                    disabled={busy}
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
                        : "Paste direct MP3/WAV/MP4 or webpage URL..."
                    }
                    className={toolInputClass}
                  />
                </label>

                <Button type="submit" size="lg" loading={busy} className="h-11 px-6">
                  {!busy && <Link2 className="size-4" aria-hidden />}
                  {busy ? "Loading..." : "Load Audio"}
                </Button>
              </form>
            )}
          </Panel>

          {inputMode === "file" ? (
            <Dropzone
              accept={AUDIO_ACCEPT}
              multiple={false}
              disabled={busy}
              icon={Music}
              buttonLabel="Choose audio"
              validate={(f) => (isAudioFile(f) ? null : "Please select an audio file (MP3, WAV, OGG, M4A, FLAC).")}
              onFiles={(f) => void handleFile(f)}
              title={busy ? loadStatus || "Decoding audio..." : "Drop an audio file here to trim"}
              hint="Preview the waveform, customize fades/speed/volume, and download."
            />
          ) : busy ? (
            <Panel className="flex items-center justify-center gap-3 py-12 text-sm text-sidebar-fg">
              <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
              {loadStatus || "Loading audio..."}
            </Panel>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                style={toneStyle("audio")}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/20"
              >
                <Music className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{title}</p>
                <p className="text-xs text-sidebar-fg">
                  Total length {formatDuration(buffer.duration)} · {buffer.sampleRate} Hz
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                stopPlayback();
                setBuffer(null);
                setDownloaded(false);
                setExportProgress(null);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Change audio
            </Button>
          </Panel>

          <Panel className="flex flex-col gap-5">
            <div className="overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-3">
              <canvas ref={canvasRef} className="h-32 w-full" />
            </div>

            <OptionGroup<TrimMode>
              label="Trim behavior"
              value={trimMode}
              onChange={(m) => {
                setTrimMode(m);
                setDownloaded(false);
              }}
              options={[
                { value: "keep", label: "Keep Selection", hint: "Export only between Start and End" },
                { value: "cut-middle", label: "Cut Middle", hint: "Remove middle and stitch ends together" },
              ]}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Start time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">
                    {formatDuration(startSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, endSec - 0.1)}
                  step={0.1}
                  value={startSec}
                  onChange={(e) => {
                    setStartSec(Number(e.target.value));
                    setDownloaded(false);
                  }}
                  className="w-full accent-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>End time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">
                    {formatDuration(endSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={Math.min(buffer.duration, startSec + 0.1)}
                  max={Number(buffer.duration.toFixed(1))}
                  step={0.1}
                  value={endSec}
                  onChange={(e) => {
                    setEndSec(Number(e.target.value));
                    setDownloaded(false);
                  }}
                  className="w-full accent-primary"
                />
              </label>
            </div>

            {/* Advanced Trim Controls */}
            <fieldset className="rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-4">
              <legend className="px-1 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                <span className="inline-flex items-center gap-1">
                  <Sliders className="size-3.5" aria-hidden />
                  Advanced Audio Tools
                </span>
              </legend>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-sidebar-fg">
                    <span>Fade in</span>
                    <span className="font-mono font-semibold text-sidebar-fg-strong">{fadeInSec.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.2}
                    value={fadeInSec}
                    onChange={(e) => setFadeInSec(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-sidebar-fg">
                    <span>Fade out</span>
                    <span className="font-mono font-semibold text-sidebar-fg-strong">{fadeOutSec.toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.2}
                    value={fadeOutSec}
                    onChange={(e) => setFadeOutSec(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-sidebar-fg">
                    <span>Volume boost</span>
                    <span className="font-mono font-semibold text-sidebar-fg-strong">{gainPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={200}
                    step={5}
                    value={gainPct}
                    onChange={(e) => setGainPct(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                <OptionGroup<"0.75" | "1" | "1.25" | "1.5" | "2">
                  label="Playback speed"
                  value={speed}
                  onChange={setSpeed}
                  options={[
                    { value: "0.75", label: "0.75×" },
                    { value: "1", label: "1×" },
                    { value: "1.25", label: "1.25×" },
                    { value: "1.5", label: "1.5×" },
                    { value: "2", label: "2×" },
                  ]}
                />

                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
                  <input
                    type="checkbox"
                    checked={normalize}
                    onChange={(e) => setNormalize(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Auto-normalize volume peak
                </label>
              </div>
            </fieldset>

            <OptionGroup<OutputChoice>
              label="Download format"
              value={outputChoice}
              onChange={setOutputChoice}
              options={[
                { value: "mp3-320", label: "MP3 320 kbps" },
                { value: "mp3-192", label: "MP3 192 kbps" },
                { value: "mp3-128", label: "MP3 128 kbps" },
                { value: "wav", label: "Lossless WAV" },
              ]}
            />

            {exportProgress !== null && exportProgress < 1 && (
              <ProgressBar value={exportProgress} label="Preparing & encoding trimmed audio..." />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-sidebar-fg">
                Final output duration: <strong className="text-sidebar-fg-strong">{formatDuration(outputSeconds)}</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="md" onClick={() => void togglePreview()}>
                  {playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  {playing ? "Stop preview" : "Preview result"}
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  loading={exportProgress !== null && exportProgress < 1}
                  onClick={() => void handleDownload()}
                >
                  <Download className="size-4" aria-hidden />
                  Download Trimmed Audio
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
