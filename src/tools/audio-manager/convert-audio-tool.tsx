"use client";

import { useState } from "react";
import { Link2, LoaderCircle, Music, RefreshCw, Trash2 } from "lucide-react";
import type { VideoSourceKind } from "@/lib/video-parsers";
import { toolInputClass } from "../shared/copy-button";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, Steps, ToolHeader } from "../shared/ui";
import { AudioQualityList } from "./audio-quality-list";
import { loadAudioBufferFromUrl } from "./audio-url";
import { decodeAudioFile, formatDuration, isMediaFile, MEDIA_ACCEPT } from "./audio-wav";

const STEPS = ["Input", "Convert", "Download"];

type InputMode = "file" | "url";

export function ConvertAudioTool() {
  const [inputMode, setInputMode] = useState<InputMode>("file");
  const [urlSource, setUrlSource] = useState<VideoSourceKind>("youtube");
  const [urlInput, setUrlInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [title, setTitle] = useState("audio");

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    setBusy(true);
    setStatusMsg("Decoding audio track...");
    try {
      const decoded = await decodeAudioFile(picked);
      setBuffer(decoded);
      setTitle(baseName(picked.name));
    } catch (err) {
      setError(errorMessage(err, "Could not decode this file's audio."));
    } finally {
      setBusy(false);
      setStatusMsg(null);
    }
  };

  const handleLoadUrl = async (targetUrl: string) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError("Paste a YouTube or Other video/audio URL first.");
      return;
    }
    setError(null);
    setBusy(true);
    setStatusMsg("Inspecting URL...");
    try {
      const loaded = await loadAudioBufferFromUrl(clean, urlSource, setStatusMsg);
      setBuffer(loaded.buffer);
      setTitle(loaded.title);
    } catch (err) {
      setError(errorMessage(err, "Failed to load audio from URL."));
    } finally {
      setBusy(false);
      setStatusMsg(null);
    }
  };

  const step = !buffer ? 0 : 2;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={RefreshCw}
        tone="audio"
        title="Convert Audio"
        description="Convert custom video/audio files or YouTube & other URLs into 320, 256, 192, 144, 128 kbps MP3 or lossless WAV."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!buffer ? (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-4">
            <OptionGroup<InputMode>
              label="Input source"
              value={inputMode}
              disabled={busy}
              onChange={(m) => {
                setInputMode(m);
                setError(null);
              }}
              options={[
                { value: "file", label: "Custom Video / Audio Upload" },
                { value: "url", label: "YouTube / Other URL" },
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
                  Video / Audio URL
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
                        : "Paste video or audio link (https://...)"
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
              accept={MEDIA_ACCEPT}
              multiple={false}
              disabled={busy}
              icon={Music}
              buttonLabel="Choose video or audio"
              validate={(f) => (isMediaFile(f) ? null : "Please select a video or audio file.")}
              onFiles={(f) => void handleFile(f)}
              title={busy ? statusMsg || "Decoding..." : "Drop a custom video or audio file here"}
              hint="Supports MP3, WAV, M4A, OGG, MP4, WebM, MOV — converted locally."
            />
          ) : busy ? (
            <Panel className="flex items-center justify-center gap-3 py-12 text-sm text-sidebar-fg">
              <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
              {statusMsg || "Loading audio..."}
            </Panel>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-sidebar-fg-strong">{title}</p>
              <p className="text-xs text-sidebar-fg">
                Duration: {formatDuration(buffer.duration)} · {buffer.sampleRate} Hz
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setBuffer(null);
                setError(null);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Change input
            </Button>
          </Panel>

          <AudioQualityList buffer={buffer} title={title} />
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
