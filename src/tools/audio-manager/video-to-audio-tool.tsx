"use client";

import { useEffect, useState } from "react";
import { FileAudio, FileVideo, Trash2 } from "lucide-react";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes } from "../shared/files";
import { Button, Notice, Panel, Steps, ToolHeader } from "../shared/ui";
import { AudioQualityList } from "./audio-quality-list";
import { decodeAudioFile, formatDuration, isVideoFile, VIDEO_ACCEPT } from "./audio-wav";

const STEPS = ["Upload", "Extract", "Download"];

export function VideoToAudioTool() {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    setBusy(true);
    if (videoUrl) URL.revokeObjectURL(videoUrl);

    try {
      const decoded = await decodeAudioFile(picked);
      setFile(picked);
      setVideoUrl(URL.createObjectURL(picked));
      setBuffer(decoded);
    } catch (err) {
      setError(
        errorMessage(
          err,
          "Could not decode audio from this video. Make sure the video contains an audio track and uses a browser-supported codec (MP4/WebM).",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const step = !file || !buffer ? 0 : 2;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FileAudio}
        tone="audio"
        title="Video to Audio"
        description="Upload any video and extract its audio into 320, 256, 192, 144, 128 kbps MP3 or lossless WAV."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file || !buffer ? (
        <Dropzone
          accept={VIDEO_ACCEPT}
          multiple={false}
          disabled={busy}
          icon={FileVideo}
          buttonLabel="Choose video"
          validate={(f) => (isVideoFile(f) ? null : "Please select a video file (MP4, WebM, MOV, MKV).")}
          onFiles={(f) => void handleFile(f)}
          title={busy ? "Extracting audio track from video..." : "Drop a video file here"}
          hint="Extracts audio directly in your browser — select any MP3 bitrate or WAV quality."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {videoUrl && (
                <video
                  src={videoUrl}
                  controls
                  muted
                  playsInline
                  className="h-20 w-36 shrink-0 rounded-xl border border-sidebar-border bg-black object-contain"
                />
              )}
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)} · Audio length {formatDuration(buffer.duration)} · {buffer.sampleRate} Hz
                </p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (videoUrl) URL.revokeObjectURL(videoUrl);
                setVideoUrl(null);
                setFile(null);
                setBuffer(null);
                setError(null);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Change video
            </Button>
          </Panel>

          <AudioQualityList buffer={buffer} title={baseName(file.name)} />
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
