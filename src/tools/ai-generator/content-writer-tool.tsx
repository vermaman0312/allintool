"use client";

import { useState } from "react";
import { Download, FileText, PenLine, RefreshCw, Sparkles } from "lucide-react";
import { getActiveApiKey, useAiConfig } from "@/lib/ai-keys";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { downloadBlob } from "../shared/download";
import { errorMessage, safeFileName } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, ToolHeader } from "../shared/ui";
import { AiProviderBanner } from "./ai-provider-banner";

type ContentFormat = "article" | "social" | "email" | "script" | "product" | "custom";
type ContentTone = "professional" | "casual" | "persuasive" | "creative" | "technical";
type ContentLength = "short" | "medium" | "long";

const FORMAT_LABELS: Record<ContentFormat, string> = {
  article: "Blog Article",
  social: "Social Media Post",
  email: "Email Draft",
  script: "Video Script",
  product: "Product Copy",
  custom: "Freeform Prompt",
};

const QUICK_TOPICS = [
  "Write a LinkedIn post announcing a privacy-first browser toolkit",
  "Create a 60-second YouTube Shorts script on morning focus habits",
  "Draft a clean product launch email for a new productivity app",
  "Write a beginner-friendly guide explaining how WebRTC peer chat works",
];

export function ContentWriterTool() {
  const config = useAiConfig();
  const activeKey = getActiveApiKey(config);

  const [format, setFormat] = useState<ContentFormat>("article");
  const [tone, setTone] = useState<ContentTone>("professional");
  const [length, setLength] = useState<ContentLength>("medium");
  const [modelTier, setModelTier] = useState<"fast" | "quality">("fast");
  const [keywords, setKeywords] = useState("");
  const [prompt, setPrompt] = useState("");

  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState("");
  const [meta, setMeta] = useState<{ provider: string; modelUsed: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedModel =
    config.provider === "gemini"
      ? modelTier === "quality"
        ? "gemini-2.5-pro"
        : "gemini-2.5-flash"
      : modelTier === "quality"
        ? "gpt-4o"
        : "gpt-4o-mini";

  const handleGenerate = async (overridePrompt?: string) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    if (!cleanPrompt) {
      setError("Enter a topic or instruction first.");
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

    const systemPrompt =
      format === "custom"
        ? `You are a skilled writer. Write in a ${tone} tone with ${length} length.`
        : `You are an expert ${FORMAT_LABELS[format]} writer. Produce clear, well-structured Markdown output in a ${tone} tone (${length} length${keywords.trim() ? `, naturally weaving in keywords/audience: ${keywords.trim()}` : ""}).`;

    try {
      const res = await fetch("/api/ai/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: config.provider,
          apiKey: activeKey,
          model: selectedModel,
          systemPrompt,
          prompt: cleanPrompt,
          temperature: tone === "creative" ? 0.9 : 0.7,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        content?: string;
        modelUsed?: string;
        provider?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.content) {
        throw new Error(data?.error || `Generation failed (HTTP ${res.status}).`);
      }

      setOutput(data.content);
      setMeta({
        provider: data.provider === "openai" ? "OpenAI" : "Google Gemini",
        modelUsed: data.modelUsed ?? selectedModel,
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to generate content."));
    } finally {
      setBusy(false);
    }
  };

  const wordCount = output.trim() ? output.trim().split(/\s+/).length : 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 pb-8">
      <ToolHeader
        icon={PenLine}
        tone="ai"
        title="AI Content Writer"
        description="Write blog posts, social captions, emails, and video scripts powered directly by your selected Gemini or OpenAI API key."
      />

      <AiProviderBanner />

      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2 lg:gap-6">
        {/* Left: Prompt & Options */}
        <Panel className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
              <span>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ContentFormat)}
                className={toolInputClass}
              >
                {(Object.keys(FORMAT_LABELS) as ContentFormat[]).map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
              <span>Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as ContentTone)}
                className={toolInputClass}
              >
                <option value="professional">Professional</option>
                <option value="casual">Friendly &amp; Casual</option>
                <option value="persuasive">Persuasive / Marketing</option>
                <option value="creative">Creative Storytelling</option>
                <option value="technical">Clear Technical</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <OptionGroup
              label="Length"
              value={length}
              onChange={(v: ContentLength) => setLength(v)}
              options={[
                { value: "short", label: "Short" },
                { value: "medium", label: "Medium" },
                { value: "long", label: "Detailed" },
              ]}
            />
            <OptionGroup
              label={`Model (${config.provider === "gemini" ? "Gemini" : "OpenAI"})`}
              value={modelTier}
              onChange={(v: "fast" | "quality") => setModelTier(v)}
              options={[
                { value: "fast", label: config.provider === "gemini" ? "2.5 Flash" : "4o Mini" },
                { value: "quality", label: config.provider === "gemini" ? "2.5 Pro" : "GPT-4o" },
              ]}
            />
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>Keywords / Target Audience (optional)</span>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g., developers, remote teams, productivity"
              className={toolInputClass}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>What should AI write about?</span>
            <textarea
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe your topic, key points, or paste rough notes..."
              className="w-full rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
            />
          </label>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
              Quick Prompt Ideas
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TOPICS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="max-w-full truncate rounded-full border border-sidebar-border bg-sidebar-accent/45 px-3 py-1 text-left text-[11px] text-sidebar-fg transition-colors hover:border-primary hover:text-primary"
                >
                  {idea.slice(0, 44)}…
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            loading={busy}
            disabled={!activeKey || !prompt.trim()}
            onClick={() => void handleGenerate()}
            className="h-auto min-h-12 w-full px-5 py-2.5 text-center leading-tight whitespace-normal"
          >
            {!busy && <Sparkles className="size-4" aria-hidden />}
            {busy
              ? `Writing with ${config.provider === "gemini" ? "Gemini" : "OpenAI"}…`
              : `Generate with ${config.provider === "gemini" ? "Gemini" : "ChatGPT / OpenAI"}`}
          </Button>

          {busy && (
            <ProgressBar
              label={`Generating content via ${config.provider === "gemini" ? "Google Gemini" : "OpenAI"} (${selectedModel})…`}
              value={null}
            />
          )}

          {error && <Notice tone="danger">{error}</Notice>}
        </Panel>

        {/* Right: Generated Output */}
        <Panel className="flex min-h-[380px] min-w-0 flex-col gap-3 md:min-h-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border pb-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <FileText className="size-4 text-primary" aria-hidden />
              <span className="text-sm font-semibold text-sidebar-fg-strong">Generated Draft</span>
              {meta && (
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {meta.provider} · {meta.modelUsed}
                </span>
              )}
            </div>

            {output && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-sidebar-fg tabular-nums">{wordCount} words</span>
                <CopyButton text={output} />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadBlob(
                      new Blob([output], { type: "text/markdown;charset=utf-8" }),
                      `${safeFileName(prompt.slice(0, 32), "ai-content")}.md`,
                    )
                  }
                >
                  <Download className="size-3.5" aria-hidden />
                  Save .md
                </Button>
              </div>
            )}
          </div>

          {!output ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center text-sm text-sidebar-fg">
              <PenLine className="size-8 text-sidebar-label" aria-hidden />
              <p className="font-medium text-sidebar-fg-strong">Your AI-written draft will appear here</p>
              <p className="max-w-xs text-xs">
                Choose a format and tone, enter your prompt on the left, and click Generate.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3">
              <textarea
                value={output}
                onChange={(e) => setOutput(e.target.value)}
                rows={16}
                className="scrollbar-themed w-full flex-1 rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4 text-sm leading-relaxed text-sidebar-fg-strong outline-none focus:border-primary"
              />
              <div className="flex justify-end">
                <Button
                  variant="soft"
                  size="sm"
                  loading={busy}
                  onClick={() => void handleGenerate()}
                >
                  {!busy && <RefreshCw className="size-3.5" aria-hidden />}
                  Regenerate
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
