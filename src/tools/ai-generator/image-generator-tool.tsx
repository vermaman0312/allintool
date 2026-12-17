"use client";

import { useState } from "react";
import { Download, ImagePlus, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { getActiveApiKey, useAiConfig } from "@/lib/ai-keys";
import { cn } from "@/lib/utils";
import { toolInputClass } from "../shared/copy-button";
import { downloadBlob } from "../shared/download";
import { errorMessage, safeFileName, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, ToolHeader } from "../shared/ui";
import { AiProviderBanner, fileToBase64 } from "./ai-provider-banner";

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3";
type ImageStyle =
  | "none"
  | "photorealistic"
  | "cinematic"
  | "digital-art"
  | "3d-render"
  | "anime"
  | "minimalist"
  | "watercolor";

const STYLES: Record<ImageStyle, { label: string; suffix: string }> = {
  none: { label: "Natural / As Prompted", suffix: "" },
  photorealistic: {
    label: "Photorealistic",
    suffix: "ultra-detailed realistic photography, natural lighting, 85mm lens, sharp focus",
  },
  cinematic: {
    label: "Cinematic",
    suffix: "cinematic film still, dramatic moody lighting, rich color grading, shallow depth of field",
  },
  "digital-art": {
    label: "Digital Art",
    suffix: "vibrant modern digital illustration, crisp brushwork, clean composition",
  },
  "3d-render": {
    label: "3D Render",
    suffix: "polished 3D isometric studio render, soft global illumination, matte textures",
  },
  anime: {
    label: "Anime Style",
    suffix: "high quality anime key visual art, expressive lighting, crisp cel shading",
  },
  minimalist: {
    label: "Minimalist Vector",
    suffix: "clean minimalist flat vector artwork, balanced negative space, bold shapes",
  },
  watercolor: {
    label: "Watercolor",
    suffix: "delicate watercolor painting on textured cotton paper, soft organic washes",
  },
};

const SAMPLE_PROMPTS = [
  "A cozy rooftop garden cafe overlooking a neon rainy Tokyo street at night",
  "Cute isometric miniature desk setup with glowing lo-fi lamps and a sleeping cat",
  "Minimalist luxury perfume bottle on frosted glass with golden hour shadows",
  "Astronaut floating gently above a bioluminescent coral ocean planet",
];

interface GeneratedImage {
  id: string;
  dataUrl: string;
  prompt: string;
  provider: string;
  modelUsed: string;
  caption: string;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = /data:([^;]+);base64/.exec(header ?? "");
  const mime = mimeMatch?.[1] || "image/png";
  const bin = atob(b64 ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function ImageGeneratorTool() {
  const config = useAiConfig();
  const activeKey = getActiveApiKey(config);

  const [prompt, setPrompt] = useState("");
  const [negative, setNegative] = useState("");
  const [style, setStyle] = useState<ImageStyle>("photorealistic");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [modelChoice, setModelChoice] = useState<"primary" | "alt">("primary");

  const [refFile, setRefFile] = useState<{ name: string; preview: string; base64: string; mime: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [gallery, setGallery] = useState<GeneratedImage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeImage = gallery.find((g) => g.id === selectedId) ?? gallery[0] ?? null;

  const modelName =
    config.provider === "gemini"
      ? modelChoice === "primary"
        ? "gemini-2.5-flash-image"
        : "gemini-2.0-flash-exp-image-generation"
      : modelChoice === "primary"
        ? "gpt-image-1"
        : "dall-e-3";

  const handleReferencePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setError(errorMessage(err, "Could not load reference image."));
    }
  };

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError("Describe the image you want to create.");
      return;
    }
    if (!activeKey) {
      setError(
        `Please add your ${config.provider === "gemini" ? "Google Gemini" : "OpenAI"} API key above or in Application Settings.`,
      );
      return;
    }

    setBusy(true);
    setError(null);

    const styleSuffix = STYLES[style].suffix;
    const negSuffix = negative.trim() ? `. Avoid: ${negative.trim()}` : "";
    const fullPrompt = [clean, styleSuffix].filter(Boolean).join(", ") + negSuffix;

    try {
      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: config.provider,
          apiKey: activeKey,
          model: modelName,
          prompt: fullPrompt,
          aspectRatio,
          referenceImageBase64: refFile?.base64,
          referenceImageMime: refFile?.mime,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        imageDataUrl?: string;
        caption?: string;
        modelUsed?: string;
        provider?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.imageDataUrl) {
        throw new Error(data?.error || `Image generation failed (HTTP ${res.status}).`);
      }

      const item: GeneratedImage = {
        id: uid("img"),
        dataUrl: data.imageDataUrl,
        prompt: clean,
        provider: data.provider === "openai" ? "OpenAI" : "Google Gemini",
        modelUsed: data.modelUsed ?? modelName,
        caption: data.caption ?? "",
      };
      setGallery((prev) => [item, ...prev.slice(0, 11)]);
      setSelectedId(item.id);
    } catch (err) {
      setError(errorMessage(err, "Failed to generate image."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 pb-8">
      <ToolHeader
        icon={ImagePlus}
        tone="ai"
        title="AI Image Generator"
        description="Generate or edit artwork from text & reference images using your configured Google Gemini or OpenAI API key."
      />

      <AiProviderBanner />

      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2 lg:gap-6">
        {/* Left: Controls */}
        <Panel className="flex min-w-0 flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>Image Prompt</span>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe subjects, lighting, mood, colors, and details..."
              className="w-full rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
            />
          </label>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
              Sample Prompts
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="max-w-full truncate rounded-full border border-sidebar-border bg-sidebar-accent/45 px-3 py-1 text-left text-[11px] text-sidebar-fg transition-colors hover:border-primary hover:text-primary"
                >
                  {sample.slice(0, 42)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
              <span>Art Style</span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as ImageStyle)}
                className={toolInputClass}
              >
                {(Object.keys(STYLES) as ImageStyle[]).map((k) => (
                  <option key={k} value={k}>
                    {STYLES[k].label}
                  </option>
                ))}
              </select>
            </label>

            <OptionGroup
              label="Aspect Ratio"
              value={aspectRatio}
              onChange={(v: AspectRatio) => setAspectRatio(v)}
              options={[
                { value: "1:1", label: "1:1" },
                { value: "16:9", label: "16:9" },
                { value: "9:16", label: "9:16" },
                { value: "4:3", label: "4:3" },
              ]}
            />
          </div>

          <OptionGroup
            label={`Model (${config.provider === "gemini" ? "Gemini" : "OpenAI"})`}
            value={modelChoice}
            onChange={(v: "primary" | "alt") => setModelChoice(v)}
            options={
              config.provider === "gemini"
                ? [
                    { value: "primary", label: "Gemini 2.5 Flash Image" },
                    { value: "alt", label: "Gemini 2.0 Image" },
                  ]
                : [
                    { value: "primary", label: "GPT Image 1" },
                    { value: "alt", label: "DALL·E 3" },
                  ]
            }
          />

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>Exclude / Negative Details (optional)</span>
            <input
              type="text"
              value={negative}
              onChange={(e) => setNegative(e.target.value)}
              placeholder="e.g., blurry, watermark, extra text"
              className={toolInputClass}
            />
          </label>

          {/* Optional reference image for image-to-image */}
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-sidebar-fg-strong">Reference Image (Optional)</p>
                <p className="text-[11px] text-sidebar-fg">Upload a photo to restyle or edit with your prompt.</p>
              </div>
              {refFile ? (
                <Button variant="ghost" size="sm" onClick={() => setRefFile(null)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  Remove
                </Button>
              ) : (
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar px-3 text-xs font-semibold text-sidebar-fg-strong hover:border-primary hover:text-primary">
                  <Upload className="size-3.5" aria-hidden />
                  <span>Choose Image</span>
                  <input type="file" accept="image/*" onChange={handleReferencePick} className="sr-only" />
                </label>
              )}
            </div>
            {refFile && (
              <div className="mt-3 flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- local user-selected data URL preview */}
                <img
                  src={refFile.preview}
                  alt="Reference preview"
                  className="size-14 shrink-0 rounded-xl border border-sidebar-border object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-fg">{refFile.name}</span>
              </div>
            )}
          </div>

          <Button
            variant="primary"
            size="lg"
            loading={busy}
            disabled={!activeKey || !prompt.trim()}
            onClick={() => void handleGenerate()}
            className="h-auto min-h-12 w-full px-5 py-2.5 text-center leading-tight whitespace-normal"
          >
            {!busy && <Wand2 className="size-4" aria-hidden />}
            {busy
              ? `Drawing with ${config.provider === "gemini" ? "Gemini" : "OpenAI"}…`
              : `Generate Image (${config.provider === "gemini" ? "Gemini" : "OpenAI"})`}
          </Button>

          {busy && (
            <ProgressBar
              label={`Creating artwork via ${config.provider === "gemini" ? "Google Gemini" : "OpenAI"} (${modelName})…`}
              value={null}
            />
          )}

          {error && <Notice tone="danger">{error}</Notice>}
        </Panel>

        {/* Right: Image Preview + History */}
        <Panel className="flex min-h-[380px] min-w-0 flex-col gap-4 overflow-hidden md:min-h-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border pb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden />
              <span className="text-sm font-semibold text-sidebar-fg-strong">Generated Image</span>
              {activeImage && (
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {activeImage.provider} · {activeImage.modelUsed}
                </span>
              )}
            </div>

            {activeImage && (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  downloadBlob(
                    dataUrlToBlob(activeImage.dataUrl),
                    `${safeFileName(activeImage.prompt.slice(0, 32), "ai-image")}.png`,
                  )
                }
              >
                <Download className="size-3.5" aria-hidden />
                Download PNG
              </Button>
            )}
          </div>

          {!activeImage ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-sidebar-border bg-sidebar-accent/25 py-16 text-center text-sm text-sidebar-fg">
              <ImagePlus className="size-9 text-sidebar-label" aria-hidden />
              <p className="font-medium text-sidebar-fg-strong">No image generated yet</p>
              <p className="max-w-xs text-xs">
                Enter your prompt and click Generate Image to render with {config.provider === "gemini" ? "Gemini" : "OpenAI"}.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- dynamic base64 image generated from user API key */}
                <img
                  src={activeImage.dataUrl}
                  alt={activeImage.prompt}
                  className="max-h-[420px] w-full max-w-full rounded-xl object-contain"
                />
              </div>
              {activeImage.caption && (
                <p className="rounded-xl bg-sidebar-accent/45 px-3 py-2 text-xs text-sidebar-fg">
                  {activeImage.caption}
                </p>
              )}
            </div>
          )}

          {gallery.length > 1 && (
            <div>
              <p className="mb-2 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
                Session Gallery ({gallery.length})
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {gallery.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    className={cn(
                      "shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                      activeImage?.id === g.id ? "border-primary ring-2 ring-primary/30" : "border-sidebar-border",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail data URL */}
                    <img src={g.dataUrl} alt={g.prompt} className="size-16 object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
