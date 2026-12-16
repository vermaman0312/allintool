"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Disc3,
  Download,
  Layers,
  LoaderCircle,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Waves,
} from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, nextFrame, safeFileName, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import {
  AUDIO_ACCEPT,
  decodeAudioFile,
  encodeAudioBufferToMp3,
  encodeAudioBufferToWav,
  formatDuration,
  isAudioFile,
  mergeAudioBuffersAdvanced,
} from "./audio-wav";
import {
  buildLofiAudioGraph,
  LOFI_PRESETS,
  type LiveLofiGraph,
  type LofiBitCrush,
  type LofiPresetId,
  type LofiSettings,
  renderLofiMixOffline,
} from "./lofi-dsp";

const STEPS = ["Upload / Merge", "Lofi Mix Studio", "Download"];

type TrackItem = {
  id: string;
  file: File;
  buffer: AudioBuffer;
};

type MergeStyle = "crossfade" | "seamless";
type OutputChoice = "mp3-320" | "mp3-192" | "mp3-128" | "wav";

interface ProcessLogItem {
  id: string;
  label: string;
  status: "done" | "active" | "pending";
}

interface PlaybackSession {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  analyser: AnalyserNode;
  graph: LiveLofiGraph;
  rafId: number;
  offsetSec: number;
  startedAtCtxTime: number;
  speedAtStart: number;
}

export function LofiMixTool() {
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [mergeStyle, setMergeStyle] = useState<MergeStyle>("crossfade");
  const [masterBuffer, setMasterBuffer] = useState<AudioBuffer | null>(null);
  const [masterTitle, setMasterTitle] = useState("lofi-mix");

  // Preparation / merge progress
  const [prepStage, setPrepStage] = useState<string | null>(null);
  const [prepProgress, setPrepProgress] = useState<number | null>(null);

  // Lofi & Slow+Reverb controls
  const [presetId, setPresetId] = useState<LofiPresetId>("classic");
  const [settings, setSettings] = useState<LofiSettings>(() => ({ ...LOFI_PRESETS[0].settings }));
  const [showAdvanced, setShowAdvanced] = useState(true);
  const [outputChoice, setOutputChoice] = useState<OutputChoice>("mp3-320");

  // Live preview playback & visualizer state
  const [playing, setPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);

  // Offline Lofi render + download states
  const [renderedBuffer, setRenderedBuffer] = useState<AudioBuffer | null>(null);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [renderStage, setRenderStage] = useState<string | null>(null);
  const [renderProgress, setRenderProgress] = useState<number | null>(null);
  const [downloadStage, setDownloadStage] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadedFile, setDownloadedFile] = useState<{ name: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sessionRef = useRef<PlaybackSession | null>(null);
  const settingsRef = useRef<LofiSettings>(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const cleanupPlaybackNodes = useCallback(() => {
    const s = sessionRef.current;
    if (!s) return;
    if (s.rafId) window.cancelAnimationFrame(s.rafId);
    try {
      s.source.onended = null;
      s.source.stop();
    } catch {
      // already stopped
    }
    s.graph.stopNoiseAndLfo();
    void s.ctx.close().catch(() => {});
    sessionRef.current = null;
  }, []);

  const stopPlayback = useCallback(
    (resetHead = false) => {
      const s = sessionRef.current;
      if (s) {
        const elapsedSource = (s.ctx.currentTime - s.startedAtCtxTime) * s.speedAtStart;
        const pos = Math.max(0, Math.min(masterBuffer?.duration ?? 0, s.offsetSec + elapsedSource));
        cleanupPlaybackNodes();
        setPlayheadSec(resetHead ? 0 : pos);
      } else if (resetHead) {
        setPlayheadSec(0);
      }
      setPlaying(false);
    },
    [cleanupPlaybackNodes, masterBuffer],
  );

  useEffect(() => () => cleanupPlaybackNodes(), [cleanupPlaybackNodes]);

  const invalidateRendered = useCallback(() => {
    setRenderedBuffer(null);
    setSettingsDirty(true);
    setDownloadedFile(null);
    setDownloadProgress(null);
    setDownloadStage(null);
  }, []);

  const rebuildMasterFromTracks = useCallback(
    async (nextTracks: TrackItem[], style: MergeStyle) => {
      stopPlayback(true);
      invalidateRendered();
      if (nextTracks.length === 0) {
        setMasterBuffer(null);
        setPrepStage(null);
        setPrepProgress(null);
        return;
      }

      if (nextTracks.length === 1) {
        setPrepStage("Preparing single audio track for Lofi Mix Studio...");
        setPrepProgress(0.65);
        await nextFrame();
        setMasterBuffer(nextTracks[0].buffer);
        setMasterTitle(baseName(nextTracks[0].file.name));
        setPrepProgress(1);
        setPrepStage("Single audio loaded into Lofi Mix Studio.");
        return;
      }

      setPrepStage(`Merging ${nextTracks.length} audio files into one seamless track...`);
      setPrepProgress(0.3);
      await nextFrame();
      const merged = await mergeAudioBuffersAdvanced(
        nextTracks.map((t) => t.buffer),
        {
          gapSeconds: 0,
          crossfadeSeconds: style === "crossfade" ? 0.8 : 0,
          normalizeTracks: true,
          masterFadeSec: 0,
        },
      );
      setMasterBuffer(merged);
      setMasterTitle(`${baseName(nextTracks[0].file.name)}-merged-${nextTracks.length}tracks`);
      setPrepProgress(1);
      setPrepStage(`Merged ${nextTracks.length} tracks into one unified audio (${formatDuration(merged.duration)}).`);
    },
    [invalidateRendered, stopPlayback],
  );

  const handleUploadFiles = async (incoming: File[], append = false) => {
    if (!incoming.length) return;
    setError(null);
    stopPlayback(true);
    invalidateRendered();

    const baseList = append ? tracks : [];
    const decodedList: TrackItem[] = [];
    setPrepStage(`Decoding 0 of ${incoming.length} audio file${incoming.length > 1 ? "s" : ""}...`);
    setPrepProgress(0.05);

    try {
      for (let i = 0; i < incoming.length; i++) {
        const f = incoming[i];
        setPrepStage(`Decoding track ${i + 1} of ${incoming.length}: ${f.name}`);
        setPrepProgress(0.08 + ((i + 0.5) / incoming.length) * 0.45);
        await nextFrame();
        const buf = await decodeAudioFile(f);
        decodedList.push({ id: uid("lofi"), file: f, buffer: buf });
      }
      const nextTracks = [...baseList, ...decodedList];
      setTracks(nextTracks);
      await rebuildMasterFromTracks(nextTracks, mergeStyle);
    } catch (err) {
      setError(errorMessage(err, "Could not decode one of the uploaded audio files."));
      setPrepStage(null);
      setPrepProgress(null);
    }
  };

  const handleMoveTrack = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= tracks.length) return;
    const next = [...tracks];
    [next[index], next[target]] = [next[target], next[index]];
    setTracks(next);
    try {
      await rebuildMasterFromTracks(next, mergeStyle);
    } catch (err) {
      setError(errorMessage(err, "Failed to reorder and merge tracks."));
    }
  };

  const handleRemoveTrack = async (id: string) => {
    const next = tracks.filter((t) => t.id !== id);
    setTracks(next);
    try {
      await rebuildMasterFromTracks(next, mergeStyle);
    } catch (err) {
      setError(errorMessage(err, "Failed to update track list."));
    }
  };

  const handleMergeStyleChange = async (style: MergeStyle) => {
    setMergeStyle(style);
    if (tracks.length > 1) {
      try {
        await rebuildMasterFromTracks(tracks, style);
      } catch (err) {
        setError(errorMessage(err, "Failed to re-merge tracks."));
      }
    }
  };

  const updateSetting = <K extends keyof LofiSettings>(key: K, value: LofiSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      const s = sessionRef.current;
      if (s) {
        s.graph.updateSettings(next);
        if (key === "speed") {
          const elapsed = (s.ctx.currentTime - s.startedAtCtxTime) * s.speedAtStart;
          s.offsetSec = Math.min(masterBuffer?.duration ?? 0, s.offsetSec + elapsed);
          s.startedAtCtxTime = s.ctx.currentTime;
          s.speedAtStart = Number(value);
          s.source.playbackRate.setTargetAtTime(Number(value), s.ctx.currentTime, 0.03);
        }
      }
      return next;
    });
    invalidateRendered();
  };

  const applyPreset = (id: LofiPresetId) => {
    const found = LOFI_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    const next = { ...found.settings };
    setSettings(next);
    const s = sessionRef.current;
    if (s) {
      s.graph.updateSettings(next);
      const elapsed = (s.ctx.currentTime - s.startedAtCtxTime) * s.speedAtStart;
      s.offsetSec = Math.min(masterBuffer?.duration ?? 0, s.offsetSec + elapsed);
      s.startedAtCtxTime = s.ctx.currentTime;
      s.speedAtStart = next.speed;
      s.source.playbackRate.setTargetAtTime(next.speed, s.ctx.currentTime, 0.03);
    }
    invalidateRendered();
  };

  // Precompute waveform peaks from masterBuffer for fast interactive canvas drawing
  const waveformPeaks = useMemo(() => {
    if (!masterBuffer) return [];
    const data = masterBuffer.getChannelData(0);
    const bars = 120;
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks: number[] = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      const start = i * step;
      const end = Math.min(data.length, start + step);
      for (let j = start; j < end; j += Math.max(1, Math.floor(step / 24))) {
        const v = Math.abs(data[j]);
        if (v > max) max = v;
      }
      peaks.push(max);
    }
    return peaks;
  }, [masterBuffer]);

  // Draw static / scrubbed waveform when idle
  useEffect(() => {
    if (playing) return;
    const canvas = canvasRef.current;
    if (!canvas || !masterBuffer) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle lofi twilight gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "rgba(24, 24, 48, 0.96)");
    grad.addColorStop(0.55, "rgba(49, 32, 74, 0.96)");
    grad.addColorStop(1, "rgba(31, 41, 68, 0.96)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grid glow line
    ctx.strokeStyle = "rgba(196, 181, 253, 0.12)";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const progress = masterBuffer.duration > 0 ? playheadSec / masterBuffer.duration : 0;
    const barWidth = w / Math.max(1, waveformPeaks.length);

    waveformPeaks.forEach((peak, idx) => {
      const barH = Math.max(6, peak * (h * 0.72));
      const x = idx * barWidth + barWidth * 0.18;
      const bw = Math.max(2, barWidth * 0.64);
      const y = (h - barH) / 2;
      const played = idx / Math.max(1, waveformPeaks.length) <= progress;
      ctx.fillStyle = played ? "rgba(244, 114, 182, 0.95)" : "rgba(167, 139, 250, 0.42)";
      ctx.beginPath();
      ctx.roundRect(x, y, bw, barH, 3);
      ctx.fill();
    });

    // Playhead indicator
    const px = Math.max(1, Math.min(w - 2, progress * w));
    ctx.fillStyle = "#f9a8d4";
    ctx.fillRect(px - 1, 8, 2, h - 16);
  }, [masterBuffer, playing, playheadSec, waveformPeaks]);

  const startPlaybackFrom = async (offsetSec: number) => {
    if (!masterBuffer) return;
    cleanupPlaybackNodes();
    setError(null);

    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      if (ctx.state === "suspended") await ctx.resume();

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      const cur = settingsRef.current;
      const graph = buildLofiAudioGraph(ctx, cur, ctx.destination, analyser);
      const source = ctx.createBufferSource();
      source.buffer = masterBuffer;
      source.playbackRate.value = cur.speed;
      source.connect(graph.input);

      const safeOffset = Math.max(0, Math.min(Math.max(0, masterBuffer.duration - 0.05), offsetSec));
      const session: PlaybackSession = {
        ctx,
        source,
        analyser,
        graph,
        rafId: 0,
        offsetSec: safeOffset,
        startedAtCtxTime: ctx.currentTime,
        speedAtStart: cur.speed,
      };
      sessionRef.current = session;

      source.onended = () => {
        if (sessionRef.current?.source === source) {
          cleanupPlaybackNodes();
          setPlaying(false);
          setPlayheadSec(0);
        }
      };

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const waveData = new Uint8Array(analyser.fftSize);

      const drawLiveFrame = () => {
        const active = sessionRef.current;
        if (!active) return;

        const elapsed = (active.ctx.currentTime - active.startedAtCtxTime) * active.speedAtStart;
        const pos = Math.min(masterBuffer.duration, active.offsetSec + elapsed);
        setPlayheadSec(pos);

        const canvas = canvasRef.current;
        if (canvas) {
          const c = canvas.getContext("2d");
          if (c) {
            const w = canvas.width;
            const h = canvas.height;
            c.clearRect(0, 0, w, h);

            const bg = c.createLinearGradient(0, 0, w, h);
            bg.addColorStop(0, "rgba(22, 19, 44, 0.98)");
            bg.addColorStop(0.5, "rgba(54, 30, 82, 0.98)");
            bg.addColorStop(1, "rgba(25, 38, 66, 0.98)");
            c.fillStyle = bg;
            c.fillRect(0, 0, w, h);

            active.analyser.getByteFrequencyData(freqData);
            active.analyser.getByteTimeDomainData(waveData);

            // Spectrum bars across canvas
            const bars = 64;
            const barStep = w / bars;
            for (let i = 0; i < bars; i++) {
              const mag = freqData[i] / 255;
              const bh = Math.max(4, mag * (h * 0.68));
              const x = i * barStep + 2;
              const bw = Math.max(3, barStep - 4);
              const hue = 275 + (i / bars) * 60;
              c.fillStyle = `hsla(${hue}, 88%, 72%, ${0.35 + mag * 0.55})`;
              c.beginPath();
              c.roundRect(x, h - bh - 10, bw, bh, 4);
              c.fill();
            }

            // Oscilloscope ribbon overlay
            c.strokeStyle = "rgba(249, 168, 212, 0.9)";
            c.lineWidth = 2;
            c.beginPath();
            for (let i = 0; i < waveData.length; i++) {
              const v = waveData[i] / 128 - 1;
              const x = (i / (waveData.length - 1)) * w;
              const y = h * 0.38 + v * (h * 0.24);
              if (i === 0) c.moveTo(x, y);
              else c.lineTo(x, y);
            }
            c.stroke();

            // Progress scrub bar along top
            const pct = masterBuffer.duration > 0 ? pos / masterBuffer.duration : 0;
            c.fillStyle = "rgba(244, 114, 182, 0.95)";
            c.fillRect(0, 0, pct * w, 4);
          }
        }

        active.rafId = window.requestAnimationFrame(drawLiveFrame);
      };

      setPlaying(true);
      source.start(0, safeOffset);
      graph.startNoiseAndLfo(0);
      session.rafId = window.requestAnimationFrame(drawLiveFrame);
    } catch (err) {
      cleanupPlaybackNodes();
      setPlaying(false);
      setError(errorMessage(err, "Unable to start Lofi live audio preview."));
    }
  };

  const handleTogglePlay = async () => {
    if (playing) {
      stopPlayback(false);
      return;
    }
    const restart = masterBuffer && playheadSec >= masterBuffer.duration - 0.15 ? 0 : playheadSec;
    await startPlaybackFrom(restart);
  };

  const handleCanvasSeek = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!masterBuffer || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const targetSec = ratio * masterBuffer.duration;
    setPlayheadSec(targetSec);
    if (playing) {
      await startPlaybackFrom(targetSec);
    }
  };

  const handleGenerateLofiMix = async (): Promise<AudioBuffer | null> => {
    if (!masterBuffer) return null;
    stopPlayback(false);
    setError(null);
    setDownloadedFile(null);
    setRenderStage("Initializing Lofi Mix processor...");
    setRenderProgress(0.05);

    try {
      const rendered = await renderLofiMixOffline(masterBuffer, settings, (stage, p) => {
        setRenderStage(stage);
        setRenderProgress(p);
      });
      setRenderedBuffer(rendered);
      setSettingsDirty(false);
      setRenderStage(`Mix complete (${formatDuration(rendered.duration)}) — Ready to download.`);
      setRenderProgress(1);
      return rendered;
    } catch (err) {
      setError(errorMessage(err, "Failed to render Lofi mix."));
      setRenderStage(null);
      setRenderProgress(null);
      return null;
    }
  };

  const handleDownloadLofiMix = async () => {
    if (!masterBuffer) return;
    setError(null);

    let targetBuffer = renderedBuffer;
    if (!targetBuffer || settingsDirty) {
      targetBuffer = await handleGenerateLofiMix();
      if (!targetBuffer) return;
    }

    setDownloadStage("Preparing converted audio for download...");
    setDownloadProgress(0.05);

    try {
      let blob: Blob;
      let ext: string;
      const base = safeFileName(masterTitle, "lofi-mix");

      if (outputChoice === "wav") {
        setDownloadStage("Encoding Lossless WAV (16-bit PCM)...");
        setDownloadProgress(0.45);
        await nextFrame();
        blob = encodeAudioBufferToWav(targetBuffer);
        ext = "wav";
        setDownloadProgress(0.92);
      } else {
        const kbps = outputChoice === "mp3-320" ? 320 : outputChoice === "mp3-128" ? 128 : 192;
        blob = await encodeAudioBufferToMp3(targetBuffer, kbps, (p) => {
          setDownloadStage(`Encoding ${kbps} kbps Lofi MP3... ${Math.round(p * 100)}%`);
          setDownloadProgress(0.08 + p * 0.86);
        });
        ext = "mp3";
      }

      const fileName = `${base}-lofi-slow-reverb.${ext}`;
      setDownloadStage("Saving converted audio to your device...");
      setDownloadProgress(1);
      await nextFrame();
      downloadBlob(blob, fileName);
      setDownloadedFile({ name: fileName, size: blob.size });
    } catch (err) {
      setError(errorMessage(err, "Failed to encode and download Lofi audio."));
      setDownloadStage(null);
      setDownloadProgress(null);
    }
  };

  const slowedOutputDuration = masterBuffer ? masterBuffer.duration / Math.max(0.5, settings.speed) : 0;
  const activeStep = !masterBuffer ? 0 : downloadedFile ? 2 : 1;
  const isBusy =
    (prepProgress !== null && prepProgress < 1) ||
    (renderProgress !== null && renderProgress < 1) ||
    (downloadProgress !== null && downloadProgress < 1);

  const processPipeline: ProcessLogItem[] = [
    {
      id: "upload",
      label:
        tracks.length > 1
          ? `1. Auto-Merge ${tracks.length} Audio Files into 1 Track`
          : "1. Load Single Audio File",
      status: masterBuffer ? "done" : prepProgress !== null ? "active" : "pending",
    },
    {
      id: "lofi",
      label: `2. Slow (${settings.speed.toFixed(2)}x) + Lofi (${settings.lowpassHz} Hz) + Reverb (${Math.round(settings.reverbMix * 100)}%)`,
      status:
        renderedBuffer && !settingsDirty
          ? "done"
          : renderProgress !== null && renderProgress < 1
            ? "active"
            : "pending",
    },
    {
      id: "download",
      label: "3. Encode & Download Converted Audio",
      status: downloadedFile
        ? "done"
        : downloadProgress !== null && downloadProgress < 1
          ? "active"
          : "pending",
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Disc3}
        tone="audio"
        title="Lofi Mix"
        description="Upload 1 track or multiple audio files (auto-merged into one), sculpt Slowed + Lofi + Reverb effects with live audio visualization, and download."
      >
        <Steps steps={STEPS} current={activeStep} />
      </ToolHeader>

      {!masterBuffer ? (
        <Panel className="flex flex-col gap-4">
          <Dropzone
            accept={AUDIO_ACCEPT}
            multiple
            disabled={isBusy}
            icon={Music}
            buttonLabel="Choose 1 or multiple audio files"
            validate={(f) => (isAudioFile(f) ? null : "Please upload valid audio files (MP3, WAV, OGG, M4A, FLAC).")}
            onFiles={(files) => void handleUploadFiles(files, false)}
            title={prepStage ?? "Drop 1 audio file or multiple tracks for Lofi Mix"}
            hint="1 file goes straight to Lofi Mix · 2+ files automatically merge into one seamless track first."
          />

          {prepProgress !== null && (
            <ProgressBar
              label={prepStage ?? "Preparing audio..."}
              value={prepProgress}
              detail={`${Math.round(prepProgress * 100)}%`}
              tone="primary"
            />
          )}
        </Panel>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Process Pipeline Overview */}
          <Panel className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary" aria-hidden />
                <p className="text-sm font-semibold text-sidebar-fg-strong">
                  Lofi Mix Pipeline · {tracks.length === 1 ? "Single Track Mode" : `${tracks.length} Tracks Merged into 1`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Dropzone
                  accept={AUDIO_ACCEPT}
                  multiple
                  compact
                  disabled={isBusy}
                  icon={Plus}
                  buttonLabel="Add audio"
                  validate={(f) => (isAudioFile(f) ? null : "Invalid audio file")}
                  onFiles={(files) => void handleUploadFiles(files, true)}
                  title="Add audio"
                  hint="Merge extra track"
                />
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => {
                    stopPlayback(true);
                    setTracks([]);
                    setMasterBuffer(null);
                    setRenderedBuffer(null);
                    setPrepProgress(null);
                    setPrepStage(null);
                    setRenderProgress(null);
                    setRenderStage(null);
                    setDownloadProgress(null);
                    setDownloadStage(null);
                    setDownloadedFile(null);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Reset
                </Button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {processPipeline.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/55 px-3.5 py-2.5 text-xs"
                >
                  {step.status === "done" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
                  ) : step.status === "active" ? (
                    <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                  ) : (
                    <span className="size-3 shrink-0 rounded-full bg-sidebar-line" aria-hidden />
                  )}
                  <span
                    className={
                      step.status === "done" || step.status === "active"
                        ? "font-medium text-sidebar-fg-strong"
                        : "text-sidebar-fg"
                    }
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>

            {prepStage && prepProgress !== null && (
              <ProgressBar
                label={prepStage}
                value={prepProgress}
                detail={prepProgress >= 1 ? "Ready" : `${Math.round(prepProgress * 100)}%`}
                tone={prepProgress >= 1 ? "success" : "primary"}
              />
            )}
          </Panel>

          {/* Multi-file Track Order & Auto-Merge Settings */}
          {tracks.length > 1 && (
            <Panel className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-primary" aria-hidden />
                  <p className="text-sm font-semibold text-sidebar-fg-strong">
                    Merged Track Sequence ({tracks.length} files → {formatDuration(masterBuffer.duration)} combined)
                  </p>
                </div>
                <OptionGroup
                  label="Track join transition"
                  value={mergeStyle}
                  onChange={(v) => void handleMergeStyleChange(v)}
                  options={[
                    { value: "crossfade", label: "Smooth 0.8s Crossfade" },
                    { value: "seamless", label: "End-to-End Join" },
                  ]}
                />
              </div>

              <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/40">
                {tracks.map((track, idx) => (
                  <div key={track.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-sidebar-fg-strong">
                        {idx + 1}. {track.file.name}
                      </p>
                      <p className="text-sidebar-fg">
                        {formatDuration(track.buffer.duration)} · {formatBytes(track.file.size)} ·{" "}
                        {track.buffer.sampleRate} Hz
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Move up"
                        disabled={idx === 0 || isBusy}
                        onClick={() => void handleMoveTrack(idx, -1)}
                      >
                        <ArrowUp className="size-4" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Move down"
                        disabled={idx === tracks.length - 1 || isBusy}
                        onClick={() => void handleMoveTrack(idx, 1)}
                      >
                        <ArrowDown className="size-4" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Remove track"
                        disabled={isBusy}
                        onClick={() => void handleRemoveTrack(track.id)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* Live Lofi Visualization & Playback Studio */}
          <Panel className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Waves className="size-4 text-primary" aria-hidden />
                <p className="text-sm font-semibold text-sidebar-fg-strong">
                  Live Lofi Visualizer & Preview
                </p>
              </div>
              <p className="text-xs font-medium text-sidebar-fg">
                {formatDuration(playheadSec / Math.max(0.5, settings.speed))} /{" "}
                {formatDuration(slowedOutputDuration)} (slowed · {settings.speed.toFixed(2)}x)
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-sidebar-border shadow-inner">
              <canvas
                ref={canvasRef}
                width={960}
                height={180}
                onClick={(e) => void handleCanvasSeek(e)}
                title="Click anywhere on the visualizer to seek"
                className="block h-44 w-full cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="md" onClick={() => void handleTogglePlay()} disabled={isBusy}>
                  {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  {playing ? "Pause Live Mix" : "Play Live Mix"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    stopPlayback(true);
                  }}
                  disabled={isBusy}
                >
                  <RotateCcw className="size-4" aria-hidden />
                  Restart
                </Button>
              </div>
              <p className="text-xs text-sidebar-fg">
                Drag any slider below while playing to hear Slow, Lofi Tone & Reverb update live.
              </p>
            </div>
          </Panel>

          {/* Presets & Lofi / Slow + Reverb Controls */}
          <Panel className="flex flex-col gap-5">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">Lofi Mood Presets</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {LOFI_PRESETS.map((preset) => {
                  const active = presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={
                        active
                          ? "flex flex-col items-start rounded-2xl border-2 border-primary bg-primary-soft px-3.5 py-2.5 text-left transition-colors"
                          : "flex flex-col items-start rounded-2xl border border-sidebar-border bg-sidebar-accent/45 px-3.5 py-2.5 text-left transition-colors hover:border-primary/50"
                      }
                    >
                      <span className="text-xs font-semibold text-sidebar-fg-strong">{preset.label}</span>
                      <span className="mt-0.5 text-[11px] text-sidebar-fg">{preset.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Core Slowed + Lofi + Reverb Sliders */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                <span className="flex justify-between">
                  <span>Slowed Speed (Tempo & Pitch)</span>
                  <span className="text-primary">{settings.speed.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={1.1}
                  step={0.01}
                  value={settings.speed}
                  onChange={(e) => updateSetting("speed", Number(e.target.value))}
                  className="accent-primary"
                />
                <span className="flex justify-between text-[11px] font-normal text-sidebar-fg">
                  <span>Deep Slow (0.60x)</span>
                  <span>Normal (1.00x)</span>
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                <span className="flex justify-between">
                  <span>Lofi Tone Warmth (Low-Pass Cut)</span>
                  <span className="text-primary">{settings.lowpassHz} Hz</span>
                </span>
                <input
                  type="range"
                  min={900}
                  max={8000}
                  step={50}
                  value={settings.lowpassHz}
                  onChange={(e) => updateSetting("lowpassHz", Number(e.target.value))}
                  className="accent-primary"
                />
                <span className="flex justify-between text-[11px] font-normal text-sidebar-fg">
                  <span>Muffled Cozy (900 Hz)</span>
                  <span>Crisp (8000 Hz)</span>
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                <span className="flex justify-between">
                  <span>Reverb Mix (Wet Space)</span>
                  <span className="text-primary">{Math.round(settings.reverbMix * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.01}
                  value={settings.reverbMix}
                  onChange={(e) => updateSetting("reverbMix", Number(e.target.value))}
                  className="accent-primary"
                />
                <span className="flex justify-between text-[11px] font-normal text-sidebar-fg">
                  <span>Dry (0%)</span>
                  <span>Dreamy Hall (90%)</span>
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                <span className="flex justify-between">
                  <span>Reverb Decay / Room Size</span>
                  <span className="text-primary">{settings.reverbDecaySec.toFixed(1)}s</span>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={5}
                  step={0.1}
                  value={settings.reverbDecaySec}
                  onChange={(e) => updateSetting("reverbDecaySec", Number(e.target.value))}
                  className="accent-primary"
                />
                <span className="flex justify-between text-[11px] font-normal text-sidebar-fg">
                  <span>Tight Room (0.6s)</span>
                  <span>Cathedral (5.0s)</span>
                </span>
              </label>
            </div>

            {/* Advanced Lofi, Slow & Reverb Rack */}
            <div className="flex flex-col gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-sidebar-fg-strong">
                  <Sliders className="size-4 text-primary" aria-hidden />
                  Advanced Lofi, Tape & Mastering Tools
                </div>
                <Button variant="ghost" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
                  {showAdvanced ? "Hide" : "Show"}
                </Button>
              </div>

              {showAdvanced && (
                <div className="grid gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Bass Warmth (+dB)</span>
                      <span className="text-primary">+{settings.bassGainDb.toFixed(1)} dB</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={settings.bassGainDb}
                      onChange={(e) => updateSetting("bassGainDb", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Vinyl Crackle & Dust</span>
                      <span className="text-primary">{Math.round((settings.vinylLevel / 0.3) * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={0.3}
                      step={0.01}
                      value={settings.vinylLevel}
                      onChange={(e) => updateSetting("vinylLevel", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Tape Saturation</span>
                      <span className="text-primary">{Math.round(settings.tapeWarmth * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.tapeWarmth}
                      onChange={(e) => updateSetting("tapeWarmth", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Cassette Wobble (Wow/Flutter)</span>
                      <span className="text-primary">{Math.round(settings.wowFlutter * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.wowFlutter}
                      onChange={(e) => updateSetting("wowFlutter", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Smooth Fade In & Out</span>
                      <span className="text-primary">{settings.fadeSec.toFixed(1)}s</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.5}
                      value={settings.fadeSec}
                      onChange={(e) => updateSetting("fadeSec", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg-strong">
                    <span className="flex justify-between">
                      <span>Sub Clean (High-Pass)</span>
                      <span className="text-primary">{settings.highpassHz} Hz</span>
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={240}
                      step={5}
                      value={settings.highpassHz}
                      onChange={(e) => updateSetting("highpassHz", Number(e.target.value))}
                      className="accent-primary"
                    />
                  </label>

                  <div className="sm:col-span-2">
                    <OptionGroup
                      label="Lo-Fi Bit Depth Character"
                      value={settings.bitCrush}
                      onChange={(v: LofiBitCrush) => updateSetting("bitCrush", v)}
                      options={[
                        { value: "off", label: "Smooth Analog (Clean)" },
                        { value: "12bit", label: "Warm 12-Bit" },
                        { value: "10bit", label: "Dusty 10-Bit" },
                      ]}
                    />
                  </div>

                  <label className="flex items-center gap-2 self-end rounded-xl border border-sidebar-border bg-sidebar px-3 py-2 text-xs font-medium text-sidebar-fg-strong">
                    <input
                      type="checkbox"
                      checked={settings.normalize}
                      onChange={(e) => updateSetting("normalize", e.target.checked)}
                      className="accent-primary"
                    />
                    Auto-normalize master volume
                  </label>
                </div>
              )}
            </div>
          </Panel>

          {/* Render & Download Converted Audio Panel */}
          <Panel style={toneStyle("audio")} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">Make & Download Converted Lofi Audio</p>
                <p className="text-xs text-sidebar-fg">
                  Choose output quality, render your Lofi + Slowed + Reverb mix, and download to your device with live
                  progress.
                </p>
              </div>
              <OptionGroup
                label="Output quality"
                value={outputChoice}
                onChange={(v: OutputChoice) => {
                  setOutputChoice(v);
                  setDownloadedFile(null);
                  setDownloadProgress(null);
                  setDownloadStage(null);
                }}
                options={[
                  { value: "mp3-320", label: "MP3 320 kbps" },
                  { value: "mp3-192", label: "MP3 192 kbps" },
                  { value: "mp3-128", label: "MP3 128 kbps" },
                  { value: "wav", label: "Lossless WAV" },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="md"
                onClick={() => void handleGenerateLofiMix()}
                disabled={isBusy}
              >
                <Sparkles className="size-4" aria-hidden />
                {renderedBuffer && !settingsDirty ? "Re-render Lofi Mix" : "Make Lofi Mix"}
              </Button>

              <Button
                variant="primary"
                size="lg"
                onClick={() => void handleDownloadLofiMix()}
                disabled={isBusy}
              >
                <Download className="size-4" aria-hidden />
                Download Lofi Mix
              </Button>
            </div>

            {renderProgress !== null && renderStage && (
              <ProgressBar
                label={renderStage}
                value={renderProgress}
                detail={`${Math.round(renderProgress * 100)}%`}
                tone={renderProgress >= 1 ? "success" : "primary"}
              />
            )}

            {downloadProgress !== null && downloadStage && (
              <ProgressBar
                label={downloadStage}
                value={downloadProgress}
                detail={`${Math.round(downloadProgress * 100)}%`}
                tone={downloadProgress >= 1 ? "success" : "primary"}
              />
            )}

            {downloadedFile && (
              <Notice tone="success">
                Downloaded <strong>{downloadedFile.name}</strong> ({formatBytes(downloadedFile.size)}) to your device.
              </Notice>
            )}
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
