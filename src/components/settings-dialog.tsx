"use client";

import { useState } from "react";
import { Dialog, Tabs } from "radix-ui";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  RotateCcw,
  Save,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { clearHistory, getPrefs, savePrefs } from "@/games/name-sudoku/services/storage/storage";
import { type AiProvider, getSavedAiKeys, saveAiKeys } from "@/lib/ai-keys";
import { appName } from "@/lib/nav-data";
import { cleanUserName, saveUserName, USER_NAME_MAX } from "@/lib/user-name";
import { cn } from "@/lib/utils";
import { type ThemeChoice, useThemeChoice, writeThemeChoice } from "@/components/theme-toggle";

export type SidebarChoice = boolean | null;

const tabTriggerClass =
  "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-sidebar-fg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-fg-strong data-[state=active]:shadow-sm sm:text-[13px]";

export function SettingsDialog({
  open,
  onOpenChange,
  userName,
  sidebarChoice,
  onSidebarChoiceChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userName: string | undefined;
  sidebarChoice: SidebarChoice;
  onSidebarChoiceChange: (choice: SidebarChoice) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-[70] flex max-h-[90dvh] w-[92vw] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar font-sans text-sidebar-fg-strong shadow-2xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          )}
        >
          {open && (
            <SettingsBody
              initialName={userName ?? ""}
              sidebarChoice={sidebarChoice}
              onSidebarChoiceChange={onSidebarChoiceChange}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SettingsBody({
  initialName,
  sidebarChoice,
  onSidebarChoiceChange,
}: {
  initialName: string;
  sidebarChoice: SidebarChoice;
  onSidebarChoiceChange: (choice: SidebarChoice) => void;
}) {
  const theme = useThemeChoice();
  const [draftName, setDraftName] = useState(initialName);
  const [haptics, setHaptics] = useState(() => getPrefs().haptics);

  const [initialAiKeys] = useState(() => getSavedAiKeys());
  const [aiProvider, setAiProvider] = useState<AiProvider>(initialAiKeys.provider);
  const [geminiKey, setGeminiKey] = useState(initialAiKeys.geminiKey);
  const [openaiKey, setOpenaiKey] = useState(initialAiKeys.openaiKey);
  const [showKey, setShowKey] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanUserName(draftName);
    if (!cleaned) {
      setStatusMessage("Enter a display name to save.");
      return;
    }
    saveUserName(cleaned);
    setDraftName(cleaned);
    setStatusMessage(`Display name updated to "${cleaned}".`);
  };

  const handleSelectProvider = (next: AiProvider) => {
    setAiProvider(next);
    setShowKey(false);
    saveAiKeys({ provider: next });
    setStatusMessage(
      `Selected ${next === "gemini" ? "Google Gemini" : "OpenAI"} as your active AI provider.`,
    );
  };

  const handleSaveKeys = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = saveAiKeys({ provider: aiProvider, geminiKey, openaiKey });
    if (!ok) {
      setStatusMessage("Could not save API key in browser storage.");
      return;
    }
    const saved = getSavedAiKeys();
    setAiProvider(saved.provider);
    setGeminiKey(saved.geminiKey);
    setOpenaiKey(saved.openaiKey);
    const label = aiProvider === "gemini" ? "Google Gemini" : "OpenAI";
    const activeValue = aiProvider === "gemini" ? saved.geminiKey : saved.openaiKey;
    setStatusMessage(
      activeValue
        ? `${label} API key saved locally in your browser.`
        : `${label} selected (key cleared).`,
    );
  };

  const handleClearActiveKey = () => {
    if (aiProvider === "gemini") {
      saveAiKeys({ geminiKey: "" });
      setGeminiKey("");
      setStatusMessage("Saved Google Gemini API key removed from local storage.");
    } else {
      saveAiKeys({ openaiKey: "" });
      setOpenaiKey("");
      setStatusMessage("Saved OpenAI API key removed from local storage.");
    }
  };

  const toggleHaptics = (next: boolean) => {
    setHaptics(next);
    savePrefs({ haptics: next });
    setStatusMessage(`Haptic feedback turned ${next ? "on" : "off"}.`);
  };

  const clearLocalGroup = (which: "name-sudoku" | "sudoku" | "snakes") => {
    try {
      if (which === "name-sudoku") {
        clearHistory();
        localStorage.removeItem("ns:current-room");
        localStorage.removeItem("ns:sessions");
        setStatusMessage("Cleared Name Sudoku history & saved room sessions.");
      } else if (which === "sudoku") {
        localStorage.removeItem("allintools:sudoku:state:v1");
        localStorage.removeItem("allintools:sudoku:bests:v1");
        setStatusMessage("Cleared Sudoku saved grid & personal best times.");
      } else {
        localStorage.removeItem("allintools:snakes:bests:v1");
        setStatusMessage("Cleared Snakes high scores.");
      }
    } catch {
      setStatusMessage("Could not access browser storage in this mode.");
    }
  };

  const handleClearAllAndRestart = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // ignore storage errors
    }
    writeThemeChoice("system");
    onSidebarChoiceChange(null);
    window.location.reload();
  };

  const themeOptions: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  const sidebarOptions: { value: SidebarChoice; label: string }[] = [
    { value: null, label: "Auto" },
    { value: false, label: "Expanded" },
    { value: true, label: "Compact Icons" },
  ];

  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-border bg-app-canvas px-5 py-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-md shadow-primary/25">
            <Settings className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <Dialog.Title className="truncate text-lg font-semibold text-sidebar-fg-strong sm:text-xl">
              Application Settings
            </Dialog.Title>
            <Dialog.Description className="truncate text-xs text-sidebar-fg">
              Manage your {appName} preferences, AI API keys, and local browser storage.
            </Dialog.Description>
          </div>
        </div>

        <Dialog.Close
          aria-label="Close application settings"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar px-3.5 text-xs font-medium text-sidebar-fg-strong transition-colors hover:bg-sidebar-accent"
        >
          <X className="size-4" aria-hidden />
          <span className="hidden sm:inline">Close</span>
        </Dialog.Close>
      </header>

      <Tabs.Root defaultValue="general" className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-sidebar-border bg-sidebar px-5 py-3 sm:px-7">
          <Tabs.List aria-label="Settings sections" className="flex gap-1 rounded-full bg-sidebar-accent p-1">
            <Tabs.Trigger value="general" className={tabTriggerClass}>
              <SlidersHorizontal className="size-3.5" aria-hidden />
              <span>General</span>
            </Tabs.Trigger>
            <Tabs.Trigger value="ai-keys" className={tabTriggerClass}>
              <KeyRound className="size-3.5" aria-hidden />
              <span>AI API Keys</span>
            </Tabs.Trigger>
            <Tabs.Trigger value="storage" className={tabTriggerClass}>
              <Database className="size-3.5" aria-hidden />
              <span>Storage &amp; Reset</span>
            </Tabs.Trigger>
          </Tabs.List>
        </div>

        <div className="scrollbar-themed min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          {statusMessage && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl border border-success/30 bg-success-soft/60 px-4 py-2.5 text-xs font-medium text-sidebar-fg-strong">
              <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Tab 1: General */}
          <Tabs.Content value="general" className="flex flex-col gap-4 outline-none">
            <section className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                <UserRound className="size-4 text-primary" aria-hidden />
                <span>Profile Name</span>
              </div>
              <form onSubmit={saveName} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={USER_NAME_MAX}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Your display name"
                  className="h-10 min-w-48 flex-1 rounded-xl border border-sidebar-border bg-sidebar px-3.5 text-sm text-sidebar-fg-strong outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg shadow-xs hover:opacity-90"
                >
                  Save Name
                </button>
              </form>
              <p className="mt-2 text-xs text-sidebar-fg">
                Shown in the sidebar and used as your default player name in games. Saved only on this device.
              </p>
            </section>

            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                  <Palette className="size-4 text-primary" aria-hidden />
                  <span>Theme</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {themeOptions.map(({ value, label, icon: Icon }) => {
                    const active = theme === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          writeThemeChoice(value);
                          setStatusMessage(`Theme set to ${label}.`);
                        }}
                        className={cn(
                          "flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-fg"
                            : "border-sidebar-border bg-sidebar text-sidebar-fg hover:text-sidebar-fg-strong",
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                  <PanelLeft className="size-4 text-primary" aria-hidden />
                  <span>Desktop Sidebar</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {sidebarOptions.map(({ value, label }) => {
                    const active = sidebarChoice === value;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          onSidebarChoiceChange(value);
                          setStatusMessage(`Sidebar layout set to ${label}.`);
                        }}
                        className={cn(
                          "flex h-9 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-fg"
                            : "border-sidebar-border bg-sidebar text-sidebar-fg hover:text-sidebar-fg-strong",
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            <section className="flex items-center justify-between gap-4 rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
              <div className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-sidebar-fg-strong">Haptic Vibration</p>
                  <p className="text-xs text-sidebar-fg">
                    Vibrate on supported phones when multiplayer rounds start or stop.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={haptics}
                onClick={() => toggleHaptics(!haptics)}
                className={cn(
                  "inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors",
                  haptics ? "justify-end bg-primary" : "justify-start bg-sidebar-border",
                )}
              >
                <span className="size-6 rounded-full bg-white shadow-xs" />
              </button>
            </section>
          </Tabs.Content>

          {/* Tab 2: AI API Keys */}
          <Tabs.Content value="ai-keys" className="outline-none">
            <form onSubmit={handleSaveKeys} className="flex flex-col gap-4">
              <section className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                    <KeyRound className="size-4 text-primary" aria-hidden />
                    <span>AI Provider &amp; API Key</span>
                  </div>
                  <span className="rounded-full bg-sidebar px-2.5 py-0.5 text-[11px] font-medium text-sidebar-fg">
                    Browser LocalStorage Only
                  </span>
                </div>

                <div className="mb-4">
                  <p className="mb-2 text-xs font-semibold text-sidebar-fg-strong">Select AI Provider</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "gemini", label: "Google Gemini", saved: Boolean(geminiKey.trim()) },
                        { id: "openai", label: "OpenAI", saved: Boolean(openaiKey.trim()) },
                      ] as const
                    ).map((item) => {
                      const active = aiProvider === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectProvider(item.id)}
                          className={cn(
                            "flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-semibold transition-colors",
                            active
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-sidebar-border bg-sidebar text-sidebar-fg-strong hover:border-primary/45",
                          )}
                        >
                          <span>{item.label}</span>
                          {item.saved && (
                            <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-semibold text-success">
                              Saved
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                  <span className="flex items-center justify-between">
                    <span>{aiProvider === "gemini" ? "Google Gemini API Key" : "OpenAI API Key"}</span>
                    {(aiProvider === "gemini" ? geminiKey : openaiKey).trim() && (
                      <span className="text-[11px] font-medium text-success">Saved in browser</span>
                    )}
                  </span>
                  <div className="relative flex items-center">
                    <input
                      type={showKey ? "text" : "password"}
                      value={aiProvider === "gemini" ? geminiKey : openaiKey}
                      onChange={(e) =>
                        aiProvider === "gemini" ? setGeminiKey(e.target.value) : setOpenaiKey(e.target.value)
                      }
                      placeholder={aiProvider === "gemini" ? "AIza..." : "sk-..."}
                      autoComplete="off"
                      spellCheck={false}
                      className="h-10 w-full rounded-xl border border-sidebar-border bg-sidebar pr-10 pl-3.5 font-mono text-xs text-sidebar-fg-strong outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="absolute right-2 rounded-lg p-1.5 text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong"
                    >
                      {showKey ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </button>
                  </div>
                </label>

                <p className="mt-3 text-xs leading-relaxed text-sidebar-fg">
                  API keys are stored exclusively inside your browser&apos;s{" "}
                  <code className="rounded bg-sidebar px-1 py-0.5 font-mono">localStorage</code> and are never uploaded
                  to any database. Clearing local storage removes saved keys.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!(aiProvider === "gemini" ? geminiKey : openaiKey).trim()}
                    onClick={handleClearActiveKey}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar px-3.5 text-xs font-semibold text-sidebar-fg hover:border-danger hover:text-danger disabled:opacity-45"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Remove {aiProvider === "gemini" ? "Gemini" : "OpenAI"} Key
                  </button>
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg shadow-xs hover:opacity-90"
                  >
                    <Save className="size-3.5" aria-hidden />
                    Save API Key
                  </button>
                </div>
              </section>
            </form>
          </Tabs.Content>

          {/* Tab 3: Storage & Fresh Reset */}
          <Tabs.Content value="storage" className="flex flex-col gap-4 outline-none">
            <section className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                <Database className="size-4 text-primary" aria-hidden />
                <span>Clear Individual Game Data</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => clearLocalGroup("name-sudoku")}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sidebar-border bg-sidebar px-3 text-xs font-medium text-sidebar-fg-strong hover:border-primary hover:text-primary"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Clear Name Sudoku
                </button>
                <button
                  type="button"
                  onClick={() => clearLocalGroup("sudoku")}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sidebar-border bg-sidebar px-3 text-xs font-medium text-sidebar-fg-strong hover:border-primary hover:text-primary"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Reset Sudoku Data
                </button>
                <button
                  type="button"
                  onClick={() => clearLocalGroup("snakes")}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sidebar-border bg-sidebar px-3 text-xs font-medium text-sidebar-fg-strong hover:border-primary hover:text-primary"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Reset Snakes Scores
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-danger/35 bg-danger-soft/35 p-4">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-danger text-white">
                  <AlertTriangle className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-semibold text-sidebar-fg-strong">
                    Clear Local Storage &amp; Start Fresh
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-sidebar-fg">
                    This will permanently erase <strong>all data stored in this browser</strong> and restart the
                    application as a fresh session —{" "}
                    <strong className="text-danger">
                      any saved Gemini &amp; OpenAI API keys, your display name, theme preference, and all game scores or
                      history will be lost.
                    </strong>
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {!confirmClearAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-danger px-4 text-xs font-semibold text-white shadow-xs hover:opacity-90"
                      >
                        <RotateCcw className="size-3.5" aria-hidden />
                        Clear All Data &amp; Start Fresh
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleClearAllAndRestart}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-danger px-4 text-xs font-semibold text-white shadow-xs hover:opacity-90"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          Yes, Erase Everything (Including API Keys) &amp; Restart
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="inline-flex h-9 items-center rounded-full border border-sidebar-border bg-sidebar px-3.5 text-xs font-medium text-sidebar-fg-strong hover:bg-sidebar-accent"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </Tabs.Content>
        </div>
      </Tabs.Root>

      <footer className="flex shrink-0 items-center justify-end border-t border-sidebar-border bg-sidebar px-5 py-3 sm:px-7">
        <Dialog.Close className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg shadow-xs hover:opacity-90 sm:text-sm">
          Done
        </Dialog.Close>
      </footer>
    </>
  );
}
