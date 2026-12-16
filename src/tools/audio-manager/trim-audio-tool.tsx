"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Music, Play, Scissors, Square, Trash2 } from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes } from "../shared/files";
import { Button, Notice, Panel, Steps, ToolHeader } from "../shared/ui";
import {
  AUDIO_ACCEPT,
  decodeAudioFile,
  encodeAudioBufferToWav,
  formatDuration,
  isAudioFile,
} from "./audio-wav";

const STEPS = ["Upload", "Edit", "Download"];

export function TrimAudioTool() {
  const [file, setFile] = useState<File | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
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

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    stopPlayback();
    setError(null);
    setBusy(true);
    try {
      const decoded = await decodeAudioFile(picked);
      setFile(picked);
      setBuffer(decoded);
      setStartSec(0);
      setEndSec(Number(decoded.duration.toFixed(1)));
      setDownloaded(false);
    } catch (err) {
      setError(errorMessage(err, "Could not decode this audio file."));
    } finally {
      setBusy(false);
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

    // Highlight selected clip region
    ctx.fillStyle = "rgba(139, 92, 246, 0.14)";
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
      const inRange = x >= startPx && x <= endPx;
      ctx.fillStyle = inRange ? "#7c3aed" : "rgba(100, 116, 139, 0.35)";
      const top = mid + min * (mid - 8);
      const barH = Math.max(2, (max - min) * (mid - 8));
      ctx.fillRect(x, top, 1, barH);
    }
  }, [buffer, startSec, endSec]);

  const togglePreview = () => {
    if (!buffer) return;
    if (playing) {
      stopPlayback();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const clipLen = Math.max(0.05, endSec - startSec);
    source.onended = () => {
      if (playbackRef.current?.source === source) {
        void ctx.close().catch(() => {});
        playbackRef.current = null;
        setPlaying(false);
      }
    };
    playbackRef.current = { ctx, source };
    setPlaying(true);
    source.start(0, startSec, clipLen);
  };

  const handleDownload = () => {
    if (!buffer || !file) return;
    const wav = encodeAudioBufferToWav(buffer, startSec, endSec);
    downloadBlob(wav, `${baseName(file.name)}-trimmed.wav`);
    setDownloaded(true);
  };

  const step = !file || !buffer ? 0 : downloaded ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Scissors}
        tone="audio"
        title="Trim Audio"
        description="Cut MP3, WAV, OGG, or M4A clips to exact start and end timestamps and export lossless WAV."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file || !buffer ? (
        <Dropzone
          accept={AUDIO_ACCEPT}
          multiple={false}
          disabled={busy}
          icon={Music}
          buttonLabel="Choose audio"
          validate={(f) => (isAudioFile(f) ? null : "Please select an audio file (MP3, WAV, OGG, M4A, FLAC).")}
          onFiles={handleFile}
          title={busy ? "Decoding audio..." : "Drop an audio file here to trim"}
          hint="Preview the waveform and export the exact clip locally."
        />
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
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)} · Total length {formatDuration(buffer.duration)} · {buffer.sampleRate} Hz
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                stopPlayback();
                setFile(null);
                setBuffer(null);
                setDownloaded(false);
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

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Start time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{formatDuration(startSec)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, endSec - 0.1)}
                  step={0.1}
                  value={startSec}
                  onChange={(e) => setStartSec(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>End time</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{formatDuration(endSec)}</span>
                </div>
                <input
                  type="range"
                  min={Math.min(buffer.duration, startSec + 0.1)}
                  max={Number(buffer.duration.toFixed(1))}
                  step={0.1}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-sidebar-fg">
                Selected clip:{" "}
                <strong className="text-sidebar-fg-strong">{formatDuration(Math.max(0, endSec - startSec))}</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="md" onClick={togglePreview}>
                  {playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  {playing ? "Stop preview" : "Play selection"}
                </Button>
                <Button variant="primary" size="lg" onClick={handleDownload}>
                  <Download className="size-4" aria-hidden />
                  Download Trimmed WAV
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
