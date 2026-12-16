"use client";

import { useRef, useState } from "react";
import { Check, Download, ExternalLink, Film, Headphones, LoaderCircle, Search, Video, X } from "lucide-react";
import { inspectYouTubeInBrowser } from "@/lib/video-client";
import {
  deduplicateQualities,
  type VideoInspectResult,
  type VideoQualityOption,
  type VideoSourceKind,
} from "@/lib/video-parsers";
import { toolInputClass } from "@/tools/shared/copy-button";
import { downloadBlob } from "@/tools/shared/download";
import { formatBytes, safeFileName } from "@/tools/shared/files";
import { Button, Notice, Panel, ProgressBar, ToolHeader } from "@/tools/shared/ui";

type RowProgress = {
  status: "downloading" | "done" | "direct" | "error";
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
  directUrl?: string;
  error?: string;
};

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VideoDownloaderTool() {
  const [source, setSource] = useState<VideoSourceKind>("youtube");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VideoInspectResult | null>(null);
  const [downloads, setDownloads] = useState<Record<string, RowProgress>>({});

  const abortsRef = useRef<Record<string, AbortController>>({});

  const inspectUrl = async (targetUrl: string, targetSource: VideoSourceKind) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError("Please paste a video URL first.");
      return;
    }

    setError(null);
    setLoading(true);
    setResult(null);
    setDownloads({});

    // Abort any old downloads from previous video
    for (const ac of Object.values(abortsRef.current)) ac.abort();
    abortsRef.current = {};

    try {
      if (targetSource === "youtube") {
        // Race/run both server API and direct CORS browser endpoints in parallel:
        // on cloud IPs YouTube often blocks server datacenter IPs, while browser residential IPs succeed cleanly.
        const serverReq = fetch("/api/video/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: clean, source: "youtube" }),
        }).then(async (r) => {
          const d = (await r.json()) as VideoInspectResult & { error?: string };
          if (!r.ok || !d.qualities?.length) throw new Error(d.error || "Server inspect empty");
          return d;
        });

        const [serverRes, browserRes] = await Promise.allSettled([
          serverReq,
          inspectYouTubeInBrowser(clean),
        ]);

        const srv = serverRes.status === "fulfilled" ? serverRes.value : null;
        const brw = browserRes.status === "fulfilled" ? browserRes.value : null;
        const base = srv ?? brw;

        if (!base || (!srv?.qualities?.length && !brw?.qualities?.length)) {
          const msg =
            serverRes.status === "rejected" && serverRes.reason instanceof Error
              ? serverRes.reason.message
              : "No downloadable qualities were found for this YouTube video.";
          throw new Error(msg);
        }

        const combined = deduplicateQualities([
          ...(srv?.qualities ?? []),
          ...(brw?.qualities ?? []),
        ]);
        setResult({
          ...base,
          qualities: combined,
        });
        return;
      }

      const res = await fetch("/api/video/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: clean, source: targetSource }),
      });
      const data = (await res.json()) as VideoInspectResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not fetch video qualities.");
      }
      if (!data.qualities?.length) {
        throw new Error("No downloadable qualities were found for this link.");
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect video URL.");
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").trim();
    if (!pasted) return;
    setUrl(pasted);
    if (/^https?:\/\//i.test(pasted)) {
      e.preventDefault();
      void inspectUrl(pasted, source);
    }
  };

  const handleSourceChange = (nextSource: VideoSourceKind) => {
    setSource(nextSource);
    setError(null);
    if (url.trim() && /^https?:\/\//i.test(url.trim())) {
      void inspectUrl(url, nextSource);
    }
  };

  const cancelDownload = (id: string) => {
    abortsRef.current[id]?.abort();
    delete abortsRef.current[id];
    setDownloads((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const startDownload = async (q: VideoQualityOption) => {
    if (!result) return;
    if (downloads[q.id]?.status === "downloading") return;

    const controller = new AbortController();
    abortsRef.current[q.id] = controller;

    setDownloads((prev) => ({
      ...prev,
      [q.id]: {
        status: "downloading",
        loadedBytes: 0,
        totalBytes: q.contentLength ?? 0,
        speedBps: 0,
      },
    }));

    try {
      const params = new URLSearchParams({
        source: result.source,
        ext: q.container,
        title: `${result.title}-${q.qualityLabel}`,
      });

      if (q.url) {
        params.set("url", q.url);
      } else if (result.source === "youtube" && result.videoId && q.itag) {
        params.set("videoId", result.videoId);
        params.set("itag", String(q.itag));
        if (q.client) params.set("client", q.client);
      } else {
        throw new Error("Download link unavailable for this option.");
      }

      // For CORS-enabled direct URLs (e.g. Piped), stream straight from the browser first
      // so large files don't hit serverless proxy timeouts; fall back to /api/video/download on CORS rejection.
      let res: Response | null = null;
      if (q.url) {
        try {
          const direct = await fetch(q.url, { signal: controller.signal });
          if (direct.ok && direct.body) res = direct;
        } catch (err) {
          if ((err as { name?: string })?.name === "AbortError") throw err;
        }
      }
      if (!res) {
        res = await fetch(`/api/video/download?${params.toString()}`, {
          signal: controller.signal,
        });
      }

      if (!res.ok || !res.body) {
        if (q.url) {
          // Server proxy was blocked by upstream cloud-IP rules (e.g. HTTP 403 on Vercel);
          // hand off the signed stream directly to the user's own browser IP.
          const a = document.createElement("a");
          a.href = q.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.download = `${safeFileName(`${result.title}-${q.qualityLabel}`, "video")}.${q.container}`;
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          a.remove();

          setDownloads((prev) => ({
            ...prev,
            [q.id]: {
              status: "direct",
              loadedBytes: 0,
              totalBytes: q.contentLength ?? 0,
              speedBps: 0,
              directUrl: q.url,
            },
          }));
          return;
        }
        const msg = await res.text().catch(() => "");
        throw new Error(msg || `Download failed (HTTP ${res.status}).`);
      }

      const headerLen = Number(res.headers.get("content-length"));
      const totalBytes = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : q.contentLength ?? 0;

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;
      const startedAt = performance.now();
      let lastUiUpdate = 0;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loadedBytes += value.length;
        }
        const now = performance.now();
        if (now - lastUiUpdate >= 80) {
          lastUiUpdate = now;
          const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
          setDownloads((prev) => ({
            ...prev,
            [q.id]: {
              status: "downloading",
              loadedBytes,
              totalBytes,
              speedBps: loadedBytes / elapsedSec,
            },
          }));
        }
      }

      const blob = new Blob(chunks as BlobPart[], { type: q.mimeType || "application/octet-stream" });
      const fileStem = safeFileName(`${result.title}-${q.qualityLabel}`, "video");
      downloadBlob(blob, `${fileStem}.${q.container}`);

      setDownloads((prev) => ({
        ...prev,
        [q.id]: {
          status: "done",
          loadedBytes,
          totalBytes: loadedBytes,
          speedBps: 0,
        },
      }));
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setDownloads((prev) => ({
        ...prev,
        [q.id]: {
          status: "error",
          loadedBytes: 0,
          totalBytes: q.contentLength ?? 0,
          speedBps: 0,
          error: err instanceof Error ? err.message : "Download failed.",
        },
      }));
    } finally {
      delete abortsRef.current[q.id];
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Download}
        tone="video"
        title="Video Downloader"
        description="Select YouTube or Other, paste any video link, and download your preferred quality with live progress."
        privacyNote={null}
      />

      {/* Source selector + Paste URL bar */}
      <Panel className="flex flex-col gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void inspectUrl(url, source);
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong sm:w-44">
            Source
            <select
              aria-label="Video source"
              value={source}
              onChange={(e) => handleSourceChange(e.target.value as VideoSourceKind)}
              className={toolInputClass}
            >
              <option value="youtube">YouTube</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Video URL
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onPaste={handlePaste}
              placeholder={
                source === "youtube"
                  ? "Paste YouTube link (e.g. https://www.youtube.com/watch?v=...)"
                  : "Paste direct video URL or webpage link (https://...)"
              }
              className={toolInputClass}
            />
          </label>

          <Button type="submit" size="lg" loading={loading} className="h-11 px-6">
            {!loading && <Search className="size-4" aria-hidden />}
            {loading ? "Fetching..." : "Get Qualities"}
          </Button>
        </form>

        <p className="text-xs text-sidebar-fg">
          Tip: Paste any link directly into the box and available qualities will load automatically.
        </p>
      </Panel>

      {loading && (
        <Panel className="flex items-center justify-center gap-3 py-10 text-sm text-sidebar-fg">
          <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
          Inspecting video qualities…
        </Panel>
      )}

      {error && <Notice tone="danger">{error}</Notice>}

      {result && (
        <div className="flex flex-col gap-4">
          {/* Video Metadata Card */}
          <Panel className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {result.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element -- external video thumbnail preview
              <img
                src={result.thumbnail}
                alt={result.title}
                className="h-28 w-48 shrink-0 rounded-2xl border border-sidebar-border object-cover"
              />
            ) : (
              <div className="flex h-28 w-48 shrink-0 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent text-sidebar-fg">
                <Film className="size-8" aria-hidden />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary uppercase">
                  {result.source === "youtube" ? "YouTube" : "Other"}
                </span>
                {result.durationSec ? (
                  <span className="rounded-full bg-sidebar-accent px-2.5 py-0.5 text-[11px] font-medium text-sidebar-fg-strong tabular-nums">
                    {formatDuration(result.durationSec)}
                  </span>
                ) : null}
                <span className="rounded-full bg-sidebar-accent px-2.5 py-0.5 text-[11px] font-medium text-sidebar-fg">
                  {result.qualities.length} {result.qualities.length === 1 ? "quality" : "qualities"} found
                </span>
              </div>
              <h3 className="mt-2 truncate text-lg font-semibold text-sidebar-fg-strong">{result.title}</h3>
              {result.author && <p className="mt-0.5 truncate text-sm text-sidebar-fg">{result.author}</p>}
            </div>
          </Panel>

          {/* All Qualities List + Per-Row Download & Live Progress */}
          <Panel className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-sidebar-fg-strong">Available Qualities</h3>

            <div className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-sidebar-accent/40">
              {result.qualities.map((q) => {
                const prog = downloads[q.id];
                const isDownloading = prog?.status === "downloading";
                const isDone = prog?.status === "done" || prog?.status === "direct";
                const fraction =
                  prog && prog.totalBytes > 0
                    ? Math.min(1, prog.loadedBytes / prog.totalBytes)
                    : null;

                return (
                  <div key={q.id} className="flex flex-col gap-3 px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sidebar text-sidebar-fg-strong ring-1 ring-sidebar-border">
                          {q.hasVideo ? <Video className="size-4" aria-hidden /> : <Headphones className="size-4" aria-hidden />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-sidebar-fg-strong">{q.qualityLabel}</span>
                            <span className="rounded-full bg-sidebar px-2 py-0.5 text-[11px] font-semibold uppercase text-sidebar-fg ring-1 ring-sidebar-border">
                              {q.container}
                            </span>
                            {q.hasVideo && q.hasAudio ? (
                              <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                                Video + Audio
                              </span>
                            ) : q.hasVideo ? (
                              <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[11px] font-medium text-sidebar-fg">
                                Video only
                              </span>
                            ) : (
                              <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                                Audio only
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-sidebar-fg">
                            {q.fps ? `${q.fps} FPS · ` : ""}
                            {q.contentLength ? formatBytes(q.contentLength) : "Stream size unknown"}
                            {q.bitrate ? ` · ${Math.round(q.bitrate / 1000)} kbps` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isDownloading ? (
                          <Button variant="outline" size="sm" onClick={() => cancelDownload(q.id)}>
                            <X className="size-3.5" aria-hidden />
                            Cancel
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant={isDone ? "soft" : "primary"}
                            onClick={() => void startDownload(q)}
                          >
                            {isDone ? <Check className="size-3.5" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
                            {isDone ? "Download again" : "Download"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {prog && prog.status === "downloading" && (
                      <ProgressBar
                        value={fraction}
                        label={`Downloading ${q.qualityLabel} (${q.container.toUpperCase()})`}
                        detail={
                          prog.totalBytes > 0
                            ? `${formatBytes(prog.loadedBytes)} / ${formatBytes(prog.totalBytes)}${
                                prog.speedBps > 0 ? ` · ${formatBytes(prog.speedBps)}/s` : ""
                              }`
                            : `${formatBytes(prog.loadedBytes)} downloaded`
                        }
                      />
                    )}

                    {prog && prog.status === "done" && (
                      <Notice tone="success">
                        Downloaded {q.qualityLabel} ({formatBytes(prog.loadedBytes)}).
                      </Notice>
                    )}

                    {prog && prog.status === "direct" && prog.directUrl && (
                      <Notice tone="success">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Direct download opened from your browser for {q.qualityLabel} ({q.container.toUpperCase()}). If blocked or opening as preview, save from the video tab or click:
                          </span>
                          <a
                            href={prog.directUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={`${safeFileName(`${result.title}-${q.qualityLabel}`, "video")}.${q.container}`}
                            className="inline-flex items-center gap-1 font-semibold underline"
                          >
                            <ExternalLink className="size-3.5" aria-hidden />
                            Save File
                          </a>
                        </div>
                      </Notice>
                    )}

                    {prog && prog.status === "error" && (
                      <Notice tone="danger">{prog.error || "Download failed."}</Notice>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
