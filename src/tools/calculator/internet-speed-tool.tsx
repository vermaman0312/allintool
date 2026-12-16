"use client";

import { useState } from "react";
import { Play, Wifi } from "lucide-react";
import { Button, Notice, Panel, ProgressBar, ToolHeader } from "../shared/ui";

interface SpeedResult {
  downloadMbps: number;
  downloadMBps: number;
  latencyMs: number;
  source: string;
}

export function InternetSpeedTool() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Ready to test");
  const [result, setResult] = useState<SpeedResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runTest() {
    setRunning(true);
    setError(null);
    setProgress(0.08);
    setStatus("Measuring latency…");

    try {
      // 1. Latency probes (cache-busted).
      let source = "Cloudflare CDN";
      const pings: number[] = [];
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        try {
          const r = await fetch(`https://speed.cloudflare.com/__down?bytes=0&t=${Date.now()}-${i}`, {
            cache: "no-store",
          });
          if (!r.ok) throw new Error("CDN probe failed");
          await r.arrayBuffer();
        } catch {
          source = "Local server";
          await fetch(`/favicon.ico?t=${Date.now()}-${i}`, { cache: "no-store" });
        }
        pings.push(performance.now() - t0);
      }
      const latencyMs = Math.round(Math.min(...pings));
      setProgress(0.28);

      // 2. Download throughput probes.
      setStatus("Measuring download speed…");
      const sizes = source === "Cloudflare CDN" ? [1_500_000, 4_000_000] : [469_105, 469_105];
      let totalBytes = 0;
      let totalMs = 0;

      for (let i = 0; i < sizes.length; i++) {
        const url =
          source === "Cloudflare CDN"
            ? `https://speed.cloudflare.com/__down?bytes=${sizes[i]}&t=${Date.now()}-${i}`
            : `/pdfjs/wasm/quickjs-eval.wasm?t=${Date.now()}-${i}`;
        const t0 = performance.now();
        const res = await fetch(url, { cache: "no-store" });
        const buf = await res.arrayBuffer();
        const elapsed = Math.max(1, performance.now() - t0);
        totalBytes += buf.byteLength;
        totalMs += elapsed;
        setProgress(0.35 + ((i + 1) / sizes.length) * 0.65);
      }

      const bitsPerSec = (totalBytes * 8) / (totalMs / 1000);
      const downloadMbps = bitsPerSec / 1_000_000;
      const downloadMBps = totalBytes / 1_000_000 / (totalMs / 1000);

      setResult({ downloadMbps, downloadMBps, latencyMs, source });
      setStatus("Test complete");
    } catch {
      setError("Could not complete speed test. Check your internet connection and try again.");
      setStatus("Failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Wifi}
        tone="calculator"
        title="Internet Speed"
        description="Measure your live download speed and latency directly from your browser."
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-sidebar-fg-strong">Connection benchmark</h3>
            <p className="text-sm text-sidebar-fg">{status}</p>
          </div>
          <Button size="lg" loading={running} onClick={() => void runTest()}>
            <Play className="size-4" aria-hidden />
            {running ? "Testing…" : result ? "Test again" : "Start Speed Test"}
          </Button>
        </div>

        {running && <ProgressBar label={status} value={progress} />}
        {error && <Notice tone="danger">{error}</Notice>}

        {result && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
              <p className="text-xs text-sidebar-fg">Download speed</p>
              <p className="mt-1 text-3xl font-semibold text-primary tabular-nums">
                {result.downloadMbps.toFixed(1)} <span className="text-base font-medium">Mbps</span>
              </p>
            </div>
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
              <p className="text-xs text-sidebar-fg">Throughput</p>
              <p className="mt-1 text-3xl font-semibold text-sidebar-fg-strong tabular-nums">
                {result.downloadMBps.toFixed(2)} <span className="text-base font-medium">MB/s</span>
              </p>
            </div>
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
              <p className="text-xs text-sidebar-fg">Latency (ping)</p>
              <p className="mt-1 text-3xl font-semibold text-sidebar-fg-strong tabular-nums">
                {result.latencyMs} <span className="text-base font-medium">ms</span>
              </p>
              <p className="mt-1 text-[11px] text-sidebar-label">Endpoint: {result.source}</p>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
