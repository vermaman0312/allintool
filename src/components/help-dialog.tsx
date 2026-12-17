"use client";

import { useState } from "react";
import { Dialog } from "radix-ui";
import {
  ArrowLeft,
  CheckCircle2,
  DatabaseZap,
  FileCheck2,
  Gamepad2,
  Globe,
  HelpCircle,
  LoaderCircle,
  Lock,
  MessageSquarePlus,
  Mic,
  Paperclip,
  Send,
  ShieldCheck,
  Trash2,
  UserX,
  X,
} from "lucide-react";
import { appName } from "@/lib/nav-data";
import { formatBytes } from "@/tools/shared/files";
import { cn } from "@/lib/utils";

const FEEDBACK_EMAIL = "verma.kittu500@gmail.com";
const MAX_FILES = 5;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

const PILLARS = [
  {
    icon: UserX,
    title: "No Login & No Accounts",
    body: "Use every tool and multiplayer game immediately without creating an account, signing in with email/phone, or handing over personal details. Your display name is stored locally in your own browser only so friends recognize you in rooms.",
  },
  {
    icon: DatabaseZap,
    title: "No Database Saving",
    body: "We do not store your files, PDFs, audio tracks, images, calculator inputs, passwords, or private messages in any backend database. Once you close your tab or leave a game room, nothing persists on a server.",
  },
  {
    icon: FileCheck2,
    title: "On-Device Browser Processing",
    body: "PDF tools, Image cropping/resizing/GIF conversion, Audio Lofi Mix, Trim/Merge, Calculators, Generators, and Unit Converters run directly inside your browser using local memory — your files stay on your device.",
  },
  {
    icon: Mic,
    title: "Live Voice Chat & Permissions",
    body: "Voice chat in Name Sudoku and Ludo only activates when you click Join Voice and explicitly allow microphone access in your browser. Audio streams peer-to-peer over WebRTC and is never recorded or saved.",
  },
  {
    icon: Gamepad2,
    title: "Ephemeral Multiplayer Rooms",
    body: "Game rooms live only while players are actively connected. When the host leaves or all players exit, the room closes and all in-memory round answers disappear automatically.",
  },
  {
    icon: Globe,
    title: "External URL Inspection Transparency",
    body: "Only when you manually paste an external video or audio link (such as in Video Downloader or Audio Downloader) is that link requested on demand to fetch available stream qualities — no download history or URLs are saved to a database.",
  },
];

const QUICK_FAQS = [
  {
    q: "Where are my preferences and Name Sudoku game history kept?",
    a: "Strictly inside your browser's local storage (localStorage) on this device—including your display name, theme mode, and finished game summaries. Clearing your browser site data wipes them completely.",
  },
  {
    q: "Why does Voice Chat require HTTPS (or localhost)?",
    a: "Modern browsers block microphone access (navigator.mediaDevices.getUserMedia) on plain HTTP LAN IP addresses for your security. Always use HTTPS (or localhost) so browsers can safely ask for microphone permission.",
  },
  {
    q: "Are generated passwords or converted PDFs ever uploaded?",
    a: "No. Password generation, JSON/XML/YAML/QR tools, PDF Merge/Split/Protect, Image compression, and Audio encoding happen 100% client-side on your CPU and never leave your browser.",
  },
  {
    q: "Need to start fresh or clear saved local data?",
    a: "You can edit your display name anytime from the pencil icon in the sidebar, dismiss saved games from the game home screen, or clear site data from your browser settings.",
  },
];

export function HelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [view, setView] = useState<"privacy" | "feedback">("privacy");

  const [fbName, setFbName] = useState("");
  const [fbEmail, setFbEmail] = useState("");
  const [fbMessage, setFbMessage] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [fbError, setFbError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setView("privacy");
      setFbError(null);
      setSentNotice(null);
    }
    onOpenChange(next);
  };

  const handlePickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!incoming.length) return;
    setFbError(null);

    const combined = [...attachments, ...incoming];
    if (combined.length > MAX_FILES) {
      setFbError(`You can attach up to ${MAX_FILES} files.`);
      return;
    }
    const bytes = combined.reduce((sum, f) => sum + f.size, 0);
    if (bytes > MAX_TOTAL_BYTES) {
      setFbError("Total attachment size must stay under 10 MB.");
      return;
    }
    setAttachments(combined);
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbError(null);
    setSentNotice(null);

    const cleanName = fbName.trim();
    const cleanEmail = fbEmail.trim();
    const cleanMessage = fbMessage.trim();

    if (!cleanName) {
      setFbError("Please enter your name.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFbError("Please enter a valid email address.");
      return;
    }
    if (!cleanMessage) {
      setFbError("Please write your feedback message.");
      return;
    }

    setSending(true);
    try {
      const serverForm = new FormData();
      serverForm.append("name", cleanName);
      serverForm.append("email", cleanEmail);
      serverForm.append("message", cleanMessage);
      for (const file of attachments) {
        serverForm.append("attachments", file);
      }

      const apiRes = await fetch("/api/feedback", { method: "POST", body: serverForm });
      const apiJson = (await apiRes.json().catch(() => null)) as {
        ok?: boolean;
        useFormSubmit?: boolean;
        toEmail?: string;
        error?: string;
      } | null;

      if (apiRes.ok && apiJson?.ok) {
        setSentNotice(`Thank you! Your feedback has been sent to ${FEEDBACK_EMAIL}.`);
        setFbName("");
        setFbEmail("");
        setFbMessage("");
        setAttachments([]);
        return;
      }

      if (apiJson?.useFormSubmit) {
        const targetEmail = apiJson.toEmail || FEEDBACK_EMAIL;
        const relayForm = new FormData();
        relayForm.append("name", cleanName);
        relayForm.append("email", cleanEmail);
        relayForm.append("message", cleanMessage);
        relayForm.append("_subject", `All In Tools Feedback from ${cleanName}`);
        relayForm.append("_replyto", cleanEmail);
        relayForm.append("_template", "table");
        relayForm.append("_captcha", "false");
        attachments.forEach((file, idx) => {
          relayForm.append(idx === 0 ? "attachment" : `attachment${idx + 1}`, file);
        });

        const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: relayForm,
        });
        const fsJson = (await fsRes.json().catch(() => null)) as {
          success?: boolean | string;
          message?: string;
        } | null;

        if (!fsRes.ok || (fsJson?.success !== true && fsJson?.success !== "true")) {
          throw new Error(
            fsJson?.message || `Could not deliver feedback to ${targetEmail}. Please try again.`,
          );
        }

        setSentNotice(`Thank you! Your feedback has been sent to ${targetEmail}.`);
        setFbName("");
        setFbEmail("");
        setFbMessage("");
        setAttachments([]);
        return;
      }

      throw new Error(apiJson?.error || `Failed to send feedback (HTTP ${apiRes.status}).`);
    } catch (err) {
      setFbError(err instanceof Error ? err.message : "Failed to send feedback.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-[70] flex h-[90dvh] w-[90vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar font-sans text-sidebar-fg-strong shadow-2xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          )}
        >
          {/* Top bar with Feedback action on the top-left */}
          <header className="relative flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-sidebar-border bg-app-canvas px-4 py-4 sm:px-8 sm:py-5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              {/* Top-left Feedback toggle button */}
              {view === "privacy" ? (
                <button
                  type="button"
                  onClick={() => {
                    setView("feedback");
                    setFbError(null);
                    setSentNotice(null);
                  }}
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg shadow-md shadow-primary/25 transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary/40 sm:text-sm"
                >
                  <MessageSquarePlus className="size-4" aria-hidden />
                  <span>Feedback</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setView("privacy")}
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-sidebar-border bg-sidebar px-4 text-xs font-semibold text-sidebar-fg-strong transition-colors outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary/40 sm:text-sm"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  <span>Back to Help</span>
                </button>
              )}

              <div className="flex min-w-0 items-center gap-3">
                <span className="hidden size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary sm:flex">
                  {view === "feedback" ? (
                    <MessageSquarePlus className="size-5" aria-hidden />
                  ) : (
                    <ShieldCheck className="size-5" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <Dialog.Title className="truncate text-base font-semibold text-sidebar-fg-strong sm:text-xl">
                    {view === "feedback" ? "Send Feedback" : "Help, Privacy & Your Data Safety"}
                  </Dialog.Title>
                  <Dialog.Description className="truncate text-xs text-sidebar-fg sm:text-sm">
                    {view === "feedback"
                      ? `Messages & optional attachments are delivered straight to ${FEEDBACK_EMAIL}`
                      : `${appName} · 100% no login, no database tracking, privacy-first workspace`}
                  </Dialog.Description>
                </div>
              </div>
            </div>

            <Dialog.Close
              aria-label="Close help and privacy popup"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-sidebar-border bg-sidebar px-4 text-sm font-medium text-sidebar-fg-strong transition-colors outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <X className="size-4" aria-hidden />
              <span className="hidden sm:inline">Close</span>
            </Dialog.Close>
          </header>

          {/* Scrollable fullscreen body */}
          <div className="scrollbar-themed min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
            {view === "feedback" ? (
              <form onSubmit={handleSendFeedback} noValidate className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-6">
                <div className="rounded-3xl border border-sidebar-border bg-sidebar-accent/35 p-5 sm:p-6">
                  <div className="mb-4">
                    <h2 className="text-base font-semibold text-sidebar-fg-strong sm:text-lg">
                      Share Feedback, Ideas or Bug Reports
                    </h2>
                    <p className="mt-1 text-xs text-sidebar-fg sm:text-sm">
                      Send your message directly to <span className="font-medium text-primary">{FEEDBACK_EMAIL}</span>.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                      <span>Your Name *</span>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={fbName}
                        onChange={(e) => setFbName(e.target.value)}
                        placeholder="Aman Verma"
                        className="h-11 rounded-xl border border-sidebar-border bg-sidebar px-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                      <span>Your Email *</span>
                      <input
                        type="email"
                        required
                        maxLength={160}
                        value={fbEmail}
                        onChange={(e) => setFbEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-11 rounded-xl border border-sidebar-border bg-sidebar px-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
                      />
                    </label>
                  </div>

                  <label className="mt-4 flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
                    <span>Message *</span>
                    <textarea
                      required
                      rows={5}
                      maxLength={5000}
                      value={fbMessage}
                      onChange={(e) => setFbMessage(e.target.value)}
                      placeholder="Write your feedback, suggestion, or issue details..."
                      className="w-full rounded-2xl border border-sidebar-border bg-sidebar p-3.5 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
                    />
                  </label>

                  {/* Optional Attachments */}
                  <div className="mt-4 rounded-2xl border border-sidebar-border bg-sidebar p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-sidebar-fg-strong">Attachments (Optional)</p>
                        <p className="text-[11px] text-sidebar-fg">
                          Screenshots, PDFs, or logs · Up to {MAX_FILES} files, 10 MB total.
                        </p>
                      </div>
                      <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar-accent/55 px-3.5 text-xs font-semibold text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary">
                        <Paperclip className="size-3.5" aria-hidden />
                        <span>Add File</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*,.pdf,.txt,.log,.doc,.docx,.zip"
                          onChange={handlePickFiles}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {attachments.length > 0 && (
                      <ul className="mt-3 divide-y divide-sidebar-border rounded-xl border border-sidebar-border bg-sidebar-accent/35">
                        {attachments.map((file, idx) => (
                          <li
                            key={`${file.name}-${file.size}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <span className="min-w-0 flex-1 truncate font-medium text-sidebar-fg-strong">
                              {file.name}{" "}
                              <span className="font-normal text-sidebar-fg">({formatBytes(file.size)})</span>
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${file.name}`}
                              onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                              className="shrink-0 rounded-md p-1 text-sidebar-fg hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {fbError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
                    >
                      {fbError}
                    </div>
                  )}

                  {sentNotice && (
                    <div
                      role="status"
                      className="mt-4 flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-xs font-medium text-success"
                    >
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                      <span>{sentNotice}</span>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg shadow-md shadow-primary/25 transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {sending ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Send className="size-4" aria-hidden />
                      )}
                      <span>{sending ? "Sending to Gmail…" : "Send Feedback"}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
                {/* Hero summary banner */}
                <section className="rounded-3xl border border-success/25 bg-success-soft/55 p-5 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success text-white">
                      <Lock className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-semibold text-sidebar-fg-strong sm:text-lg">
                        Built for Total Privacy — Zero Login, Zero Database
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-sidebar-fg">
                        Every utility in {appName} works without registration, cookies for ad profiling, or server
                        databases. Your documents, audio tracks, images, calculations, and multiplayer conversations are
                        processed directly in your browser and stay under your control.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-success">
                        <span className="inline-flex items-center gap-1 rounded-full bg-sidebar px-3 py-1">
                          <CheckCircle2 className="size-3.5" aria-hidden /> No sign-up required
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-sidebar px-3 py-1">
                          <CheckCircle2 className="size-3.5" aria-hidden /> No database storage
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-sidebar px-3 py-1">
                          <CheckCircle2 className="size-3.5" aria-hidden /> Local browser processing
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-sidebar px-3 py-1">
                          <CheckCircle2 className="size-3.5" aria-hidden /> No ad trackers
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Privacy & safety pillars */}
                <section>
                  <h3 className="mb-3 text-sm font-semibold tracking-wider text-sidebar-label uppercase">
                    Privacy &amp; Concern Commitments
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {PILLARS.map(({ icon: Icon, title, body }) => (
                      <article
                        key={title}
                        className="flex flex-col gap-2.5 rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-4"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                            <Icon className="size-4.5" aria-hidden />
                          </span>
                          <h4 className="text-sm font-semibold text-sidebar-fg-strong">{title}</h4>
                        </div>
                        <p className="text-xs leading-relaxed text-sidebar-fg sm:text-[13px]">{body}</p>
                      </article>
                    ))}
                  </div>
                </section>

                {/* FAQ & troubleshooting */}
                <section>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wider text-sidebar-label uppercase">
                    <HelpCircle className="size-4 text-primary" aria-hidden />
                    Common Questions &amp; Quick Help
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {QUICK_FAQS.map((item) => (
                      <div
                        key={item.q}
                        className="rounded-2xl border border-sidebar-border bg-sidebar p-4 shadow-xs"
                      >
                        <p className="text-sm font-semibold text-sidebar-fg-strong">{item.q}</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-sidebar-fg sm:text-[13px]">{item.a}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>

          {/* Footer */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-sidebar-border bg-sidebar px-4 py-3 sm:px-8 sm:py-4">
            <p className="text-xs text-sidebar-fg">
              Press <kbd className="rounded border border-sidebar-border bg-sidebar-accent px-1.5 py-0.5 font-mono text-[11px]">Esc</kbd> or click Close anytime to return to your workspace.
            </p>
            <Dialog.Close className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-fg shadow-md shadow-primary/25 transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary/40">
              Got it, continue
            </Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
