"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Film, Square, Trash2, Upload, Video } from "lucide-react";
import { getActiveApiKey, useAiConfig } from "@/lib/ai-keys";
import { downloadBlob } from "../shared/download";
import { errorMessage, safeFileName } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, ToolHeader } from "../shared/ui";
import { AiProviderBanner, fileToBase64 } from "./ai-provider-banner";

type VideoAspect = "16:9" | "9:16" | "1:1";
type VideoStyle = "none" | "cinematic" | "drone" | "slowmo" | "3d" | "anime";

const VIDEO_STYLES: Record<VideoStyle, { label: string; suffix: string }> = {
  none: { label: "Natural Motion", suffix: "" },
  cinematic: { label: "Cinematic 35mm", suffix: "cinematic 35mm film motion, natural lighting, smooth camera push" },
  drone: { label: "Drone Aerial", suffix: "smooth sweeping aerial drone shot, wide vista, golden hour" },
  slowmo: { label: "Slow Motion", suffix: "high frame rate smooth slow motion cinematography" },
  "3d": { label: "3D Animation", suffix: "stylized 3D animated film scene, soft studio lighting" },
  anime: { label: "Anime Sequence", suffix: "fluid anime scene animation, atmospheric lighting" },
};

const SAMPLE_VIDEOS = [
  "A glowing lantern drifting slowly down a misty mountain river at twilight",
  "Drone shot gliding over golden ocean waves crashing gently onto a quiet beach",
  "Steam rising from a ceramic coffee cup beside a rain-streaked cozy window",
];

export function VideoGeneratorTool() {
  const config = useAiConfig();
  const activeKey = getActiveApiKey(config);

  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<VideoStyle>("cinematic");
  const [aspectRatio, setAspectRatio] = useState<VideoAspect>("16:9");
  const [durationSec, setDurationSec] = useState<number>(5);
  const [modelChoice, setModelChoice] = useState<"primary" | "alt">("primary");
  const [refFile, setRefFile] = useState<{ name: string; preview: string; base64: string; mime: string } | null>(
    null,
  );

  const [busy, setBusy] = useState(false);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [videoResult, setVideoResult] = useState<{
    objectUrl: string;
    blob: Blob;
    provider: string;
    modelUsed: string;
    prompt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const urlToRevokeRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (urlToRevokeRef.current) URL.revokeObjectURL(urlToRevokeRef.current);
    };
  }, []);

  const selectedModel =
    config.provider === "gemini"
      ? modelChoice === "primary"
        ? "veo-3.1-generate-preview"
        : "veo-2.0-generate-001"
      : modelChoice === "primary"
        ? "sora-2"
        : "sora-2-pro";

  const handleRefUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { base64, mime } = await fileToBase64(file);
      setRefFile({
        name: file.name,
        preview: `data:${mime};base64,${base64}`,
        base64,
        mime,
      });
    } catch (err) {
      setError(errorMessage(err, "Could not load starting image."));
    }
  };

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError("Describe the video scene you want to generate.");
      return;
    }
    if (!activeKey) {
      setError(
        `Please add your ${config.provider === "gemini" ? "Google Gemini" : "OpenAI"} API key above or in Application Settings.`,
      );
      return;
    }

    cancelledRef.current = false;
    setBusy(true);
    setError(null);
    setStageLabel(
      `Submitting scene to ${config.provider === "gemini" ? "Google Veo (Gemini)" : "OpenAI Sora"}…`,
    );
    setProgress(0.08);

    const styleSuffix = VIDEO_STYLES[style].suffix;
    const fullPrompt = [clean, styleSuffix].filter(Boolean).join(", ");
    const usedProvider = config.provider;

    try {
      const startRes = await fetch("/api/ai/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          provider: usedProvider,
          apiKey: activeKey,
          model: selectedModel,
          prompt: fullPrompt,
          aspectRatio,
          durationSec,
          referenceImageBase64: refFile?.base64,
          referenceImageMime: refFile?.mime,
        }),
      });
      const startData = (await startRes.json().catch(() => null)) as {
        ok?: boolean;
        jobId?: string;
        modelUsed?: string;
        error?: string;
      } | null;

      if (!startRes.ok || !startData?.ok || !startData.jobId) {
        throw new Error(startData?.error || `Failed to start video generation (HTTP ${startRes.status}).`);
      }

      const jobId = startData.jobId;
      const modelUsed = startData.modelUsed ?? selectedModel;

      let videoUri: string | null = null;
      let attempts = 0;
      const maxAttempts = 90; // up to ~6 minutes

      while (!cancelledRef.current && attempts < maxAttempts) {
        attempts++;
        await new Promise((r) => setTimeout(r, 4000));
        if (cancelledRef.current) return;

        const pollRes = await fetch("/api/ai/video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "status",
            provider: usedProvider,
            apiKey: activeKey,
            jobId,
          }),
        });
        const pollData = (await pollRes.json().catch(() => null)) as {
          ok?: boolean;
          done?: boolean;
          failed?: boolean;
          progress?: number;
          videoUri?: string | null;
          error?: string | null;
        } | null;

        if (!pollRes.ok || !pollData?.ok) {
          throw new Error(pollData?.error || `Polling failed (HTTP ${pollRes.status}).`);
        }
        if (pollData.failed) {
          throw new Error(pollData.error || "Video rendering failed on provider.");
        }

        const p = Math.max(0.15, Math.min(0.88, pollData.progress ?? 0.15 + attempts * 0.02));
        setProgress(p);
        setStageLabel(`Rendering video with ${modelUsed}… (${attempts * 4}s elapsed)`);

        if (pollData.done && pollData.videoUri) {
          videoUri = pollData.videoUri;
          break;
        }
      }

      if (cancelledRef.current) return;
      if (!videoUri) {
        throw new Error("Video generation timed out. Check your provider dashboard or try a shorter duration.");
      }

      setProgress(0.92);
      setStageLabel("Downloading rendered MP4 video…");

      const dlRes = await fetch("/api/ai/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "download",
          provider: usedProvider,
          apiKey: activeKey,
          videoUri,
        }),
      });
      if (!dlRes.ok) {
        const errJson = (await dlRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errJson?.error || `Could not download rendered MP4 (${dlRes.status}).`);
      }

      const blob = await dlRes.blob();
      const objectUrl = URL.createObjectURL(blob);
      if (urlToRevokeRef.current) URL.revokeObjectURL(urlToRevokeRef.current);
      urlToRevokeRef.current = objectUrl;

      setVideoResult({
        objectUrl,
        blob,
        provider: usedProvider === "openai" ? "OpenAI Sora" : "Google Gemini Veo",
        modelUsed,
        prompt: clean,
      });
      setProgress(1);
      setStageLabel("Video ready!");
    } catch (err) {
      if (!cancelledRef.current) {
        setError(errorMessage(err, "Video generation failed."));
        setProgress(null);
        setStageLabel(null);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 pb-8">
      <ToolHeader
        icon={Video}
        tone="ai"
        title="AI Video Generator"
        description="Turn a text prompt or starting image into an MP4 video clip using Google Gemini Veo or OpenAI Sora."
      />

      <AiProviderBanner />

      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2 lg:gap-6">
        {/* Left: Scene Prompt & Options */}
        <Panel className="flex min-w-0 flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>Video Scene Prompt</span>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the motion, camera movement, lighting, and atmosphere..."
              className="w-full rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
            />
          </label>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
              Sample Video Prompts
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_VIDEOS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPrompt(s)}
                  className="max-w-full truncate rounded-full border border-sidebar-border bg-sidebar-accent/45 px-3 py-1 text-left text-[11px] text-sidebar-fg transition-colors hover:border-primary hover:text-primary"
                >
                  {s.slice(0, 42)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <OptionGroup
              label="Aspect Ratio"
              value={aspectRatio}
              onChange={(v: VideoAspect) => setAspectRatio(v)}
              options={[
                { value: "16:9", label: "16:9" },
                { value: "9:16", label: "9:16" },
                { value: "1:1", label: "1:1" },
              ]}
            />
            <OptionGroup
              label="Duration"
              value={String(durationSec)}
              onChange={(v) => setDurationSec(Number(v))}
              options={[
                { value: "4", label: "4s" },
                { value: "5", label: "5s" },
                { value: "8", label: "8s" },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
              <span>Camera Style</span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as VideoStyle)}
                className="h-10 w-full rounded-xl border border-sidebar-border bg-sidebar-accent/55 px-3 text-sm font-normal text-sidebar-fg-strong outline-none focus:border-primary"
              >
                {(Object.keys(VIDEO_STYLES) as VideoStyle[]).map((k) => (
                  <option key={k} value={k}>
                    {VIDEO_STYLES[k].label}
                  </option>
                ))}
              </select>
            </label>

            <OptionGroup
              label={`Model (${config.provider === "gemini" ? "Veo" : "Sora"})`}
              value={modelChoice}
              onChange={(v: "primary" | "alt") => setModelChoice(v)}
              options={
                config.provider === "gemini"
                  ? [
                      { value: "primary", label: "Veo 3.1" },
                      { value: "alt", label: "Veo 2.0" },
                    ]
                  : [
                      { value: "primary", label: "Sora 2" },
                      { value: "alt", label: "Sora 2 Pro" },
                    ]
              }
            />
          </div>

          {/* Optional Starting Image */}
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-sidebar-fg-strong">Starting Frame (Optional)</p>
                <p className="text-[11px] text-sidebar-fg">Animate an uploaded image with image-to-video.</p>
              </div>
              {refFile ? (
                <Button variant="ghost" size="sm" onClick={() => setRefFile(null)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  Remove
                </Button>
              ) : (
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar px-3 text-xs font-semibold text-sidebar-fg-strong hover:border-primary hover:text-primary">
                  <Upload className="size-3.5" aria-hidden />
                  <span>Upload Image</span>
                  <input type="file" accept="image/*" onChange={handleRefUpload} className="sr-only" />
                </label>
              )}
            </div>
            {refFile && (
              <div className="mt-3 flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- local starting frame preview */}
                <img
                  src={refFile.preview}
                  alt="Starting frame"
                  className="size-14 shrink-0 rounded-xl border border-sidebar-border object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-fg">{refFile.name}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="lg"
              loading={busy}
              disabled={!activeKey || !prompt.trim()}
              onClick={() => void handleGenerate()}
              className="h-auto min-h-12 w-full min-w-0 flex-1 px-5 py-2.5 text-center leading-tight whitespace-normal"
            >
              {!busy && <Clapperboard className="size-4" aria-hidden />}
              {busy
                ? `Generating with ${config.provider === "gemini" ? "Gemini Veo" : "OpenAI Sora"}…`
                : `Generate Video (${config.provider === "gemini" ? "Gemini Veo" : "OpenAI Sora"})`}
            </Button>

            {busy && (
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  cancelledRef.current = true;
                  setBusy(false);
                  setProgress(null);
                  setStageLabel("Cancelled polling locally.");
                }}
              >
                <Square className="size-3.5" aria-hidden />
                Stop
              </Button>
            )}
          </div>

          {progress !== null && stageLabel && (
            <ProgressBar
              label={stageLabel}
              value={progress}
              detail={`${Math.round(progress * 100)}%`}
              tone={progress >= 1 ? "success" : "primary"}
            />
          )}

          {error && <Notice tone="danger">{error}</Notice>}
        </Panel>

        {/* Right: Video Preview & MP4 Download */}
        <Panel className="flex min-h-[380px] min-w-0 flex-col gap-4 overflow-hidden md:min-h-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border pb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Film className="size-4 text-primary" aria-hidden />
              <span className="text-sm font-semibold text-sidebar-fg-strong">Video Preview</span>
              {videoResult && (
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {videoResult.provider} · {videoResult.modelUsed}
                </span>
              )}
            </div>

            {videoResult && (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  downloadBlob(
                    videoResult.blob,
                    `${safeFileName(videoResult.prompt.slice(0, 32), "ai-video")}.mp4`,
                  )
                }
              >
                <Download className="size-3.5" aria-hidden />
                Download MP4
              </Button>
            )}
          </div>

          {!videoResult ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-sidebar-border bg-sidebar-accent/25 py-16 text-center text-sm text-sidebar-fg">
              <Video className="size-9 text-sidebar-label" aria-hidden />
              <p className="font-medium text-sidebar-fg-strong">Your generated video will play here</p>
              <p className="max-w-xs text-xs">
                Video generation typically takes 20–90 seconds depending on provider queue (Veo / Sora).
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-2xl border border-sidebar-border bg-black">
                <video
                  src={videoResult.objectUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-h-[420px] w-full"
                />
              </div>
              <p className="text-xs text-sidebar-fg">{videoResult.prompt}</p>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
