"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, Layers, Music, Play, Plus, Square, Trash2 } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { errorMessage, formatBytes, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, Steps, ToolHeader } from "../shared/ui";
import {
  AUDIO_ACCEPT,
  decodeAudioFile,
  encodeAudioBufferToWav,
  formatDuration,
  isAudioFile,
  mergeAudioBuffers,
} from "./audio-wav";

type AudioClip = {
  id: string;
  file: File;
  buffer: AudioBuffer;
};

const STEPS = ["Upload", "Arrange", "Download"];

export function MergeAudioTool() {
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [gapSeconds, setGapSeconds] = useState("0");
  const [busy, setBusy] = useState(false);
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
  };

  const remove = (id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id));
    setDownloaded(false);
  };

  const gapNumeric = Number(gapSeconds);
  const totalDuration =
    clips.reduce((sum, c) => sum + c.buffer.duration, 0) + Math.max(0, clips.length - 1) * gapNumeric;

  const togglePreview = async () => {
    if (playing) {
      stopPlayback();
      return;
    }
    if (!clips.length) return;
    setBusy(true);
    setError(null);
    try {
      const merged = await mergeAudioBuffers(
        clips.map((c) => c.buffer),
        gapNumeric,
      );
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
    try {
      const merged = await mergeAudioBuffers(
        clips.map((c) => c.buffer),
        gapNumeric,
      );
      const wav = encodeAudioBufferToWav(merged);
      downloadBlob(wav, "merged-audio.wav");
      setDownloaded(true);
    } catch (err) {
      setError(errorMessage(err, "Failed to merge audio tracks."));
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
        description="Join multiple audio tracks in any order with optional silence gaps and download a single WAV file."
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
          title={busy ? "Decoding audio tracks..." : "Drop audio files here to merge"}
          hint="Supports MP3, WAV, OGG, M4A, and FLAC — processed locally on your device."
        />
      ) : (
        <Panel className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-sidebar-fg-strong">
                {clips.length} {clips.length === 1 ? "track" : "tracks"} · Total {formatDuration(totalDuration)}
              </p>
              <p className="text-xs text-sidebar-fg">Reorder tracks using the arrows below.</p>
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
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                Clear
              </Button>
            </div>
          </div>

          <OptionGroup
            label="Silence gap between tracks"
            value={gapSeconds}
            onChange={setGapSeconds}
            options={[
              { value: "0", label: "No gap" },
              { value: "0.5", label: "0.5s" },
              { value: "1", label: "1s" },
              { value: "2", label: "2s" },
            ]}
          />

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

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="md" onClick={togglePreview} disabled={busy}>
              {playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {playing ? "Stop preview" : "Preview merged"}
            </Button>
            <Button variant="primary" size="lg" loading={busy} onClick={handleMergeDownload}>
              <Download className="size-4" aria-hidden />
              {busy ? "Merging..." : "Merge & Download WAV"}
            </Button>
          </div>
        </Panel>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
