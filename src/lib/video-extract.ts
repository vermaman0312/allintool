import { Innertube, Platform } from "youtubei.js";

export type VideoSourceKind = "youtube" | "other";

export interface VideoQualityOption {
  id: string;
  itag?: number;
  url?: string;
  client?: "IOS" | "TV_SIMPLY";
  qualityLabel: string;
  container: string;
  mimeType: string;
  hasVideo: boolean;
  hasAudio: boolean;
  fps?: number;
  bitrate?: number;
  contentLength?: number;
}

export interface VideoInspectResult {
  source: VideoSourceKind;
  title: string;
  author?: string;
  thumbnail?: string;
  durationSec?: number;
  videoId?: string;
  qualities: VideoQualityOption[];
}

// Configure Innertube JS player evaluator for signature deciphering when needed.
let evalConfigured = false;
function ensureEvalShim() {
  if (evalConfigured) return;
  evalConfigured = true;
  Platform.shim.eval = async (data, env) => {
    const properties: string[] = [];
    if (env.n) properties.push(`n: exportedVars.nFunction(${JSON.stringify(env.n)})`);
    if (env.sig) properties.push(`sig: exportedVars.sigFunction(${JSON.stringify(env.sig)})`);
    const code = `${data.output}\nreturn { ${properties.join(", ")} }`;
    return new Function(code)() as Record<string, unknown>;
  };
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") {
        const id = parts[1];
        return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    const trimmed = rawUrl.trim();
    return /^[A-Za-z0-9_-]{11}$/.test(trimmed) ? trimmed : null;
  }
}

export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "0.0.0.0" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  // Private IPv4 ranges
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

function qualityRank(label: string): number {
  const m = /(\d{3,4})p/i.exec(label);
  return m ? Number(m[1]) : 0;
}

function containerFromMime(mime?: string): string {
  if (!mime) return "mp4";
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base.includes("webm")) return "webm";
  if (base.includes("audio/mp4")) return "m4a";
  if (base.includes("mpeg")) return "mp3";
  if (base.includes("quicktime")) return "mov";
  return "mp4";
}

export async function inspectYouTubeVideo(rawUrl: string): Promise<VideoInspectResult> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new Error("Invalid YouTube URL. Paste a youtube.com/watch?v=... or youtu.be/... link.");
  }

  ensureEvalShim();
  const yt = await Innertube.create({ generate_session_locally: true });

  const [iosResult, tvResult] = await Promise.allSettled([
    yt.getBasicInfo(videoId, { client: "IOS" }),
    yt.getBasicInfo(videoId, { client: "TV_SIMPLY" }),
  ]);

  const iosInfo = iosResult.status === "fulfilled" ? iosResult.value : null;
  const tvInfo = tvResult.status === "fulfilled" ? tvResult.value : null;
  const primary = iosInfo ?? tvInfo;
  if (!primary) {
    const errReason = iosResult.status === "rejected" ? iosResult.reason : null;
    throw new Error(
      errReason instanceof Error ? errReason.message : "Could not load video details from YouTube.",
    );
  }

  const qualities: VideoQualityOption[] = [];
  const seen = new Set<string>();

  // First include muxed Video+Audio formats from TV_SIMPLY (e.g. 360p MP4 with audio).
  if (tvInfo) {
    for (const fmt of tvInfo.streaming_data?.formats ?? []) {
      const container = containerFromMime(fmt.mime_type);
      const label = fmt.quality_label || `${fmt.height ?? 360}p`;
      const key = `mux-${fmt.itag}-${label}-${container}`;
      if (seen.has(key)) continue;
      seen.add(key);
      qualities.push({
        id: `yt-${fmt.itag}-TV_SIMPLY`,
        itag: fmt.itag,
        client: "TV_SIMPLY",
        qualityLabel: label,
        container,
        mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
        hasVideo: Boolean(fmt.has_video),
        hasAudio: Boolean(fmt.has_audio),
        fps: fmt.fps,
        bitrate: fmt.bitrate,
        contentLength: fmt.content_length ? Number(fmt.content_length) : undefined,
      });
    }
  }

  // Include all HD/4K adaptive formats + M4A audio from IOS (direct URL streams).
  if (iosInfo) {
    const iosAll = [
      ...(iosInfo.streaming_data?.formats ?? []),
      ...(iosInfo.streaming_data?.adaptive_formats ?? []),
    ];
    for (const fmt of iosAll) {
      if (!fmt.url) continue;
      const container = containerFromMime(fmt.mime_type);
      const isAudioOnly = Boolean(fmt.has_audio && !fmt.has_video);
      const label = isAudioOnly
        ? `Audio (${Math.round((fmt.bitrate ?? 128000) / 1000)} kbps)`
        : fmt.quality_label || (fmt.height ? `${fmt.height}p` : "Video");

      // Deduplicate same resolution + container + mux status, keeping highest bitrate / mp4 first
      const dedupeKey = `${label}-${container}-${Boolean(fmt.has_video)}-${Boolean(fmt.has_audio)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      qualities.push({
        id: `yt-${fmt.itag}-IOS`,
        itag: fmt.itag,
        client: "IOS",
        qualityLabel: label,
        container,
        mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
        hasVideo: Boolean(fmt.has_video),
        hasAudio: Boolean(fmt.has_audio),
        fps: fmt.fps,
        bitrate: fmt.bitrate,
        contentLength: fmt.content_length ? Number(fmt.content_length) : undefined,
      });
    }
  }

  // Sort: Muxed Video+Audio first -> Video resolutions high to low -> Audio-only last
  qualities.sort((a, b) => {
    const aMux = a.hasVideo && a.hasAudio ? 2 : a.hasVideo ? 1 : 0;
    const bMux = b.hasVideo && b.hasAudio ? 2 : b.hasVideo ? 1 : 0;
    if (aMux !== bMux) return bMux - aMux;
    const rankDiff = qualityRank(b.qualityLabel) - qualityRank(a.qualityLabel);
    if (rankDiff !== 0) return rankDiff;
    return (b.bitrate ?? 0) - (a.bitrate ?? 0);
  });

  const thumbs = primary.basic_info.thumbnail;
  const bestThumb = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[0]?.url : undefined;

  return {
    source: "youtube",
    videoId,
    title: primary.basic_info.title || `YouTube Video (${videoId})`,
    author: primary.basic_info.author || primary.basic_info.channel?.name,
    thumbnail: bestThumb,
    durationSec: primary.basic_info.duration,
    qualities,
  };
}

export async function resolveYouTubeStreamUrl(
  videoId: string,
  itag: number,
  client: "IOS" | "TV_SIMPLY",
): Promise<{ url: string; mimeType: string; title: string; contentLength?: number }> {
  ensureEvalShim();
  const yt = await Innertube.create({ generate_session_locally: true });
  const info = await yt.getBasicInfo(videoId, { client });
  const all = [
    ...(info.streaming_data?.formats ?? []),
    ...(info.streaming_data?.adaptive_formats ?? []),
  ];
  const fmt = all.find((f) => f.itag === itag) ?? all[0];
  if (!fmt) throw new Error("Selected video quality is no longer available.");

  const url = fmt.url || (await fmt.decipher(yt.session.player));
  if (!url) throw new Error("Could not resolve video stream URL.");

  return {
    url,
    mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
    title: info.basic_info.title || `video-${videoId}`,
    contentLength: fmt.content_length ? Number(fmt.content_length) : undefined,
  };
}

function guessQualityLabel(rawUrl: string): string {
  const m = /\b(2160p|1440p|1080p|720p|480p|360p|240p|144p|hd|sd|high|low)\b/i.exec(rawUrl);
  return m ? m[1].toUpperCase() : "Original";
}

function normalizeCandidateUrl(raw: string, baseUrl: string): string | null {
  try {
    const cleaned = raw.replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&amp;/g, "&").trim();
    const resolved = new URL(cleaned, baseUrl);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return null;
    if (isBlockedHost(resolved.hostname)) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export async function inspectOtherVideoUrl(rawUrl: string): Promise<VideoInspectResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Enter a valid http:// or https:// video URL.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error("Local or private network URLs are not allowed.");
  }

  const uaHeaders = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };

  // Probe HEAD first to detect direct video files immediately
  let isDirectMedia = /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(parsed.pathname);
  let directContentType = "";
  let directLength: number | undefined;

  try {
    const head = await fetch(parsed.toString(), { method: "HEAD", headers: uaHeaders, redirect: "follow" });
    directContentType = head.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
    const cl = head.headers.get("content-length");
    if (cl && Number.isFinite(Number(cl))) directLength = Number(cl);
    if (directContentType.startsWith("video/")) isDirectMedia = true;
  } catch {
    // Fall back to GET below
  }

  if (isDirectMedia) {
    const ext = containerFromMime(directContentType || parsed.pathname);
    const filenameTitle = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "video").replace(
      /\.[a-z0-9]+$/i,
      "",
    );
    return {
      source: "other",
      title: filenameTitle || parsed.hostname,
      author: parsed.hostname,
      qualities: [
        {
          id: "direct-0",
          url: parsed.toString(),
          qualityLabel: guessQualityLabel(parsed.toString()),
          container: ext,
          mimeType: directContentType || `video/${ext}`,
          hasVideo: true,
          hasAudio: true,
          contentLength: directLength,
        },
      ],
    };
  }

  // Otherwise fetch webpage HTML and extract embedded/OG video sources
  const res = await fetch(parsed.toString(), { headers: uaHeaders, redirect: "follow" });
  if (!res.ok) {
    throw new Error(`Could not fetch URL (HTTP ${res.status}).`);
  }

  const ct = res.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
  if (ct.startsWith("video/")) {
    const cl = res.headers.get("content-length");
    const ext = containerFromMime(ct);
    return {
      source: "other",
      title: parsed.hostname,
      qualities: [
        {
          id: "direct-0",
          url: res.url || parsed.toString(),
          qualityLabel: guessQualityLabel(parsed.toString()),
          container: ext,
          mimeType: ct,
          hasVideo: true,
          hasAudio: true,
          contentLength: cl ? Number(cl) : undefined,
        },
      ],
    };
  }

  const html = (await res.text()).slice(0, 1_500_000);
  const titleMatch =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<title[^>]*>([^<]+)<\/title>/i.exec(html);
  const thumbMatch = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html);

  const candidates = new Set<string>();
  const patterns = [
    /<meta[^>]+(?:property|name)=["'](?:og:video(?::url|:secure_url)?|twitter:player:stream)["'][^>]+content=["']([^"']+)["']/gi,
    /<(?:video|source)[^>]+src=["']([^"']+)["']/gi,
    /"contentUrl"\s*:\s*"([^"]+)"/gi,
    /(https?:\\?\/\\?\/[^"'\s<>\\]+\.(?:mp4|webm|mov|m4v)(?:\?[^"'\s<>]*)?)/gi,
  ];

  for (const regex of patterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null) {
      const normalized = normalizeCandidateUrl(m[1], parsed.toString());
      if (normalized) candidates.add(normalized);
      if (candidates.size >= 16) break;
    }
  }

  if (candidates.size === 0) {
    throw new Error("No downloadable video streams were found at that URL.");
  }

  const qualities: VideoQualityOption[] = [];
  let idx = 0;
  for (const candidate of candidates) {
    let size: number | undefined;
    let mime = "video/mp4";
    try {
      const h = await fetch(candidate, { method: "HEAD", headers: uaHeaders, redirect: "follow" });
      const cl = h.headers.get("content-length");
      const hct = h.headers.get("content-type")?.split(";")[0];
      if (cl && Number.isFinite(Number(cl))) size = Number(cl);
      if (hct?.startsWith("video/")) mime = hct;
    } catch {
      // Optional metadata probe
    }
    const container = containerFromMime(mime || candidate);
    qualities.push({
      id: `other-${idx++}`,
      url: candidate,
      qualityLabel: guessQualityLabel(candidate),
      container,
      mimeType: mime,
      hasVideo: true,
      hasAudio: true,
      contentLength: size,
    });
  }

  qualities.sort((a, b) => qualityRank(b.qualityLabel) - qualityRank(a.qualityLabel));

  return {
    source: "other",
    title: titleMatch?.[1]?.trim() || parsed.hostname,
    author: parsed.hostname,
    thumbnail: thumbMatch?.[1] ? normalizeCandidateUrl(thumbMatch[1], parsed.toString()) ?? undefined : undefined,
    qualities,
  };
}
