import { inspectYouTubeInBrowser } from "@/lib/video-client";
import { deduplicateQualities, type VideoInspectResult, type VideoSourceKind } from "@/lib/video-parsers";
import { decodeAudioFile } from "./audio-wav";

export async function inspectMediaUrl(
  rawUrl: string,
  source: VideoSourceKind,
): Promise<VideoInspectResult> {
  const clean = rawUrl.trim();
  if (!clean) throw new Error("Please paste a valid URL.");

  if (source === "youtube") {
    const serverReq = fetch("/api/video/inspect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: clean, source: "youtube" }),
    }).then(async (r) => {
      const d = (await r.json()) as VideoInspectResult & { error?: string };
      if (!r.ok || !d.qualities?.length) throw new Error(d.error || "Inspect failed");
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
          : "No downloadable streams were found for this link.";
      throw new Error(msg);
    }

    return {
      ...base,
      qualities: deduplicateQualities([...(srv?.qualities ?? []), ...(brw?.qualities ?? [])]),
    };
  }

  const res = await fetch("/api/video/inspect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: clean, source: "other" }),
  });
  const data = (await res.json()) as VideoInspectResult & { error?: string };
  if (!res.ok || !data.qualities?.length) {
    throw new Error(data.error || "No downloadable streams were found for this link.");
  }
  return data;
}

/**
 * Fetches an audio or video stream from a URL (preferring CORS direct fetch,
 * falling back to /api/video/download proxy) and decodes it to an AudioBuffer.
 */
export async function loadAudioBufferFromUrl(
  rawUrl: string,
  source: VideoSourceKind,
  onStatus?: (msg: string) => void,
): Promise<{ buffer: AudioBuffer; title: string }> {
  onStatus?.("Inspecting URL...");
  const info = await inspectMediaUrl(rawUrl, source);

  // Prefer audio-only or muxed audio+video stream to keep transfer light
  const candidate =
    info.qualities.find((q) => !q.hasVideo && q.hasAudio && q.url) ||
    info.qualities.find((q) => q.hasAudio && q.url) ||
    info.qualities[0];

  if (!candidate) {
    throw new Error("No audio stream found at that URL.");
  }

  onStatus?.(`Downloading ${candidate.qualityLabel}...`);
  let res: Response | null = null;

  if (candidate.url) {
    try {
      const direct = await fetch(candidate.url);
      if (direct.ok) res = direct;
    } catch {
      // Fall back to proxy
    }
  }

  if (!res) {
    const params = new URLSearchParams({
      source: info.source,
      ext: candidate.container,
      title: info.title,
    });
    if (candidate.url) params.set("url", candidate.url);
    else if (info.videoId && candidate.itag) {
      params.set("videoId", info.videoId);
      params.set("itag", String(candidate.itag));
      if (candidate.client) params.set("client", candidate.client);
    }
    const proxyRes = await fetch(`/api/video/download?${params.toString()}`);
    if (proxyRes.ok) res = proxyRes;
  }

  if (!res) {
    throw new Error(
      "Could not fetch audio bytes directly (blocked by remote host CORS or cloud IP). Try downloading the file locally and uploading it.",
    );
  }

  const blob = await res.blob();
  onStatus?.("Decoding audio track...");
  const buffer = await decodeAudioFile(blob);
  return { buffer, title: info.title || "audio" };
}
