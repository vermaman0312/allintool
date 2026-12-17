"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  CreditCard,
  ExternalLink,
  Heart,
  Info,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  buildPayPalDonateUrl,
  buildPayPalMeUrl,
  getPayPalConfig,
} from "@/lib/paypal";
import { cn } from "@/lib/utils";

const CURRENCIES = [
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "CAD", symbol: "CA$", label: "CAD (CA$)" },
  { code: "AUD", symbol: "A$", label: "AUD (A$)" },
] as const;

const PRESET_AMOUNTS = [
  { amount: 3, tag: "Coffee" },
  { amount: 5, tag: "Boost" },
  { amount: 10, tag: "Supporter" },
  { amount: 25, tag: "Sponsor" },
  { amount: 50, tag: "Hero" },
] as const;

declare global {
  interface Window {
    paypal?: {
      Buttons?: (opts: {
        style?: Record<string, string>;
        createOrder: (
          _data: unknown,
          actions: {
            order: {
              create: (payload: {
                purchase_units: Array<{
                  description: string;
                  amount: { currency_code: string; value: string };
                }>;
              }) => Promise<string>;
            };
          },
        ) => Promise<string>;
        onApprove: (
          _data: unknown,
          actions: { order: { capture: () => Promise<unknown> } },
        ) => Promise<void>;
        onError?: (err: unknown) => void;
      }) => { render: (el: HTMLElement) => Promise<void>; close?: () => Promise<void> };
    };
  }
}

export function DonateScreen() {
  const config = useMemo(() => getPayPalConfig(), []);
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]["code"]>("USD");
  const [selectedPreset, setSelectedPreset] = useState<number | "custom">(5);
  const [customAmount, setCustomAmount] = useState("15");
  const [note, setNote] = useState("");
  const [donatedNotice, setDonatedNotice] = useState<string | null>(null);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const sdkContainerRef = useRef<HTMLDivElement>(null);

  const symbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? "$";
  const numericAmount =
    selectedPreset === "custom" ? Number.parseFloat(customAmount) || 0 : selectedPreset;
  const validAmount = Number.isFinite(numericAmount) && numericAmount >= 1 ? numericAmount : 0;

  const donateUrl = config.businessEmail
    ? buildPayPalDonateUrl({
        businessEmail: config.businessEmail,
        amount: validAmount || 5,
        currency,
        note,
      })
    : null;

  const paypalMeUrl = config.paypalMeHandle
    ? buildPayPalMeUrl({
        handle: config.paypalMeHandle,
        amount: validAmount || 5,
        currency,
      })
    : null;

  // Optional embedded PayPal Smart Buttons when NEXT_PUBLIC_PAYPAL_CLIENT_ID is configured
  useEffect(() => {
    if (!config.clientId || !validAmount) return;
    let cancelled = false;
    const container = sdkContainerRef.current;
    if (!container) return;

    const scriptId = `paypal-sdk-${currency}`;
    let instance: { close?: () => Promise<void> } | null = null;

    const mountButtons = () => {
      if (cancelled || !container || !window.paypal?.Buttons) return;
      container.innerHTML = "";
      const buttons = window.paypal.Buttons({
        style: { layout: "vertical", shape: "pill", label: "donate" },
        createOrder: (_data, actions) =>
          actions.order.create({
            purchase_units: [
              {
                description: note.trim()
                  ? `Support All In Tools — ${note.trim()}`.slice(0, 127)
                  : "Support All In Tools",
                amount: {
                  currency_code: currency,
                  value: validAmount.toFixed(2),
                },
              },
            ],
          }),
        onApprove: async (_data, actions) => {
          await actions.order.capture();
          if (!cancelled) {
            setDonatedNotice(
              `Thank you for your ${symbol}${validAmount.toFixed(2)} ${currency} support!`,
            );
          }
        },
        onError: () => {
          if (!cancelled) {
            setSdkError("PayPal checkout could not be initialized. You can use the direct PayPal link below.");
          }
        },
      });
      instance = buttons;
      void buttons.render(container).catch(() => {
        if (!cancelled) {
          setSdkError("Unable to render embedded PayPal button.");
        }
      });
    };

    if (window.paypal?.Buttons && document.getElementById(scriptId)) {
      mountButtons();
    } else {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
      const script = document.createElement("script");
      script.id = scriptId;
      script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(config.clientId)}&currency=${currency}&intent=capture`;
      script.async = true;
      script.onload = () => mountButtons();
      script.onerror = () => {
        if (!cancelled) {
          setSdkError("Could not load PayPal SDK script right now.");
        }
      };
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
      void instance?.close?.().catch(() => {});
    };
  }, [config.clientId, currency, note, symbol, validAmount]);

  const openPayPal = (url: string, label: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
    setDonatedNotice(
      `Opened ${label} in a new tab for ${symbol}${validAmount.toFixed(2)} ${currency}. Thank you for supporting ${config.recipientName}!`,
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sidebar-fg hover:text-sidebar-fg-strong"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to Tools
        </Link>
      </div>

      {/* Hero banner */}
      <section className="relative overflow-hidden rounded-3xl border border-sidebar-border bg-app-canvas px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-lg shadow-primary/25">
              <Heart className="size-7" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                Support Independent Development
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-sidebar-fg-strong sm:text-3xl">
                Donate via PayPal
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-sidebar-fg sm:text-base">
                Every tool, game, PDF editor, and audio mixer here is 100% free with no login, no ads, and no
                paywalls. Your contribution helps cover hosting and build new features.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-success/30 bg-success-soft px-3.5 py-1.5 text-xs font-semibold text-success">
            <Lock className="size-3.5" aria-hidden />
            Secured by PayPal
          </span>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
        {/* Left: Donation selector & PayPal checkout */}
        <section className="flex flex-col gap-5 rounded-3xl border border-sidebar-border bg-sidebar p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-sidebar-fg-strong sm:text-lg">
                Choose your donation amount
              </h3>
              <p className="text-xs text-sidebar-fg">Pay easily with your PayPal balance or Debit/Credit Card.</p>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-sidebar-fg">
              <span>Currency</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as (typeof CURRENCIES)[number]["code"])}
                className="h-9 rounded-xl border border-sidebar-border bg-sidebar-accent/70 px-3 text-xs font-semibold text-sidebar-fg-strong outline-none focus:border-primary"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Preset amounts */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {PRESET_AMOUNTS.map(({ amount, tag }) => {
              const active = selectedPreset === amount;
              return (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setSelectedPreset(amount)}
                  className={cn(
                    "flex flex-col items-start rounded-2xl border-2 px-4 py-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    active
                      ? "border-primary bg-primary-soft text-primary shadow-sm"
                      : "border-sidebar-border bg-sidebar-accent/45 text-sidebar-fg-strong hover:border-primary/45",
                  )}
                >
                  <span className="text-lg font-semibold tabular-nums">
                    {symbol}
                    {amount}
                  </span>
                  <span className={cn("text-[11px]", active ? "text-primary/90" : "text-sidebar-fg")}>
                    {tag}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedPreset("custom")}
              className={cn(
                "flex flex-col items-start rounded-2xl border-2 px-4 py-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                selectedPreset === "custom"
                  ? "border-primary bg-primary-soft text-primary shadow-sm"
                  : "border-sidebar-border bg-sidebar-accent/45 text-sidebar-fg-strong hover:border-primary/45",
              )}
            >
              <span className="text-lg font-semibold">Custom</span>
              <span
                className={cn(
                  "text-[11px]",
                  selectedPreset === "custom" ? "text-primary/90" : "text-sidebar-fg",
                )}
              >
                Any amount
              </span>
            </button>
          </div>

          {selectedPreset === "custom" && (
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
              <span>Enter custom amount ({currency})</span>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-4 text-sm font-semibold text-sidebar-fg">
                  {symbol}
                </span>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="15"
                  className="h-11 w-full rounded-xl border border-sidebar-border bg-sidebar-accent/60 pr-4 pl-10 text-sm font-semibold text-sidebar-fg-strong outline-none focus:border-primary"
                />
              </div>
            </label>
          )}

          {/* Optional note */}
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-sidebar-fg-strong">
            <span>Optional message or favorite tool</span>
            <input
              type="text"
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Love Name Sudoku & Lofi Mix!"
              className="h-11 w-full rounded-xl border border-sidebar-border bg-sidebar-accent/55 px-4 text-sm font-normal text-sidebar-fg-strong outline-none placeholder:text-sidebar-label focus:border-primary"
            />
          </label>

          {/* PayPal checkout actions */}
          {!config.isConfigured ? (
            <div className="rounded-2xl border border-warn/35 bg-warn-soft/55 p-4 text-xs text-sidebar-fg-strong">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                <div className="space-y-1.5">
                  <p className="font-semibold">Connect your PayPal account to receive donations</p>
                  <p className="leading-relaxed text-sidebar-fg">
                    Add <code className="rounded bg-sidebar px-1.5 py-0.5 font-mono">NEXT_PUBLIC_PAYPAL_EMAIL</code> or{" "}
                    <code className="rounded bg-sidebar px-1.5 py-0.5 font-mono">NEXT_PUBLIC_PAYPAL_ME</code> to{" "}
                    <code className="rounded bg-sidebar px-1.5 py-0.5 font-mono">.env.local</code> (or Vercel Environment
                    Variables), or set <code className="rounded bg-sidebar px-1.5 py-0.5 font-mono">FALLBACK_PAYPAL_EMAIL</code>{" "}
                    in <code className="rounded bg-sidebar px-1.5 py-0.5 font-mono">src/lib/paypal.ts</code>.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {config.clientId && validAmount > 0 && (
                <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/35 p-3">
                  <div ref={sdkContainerRef} />
                  {sdkError && <p className="mt-2 text-xs text-danger">{sdkError}</p>}
                </div>
              )}

              {donateUrl && (
                <button
                  type="button"
                  disabled={validAmount < 1}
                  onClick={() => openPayPal(donateUrl, "PayPal Checkout")}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0070ba] px-6 text-sm font-semibold text-white shadow-md shadow-[#0070ba]/25 transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#0070ba]/50 disabled:pointer-events-none disabled:opacity-45 sm:text-base"
                >
                  <CreditCard className="size-4.5" aria-hidden />
                  <span>
                    Donate {validAmount > 0 ? `${symbol}${validAmount.toFixed(2)} ` : ""}with PayPal
                  </span>
                  <ExternalLink className="size-4" aria-hidden />
                </button>
              )}

              {paypalMeUrl && (
                <button
                  type="button"
                  disabled={validAmount < 1}
                  onClick={() => openPayPal(paypalMeUrl, "PayPal.Me")}
                  className={cn(
                    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-45",
                    donateUrl
                      ? "border-2 border-sidebar-border bg-sidebar text-sidebar-fg-strong hover:border-primary hover:text-primary"
                      : "bg-[#0070ba] text-white shadow-md shadow-[#0070ba]/25 hover:opacity-90",
                  )}
                >
                  <Coffee className="size-4" aria-hidden />
                  <span>
                    Quick Pay via PayPal.Me ({symbol}
                    {validAmount > 0 ? validAmount.toFixed(2) : "5.00"})
                  </span>
                  <ExternalLink className="size-3.5" aria-hidden />
                </button>
              )}

              {validAmount < 1 && (
                <p className="text-xs text-danger">Enter at least {symbol}1.00 to continue to PayPal.</p>
              )}
            </div>
          )}

          {donatedNotice && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-success/30 bg-success-soft/60 px-4 py-3 text-xs text-sidebar-fg-strong">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              <span>{donatedNotice}</span>
            </div>
          )}
        </section>

        {/* Right: PayPal QR Code & Transparency */}
        <aside className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-sidebar-border bg-sidebar p-5 text-center sm:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
              <QrCode className="size-4 text-[#0070ba]" aria-hidden />
              <span>Scan to Donate via PayPal</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-sidebar-border bg-[#f5f7fa] p-2 shadow-sm">
              <Image
                src="/paypal-qr.jpg"
                alt="PayPal donation QR code"
                width={208}
                height={208}
                priority
                className="h-48 w-48 rounded-xl object-contain sm:h-52 sm:w-52"
              />
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-sidebar-fg">
              Open the PayPal app on your phone and scan this QR code to send a donation directly to{" "}
              <strong className="font-semibold text-sidebar-fg-strong">{config.recipientName}</strong>.
            </p>
          </div>

          <div className="flex flex-col gap-4 rounded-3xl border border-sidebar-border bg-sidebar p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Sparkles className="size-4.5" aria-hidden />
              </span>
              <h3 className="text-base font-semibold text-sidebar-fg-strong">Why support {config.recipientName}?</h3>
            </div>

            <ul className="space-y-3 text-xs leading-relaxed text-sidebar-fg sm:text-[13px]">
              <li className="flex items-start gap-2.5 rounded-2xl bg-sidebar-accent/45 p-3.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <div>
                  <p className="font-semibold text-sidebar-fg-strong">100% Free, Ad-Free Forever</p>
                  <p className="mt-0.5">
                    No pop-up ads, no account walls, and no usage limits on PDF, Image, Audio, or Multiplayer games.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5 rounded-2xl bg-sidebar-accent/45 p-3.5">
                <Lock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div>
                  <p className="font-semibold text-sidebar-fg-strong">Handled Safely by PayPal</p>
                  <p className="mt-0.5">
                    Payments process directly on PayPal&apos;s official encrypted checkout. Supporters can pay using a
                    PayPal account or Credit/Debit Card, and we never touch card details.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5 rounded-2xl bg-sidebar-accent/45 p-3.5">
                <Heart className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                <div>
                  <p className="font-semibold text-sidebar-fg-strong">Helps Keep Servers &amp; Relay Running</p>
                  <p className="mt-0.5">
                    Donations directly support hosting, domain renewals, and continuous improvements across tools.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
