"use client";

import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Save, Sparkles } from "lucide-react";
import { type AiProvider, getActiveApiKey, saveAiKeys, useAiConfig } from "@/lib/ai-keys";
import { cn } from "@/lib/utils";
import { Button, Notice, Panel } from "../shared/ui";

export function fileToBase64(file: File): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      if (comma === -1) {
        reject(new Error("Could not read reference image."));
        return;
      }
      resolve({ base64: result.slice(comma + 1), mime: file.type || "image/png" });
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Shared provider status strip for all AI Generator tools.
 * Syncs live with Application Settings -> AI API Keys and also lets the user
 * switch Gemini/OpenAI or save a key directly from the tool screen.
 */
export function AiProviderBanner() {
  const config = useAiConfig();
  const activeKey = getActiveApiKey(config);
  const [editingKey, setEditingKey] = useState(false);
  const [draftKey, setDraftKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const isGemini = config.provider === "gemini";
  const providerName = isGemini ? "Google Gemini" : "OpenAI (ChatGPT)";

  const switchProvider = (next: AiProvider) => {
    saveAiKeys({ provider: next });
    setEditingKey(false);
    setDraftKey("");
    setSavedToast(null);
  };

  const handleQuickSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftKey.trim();
    if (!clean) return;
    if (isGemini) saveAiKeys({ geminiKey: clean });
    else saveAiKeys({ openaiKey: clean });
    setDraftKey("");
    setEditingKey(false);
    setSavedToast(`${providerName} API key saved to your browser.`);
  };

  return (
    <Panel className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Sparkles className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-sidebar-fg-strong">
              Active AI Engine: {providerName}
            </p>
            <p className="text-xs leading-snug text-sidebar-fg">
              {activeKey
                ? "Using your saved API key from browser local storage."
                : `No ${providerName} API key saved yet — enter it here or in Application Settings.`}
            </p>
          </div>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Select AI Provider"
            className="flex rounded-full bg-sidebar-accent p-1"
          >
            {(
              [
                { id: "gemini", label: "Gemini", hasKey: Boolean(config.geminiKey) },
                { id: "openai", label: "OpenAI", hasKey: Boolean(config.openaiKey) },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchProvider(opt.id)}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
                  config.provider === opt.id
                    ? "bg-primary text-primary-fg shadow-xs"
                    : "text-sidebar-fg hover:text-sidebar-fg-strong",
                )}
              >
                <span>{opt.label}</span>
                {opt.hasKey && (
                  <span
                    aria-label="Key saved"
                    className={cn(
                      "size-1.5 rounded-full",
                      config.provider === opt.id ? "bg-white" : "bg-success",
                    )}
                  />
                )}
              </button>
            ))}
          </div>

          <Button
            variant={activeKey ? "outline" : "primary"}
            size="sm"
            onClick={() => {
              setDraftKey(activeKey);
              setEditingKey((v) => !v);
            }}
          >
            <KeyRound className="size-3.5" aria-hidden />
            {editingKey ? "Cancel" : activeKey ? "Change Key" : `Add ${isGemini ? "Gemini" : "OpenAI"} Key`}
          </Button>
        </div>
      </div>

      {(!activeKey || editingKey) && (
        <form
          onSubmit={handleQuickSave}
          className="flex flex-col gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex w-full min-w-0 flex-1 items-center">
            <input
              type={showKey ? "text" : "password"}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder={isGemini ? "Paste Google Gemini API key (AIza...)" : "Paste OpenAI API key (sk-...)"}
              autoComplete="off"
              spellCheck={false}
              className="h-9 w-full rounded-xl border border-sidebar-border bg-sidebar pr-9 pl-3 font-mono text-xs text-sidebar-fg-strong outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              className="absolute right-2 rounded-md p-1 text-sidebar-fg hover:bg-sidebar-accent"
            >
              {showKey ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
            </button>
          </div>
          <Button type="submit" size="sm" disabled={!draftKey.trim()}>
            <Save className="size-3.5" aria-hidden />
            Save Key
          </Button>
        </form>
      )}

      {savedToast && (
        <Notice tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4" aria-hidden />
            {savedToast}
          </span>
        </Notice>
      )}
    </Panel>
  );
}
