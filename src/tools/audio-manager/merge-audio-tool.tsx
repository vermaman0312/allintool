"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, Layers, Music, Play, Plus, Sliders, Square, Trash2 } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { errorMessage, formatBytes, uid } from "../shared/files";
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

type AudioClip = {
  id: string;
  file: File;
  buffer: AudioBuffer;
};

type TransitionMode = "gap" | "crossfade";
type OutputChoice = "wav" | "mp3-320" | "mp3-192" | "mp3-128";

const STEPS = ["Upload", "Arrange", "Download"];

export function MergeAudioTool() {
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [transitionMode, setTransitionMode] = useState<TransitionMode>("gap");
  const [gapSeconds, setGapSeconds] = useState("0");
  const [crossfadeSec, setCrossfadeSec] = useState("1");
  const [normalizeTracks, setNormalizeTracks] = useState(true);
  const [masterFade, setMasterFade] = useState(false);
  const [outputChoice, setOutputChoice] = useState<OutputChoice>("mp3-192");

  const [busy, setBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playbackRef = useRef<{ ctx: AudioContext; source: AudioBufferSourceNode } | null>(null);

  const stopPlayback = () => {
    const active = playbackRef.current;
    if (active) {
      try {
        active.source.stop();
      } catch {
        // ended
      }
      void active.ctx.close().catch(() => {});
      playbackRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => () => stopPlayback(), []);

  const addFiles = async (incoming: File[]) => {
    setError(null);
    setBusy(true);
    try {
      const decoded: AudioClip[] = [];
      for (const file of incoming) {
        const buffer = await decodeAudioFile(file);
        decoded.push({ id: uid("aud"), file, buffer });
      }
      setClips((prev) => [...prev, ...decoded]);
      setDownloaded(false);
      setExportProgress(null);
    } catch (err) {
      setError(errorMessage(err, "Could not decode one of the audio files."));
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= clips.length) return;
    setClips((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setDownloaded(false);
  };

  const remove = (id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id));
    setDownloaded(false);
  };

  const gapNumeric = transitionMode === "gap" ? Number(gapSeconds) : 0;
  const crossfadeNumeric = transitionMode === "crossfade" ? Number(crossfadeSec) : 0;
  const rawDuration = clips.reduce((sum, c) => sum + c.buffer.duration, 0);
  const totalDuration = Math.max(
    0,
    rawDuration +
      Math.max(0, clips.length - 1) * gapNumeric -
      Math.max(0, clips.length - 1) * crossfadeNumeric,
  );

  const buildMerged = () =>
    mergeAudioBuffersAdvanced(
      clips.map((c) => c.buffer),
      {
        gapSeconds: gapNumeric,
        crossfadeSeconds: crossfadeNumeric,
        normalizeTracks,
        masterFadeSec: masterFade ? 1 : 0,
      },
    );

  const togglePreview = async () => {
    if (playing) {
      stopPlayback();
      return;
    }
    if (!clips.length) return;
    setBusy(true);
    setError(null);
    try {
      const merged = await buildMerged();
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createBufferSource();
      source.buffer = merged;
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
      setError(errorMessage(err, "Failed to preview merged audio."));
    } finally {
      setBusy(false);
    }
  };

  const handleMergeDownload = async () => {
    if (!clips.length) return;
    setBusy(true);
    setError(null);
    setExportProgress(0.05);
    try {
      const merged = await buildMerged();
      if (outputChoice === "wav") {
        setExportProgress(0.6);
        const wav = encodeAudioBufferToWav(merged);
        setExportProgress(1);
        downloadBlob(wav, "merged-audio.wav");
      } else {
        const kbps = outputChoice === "mp3-320" ? 320 : outputChoice === "mp3-128" ? 128 : 192;
        const mp3 = await encodeAudioBufferToMp3(merged, kbps, (p) =>
          setExportProgress(0.1 + p * 0.9),
        );
        downloadBlob(mp3, `merged-audio-${kbps}kbps.mp3`);
      }
      setDownloaded(true);
    } catch (err) {
      setError(errorMessage(err, "Failed to merge audio tracks."));
      setExportProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const step = !clips.length ? 0 : downloaded ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Layers}
        tone="audio"
        title="Merge Audio"
        description="Upload multiple audio tracks, reorder them, apply crossfades or loudness matching, and download WAV or MP3."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!clips.length ? (
        <Dropzone
          accept={AUDIO_ACCEPT}
          multiple
          disabled={busy}
          icon={Music}
          buttonLabel="Choose audio tracks"
          validate={(f) => (isAudioFile(f) ? null : "Please select audio files (MP3, WAV, OGG, M4A, FLAC).")}
          onFiles={addFiles}
          title={busy ? "Decoding audio tracks..." : "Drop multiple audio files here to merge"}
          hint="Reorder tracks, add smooth crossfades or silence gaps, normalize loudness, and export."
        />
      ) : (
        <Panel className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-sidebar-fg-strong">
                {clips.length} {clips.length === 1 ? "track" : "tracks"} · Estimated total {formatDuration(totalDuration)}
              </p>
              <p className="text-xs text-sidebar-fg">Use the arrows to reorder track playback positions.</p>
            </div>
            <div className="flex items-center gap-2">
              <Dropzone
                accept={AUDIO_ACCEPT}
                multiple
                compact
                disabled={busy}
                icon={Plus}
                buttonLabel="Add tracks"
                validate={(f) => (isAudioFile(f) ? null : "Invalid audio file")}
                onFiles={addFiles}
                title="Add tracks"
                hint="Click or drop audio"
              />
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  stopPlayback();
                  setClips([]);
                  setDownloaded(false);
                  setExportProgress(null);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                Clear
              </Button>
            </div>
          </div>

          <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/50">
            {clips.map((clip, idx) => (
              <div key={clip.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-sidebar-fg-strong">
                    {idx + 1}. {clip.file.name}
                  </p>
                  <p className="text-sidebar-fg">
                    {formatDuration(clip.buffer.duration)} · {formatBytes(clip.file.size)} · {clip.buffer.sampleRate} Hz
                  </p>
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
                    disabled={idx === clips.length - 1}
                    onClick={() => move(idx, 1)}
                  >
                    <ArrowDown className="size-3.5" aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Remove track" onClick={() => remove(clip.id)}>
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Advanced Merging Options */}
          <fieldset className="rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-4">
            <legend className="px-1 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
              <span className="inline-flex items-center gap-1">
                <Sliders className="size-3.5" aria-hidden />
                Advanced Merging Tools
              </span>
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <OptionGroup<TransitionMode>
                label="Track transition"
                value={transitionMode}
                onChange={setTransitionMode}
                options={[
                  { value: "gap", label: "Silence Gap" },
                  { value: "crossfade", label: "Crossfade Blend" },
                ]}
              />

              {transitionMode === "gap" ? (
                <OptionGroup
                  label="Gap duration"
                  value={gapSeconds}
                  onChange={setGapSeconds}
                  options={[
                    { value: "0", label: "0s (Gapless)" },
                    { value: "0.5", label: "0.5s" },
                    { value: "1", label: "1s" },
                    { value: "2", label: "2s" },
                  ]}
                />
              ) : (
                <OptionGroup
                  label="Crossfade overlap"
                  value={crossfadeSec}
                  onChange={setCrossfadeSec}
                  options={[
                    { value: "0.5", label: "0.5s" },
                    { value: "1", label: "1s" },
                    { value: "2", label: "2s" },
                    { value: "3", label: "3s" },
                  ]}
                />
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
                <input
                  type="checkbox"
                  checked={normalizeTracks}
                  onChange={(e) => setNormalizeTracks(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Match / normalize loudness across all tracks
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
                <input
                  type="checkbox"
                  checked={masterFade}
                  onChange={(e) => setMasterFade(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Apply smooth 1s fade-in &amp; fade-out on merged track
              </label>
            </div>
          </fieldset>

          <OptionGroup<OutputChoice>
            label="Output format"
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
            <ProgressBar value={exportProgress} label="Merging & encoding audio..." />
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => void togglePreview()} disabled={busy}>
              {playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {playing ? "Stop preview" : "Preview merged"}
            </Button>
            <Button variant="primary" size="lg" loading={busy} onClick={() => void handleMergeDownload()}>
              <Download className="size-4" aria-hidden />
              {busy ? "Merging..." : "Merge & Download"}
            </Button>
          </div>
        </Panel>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
