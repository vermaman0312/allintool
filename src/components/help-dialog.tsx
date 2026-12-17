"use client";

import { Dialog } from "radix-ui";
import {
  CheckCircle2,
  DatabaseZap,
  FileCheck2,
  Gamepad2,
  Globe,
  HelpCircle,
  Lock,
  Mic,
  ShieldCheck,
  UserX,
  X,
} from "lucide-react";
import { appName } from "@/lib/nav-data";
import { cn } from "@/lib/utils";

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
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-[70] flex h-[90dvh] w-[90vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-sidebar-border bg-sidebar font-sans text-sidebar-fg-strong shadow-2xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          )}
        >
          {/* Top bar */}
          <header className="relative flex shrink-0 items-center justify-between gap-4 border-b border-sidebar-border bg-app-canvas px-4 py-4 sm:px-8 sm:py-5">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-md shadow-primary/25">
                <ShieldCheck className="size-6" aria-hidden />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="truncate text-lg font-semibold text-sidebar-fg-strong sm:text-2xl">
                  Help, Privacy &amp; Your Data Safety
                </Dialog.Title>
                <Dialog.Description className="truncate text-xs text-sidebar-fg sm:text-sm">
                  {appName} · 100% no login, no database tracking, privacy-first workspace
                </Dialog.Description>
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
