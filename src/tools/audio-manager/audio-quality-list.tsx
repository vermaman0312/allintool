"use client";

import { useState } from "react";
import { Check, Download, Music } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { formatBytes, safeFileName } from "../shared/files";
import { Button, Notice, Panel, ProgressBar } from "../shared/ui";
import { AUDIO_QUALITY_PRESETS, encodeAudioPreset, type AudioQualityPreset } from "./audio-wav";

type RowStatus = {
  state: "encoding" | "done" | "error";
  progress: number;
  sizeBytes?: number;
  error?: string;
};

/**
 * Shared quality list + per-row encoding/downloading progress bars reused by
 * both Convert Audio and Video to Audio tools.
 */
export function AudioQualityList({
  buffer,
  title,
}: {
  buffer: AudioBuffer;
  title: string;
}) {
  const [rows, setRows] = useState<Record<string, RowStatus>>({});

  const convertAndDownload = async (preset: AudioQualityPreset) => {
    if (rows[preset.id]?.state === "encoding") return;
    setRows((prev) => ({
      ...prev,
      [preset.id]: { state: "encoding", progress: 0 },
    }));

    try {
      const blob = await encodeAudioPreset(buffer, preset, (p) => {
        setRows((prev) => ({
          ...prev,
          [preset.id]: { state: "encoding", progress: p },
        }));
      });
      const ext = preset.format === "wav" ? "wav" : "mp3";
      const suffix = preset.kbps ? `${preset.kbps}kbps` : "lossless";
      downloadBlob(blob, `${safeFileName(title, "audio")}-${suffix}.${ext}`);
      setRows((prev) => ({
        ...prev,
        [preset.id]: { state: "done", progress: 1, sizeBytes: blob.size },
      }));
    } catch (err) {
      setRows((prev) => ({
        ...prev,
        [preset.id]: {
          state: "error",
          progress: 0,
          error: err instanceof Error ? err.message : "Conversion failed.",
        },
      }));
    }
  };

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-sidebar-fg-strong">Available Audio Qualities</h3>
        <span className="text-xs text-sidebar-fg">
          {buffer.sampleRate} Hz · {buffer.numberOfChannels === 1 ? "Mono" : "Stereo"}
        </span>
      </div>

      <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/40">
        {AUDIO_QUALITY_PRESETS.map((preset) => {
          const st = rows[preset.id];
          const isEncoding = st?.state === "encoding";
          const isDone = st?.state === "done";
          const estBytes =
            preset.format === "wav"
              ? Math.round(buffer.length * Math.min(2, buffer.numberOfChannels) * 2)
              : Math.round((buffer.duration * (preset.kbps ?? 192) * 1000) / 8);

          return (
            <div key={preset.id} className="flex flex-col gap-3 px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-fg-strong ring-1 ring-sidebar-border">
                    <Music className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-sidebar-fg-strong">{preset.label}</span>
                      <span className="rounded-full bg-sidebar px-2 py-0.5 text-[11px] font-semibold uppercase text-sidebar-fg ring-1 ring-sidebar-border">
                        {preset.format}
                      </span>
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                        {preset.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-sidebar-fg">
                      {preset.detail} · ~{formatBytes(st?.sizeBytes ?? estBytes)}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant={isDone ? "soft" : "primary"}
                  loading={isEncoding}
                  onClick={() => void convertAndDownload(preset)}
                >
                  {!isEncoding &&
                    (isDone ? <Check className="size-3.5" aria-hidden /> : <Download className="size-3.5" aria-hidden />)}
                  {isEncoding ? "Converting..." : isDone ? "Download again" : "Download"}
                </Button>
              </div>

              {isEncoding && (
                <ProgressBar
                  value={st.progress}
                  label={`Encoding ${preset.label} (${preset.format.toUpperCase()})`}
                />
              )}
              {isDone && (
                <Notice tone="success">
                  Saved {preset.label} {preset.format.toUpperCase()} ({formatBytes(st.sizeBytes ?? estBytes)}).
                </Notice>
              )}
              {st?.state === "error" && (
                <Notice tone="danger">{st.error || "Failed to encode audio."}</Notice>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
