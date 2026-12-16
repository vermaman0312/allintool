import { Innertube, Platform } from "youtubei.js";
import {
  containerFromMime,
  deduplicateQualities,
  extractYouTubeVideoId,
  KNOWN_INVIDIOUS_HOSTS,
  KNOWN_PIPED_HOSTS,
  parseInvidiousPayload,
  parsePipedPayload,
  positiveSize,
  sortQualities,
  type InvidiousPayload,
  type PipedPayload,
  type VideoInspectResult,
  type VideoQualityOption,
  type VideoSourceKind,
} from "./video-parsers";

export type { VideoInspectResult, VideoQualityOption, VideoSourceKind };

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    return true;
  }
  return false;
}

async function discoverInvidiousHosts(): Promise<string[]> {
  const hosts = new Set<string>(KNOWN_INVIDIOUS_HOSTS);
  try {
    const res = await fetch("https://api.invidious.io/instances.json", {
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const list = (await res.json()) as [string, { api?: boolean; type?: string }][];
      for (const [domain, meta] of list) {
        if (meta?.api === true && meta?.type === "https") {
          hosts.add(`https://${domain}`);
        }
      }
    }
  } catch {
    // static fallbacks
  }
  return [...hosts].slice(0, 5);
}

async function fetchFromInvidiousParallel(videoId: string): Promise<Partial<VideoInspectResult> | null> {
  const hosts = await discoverInvidiousHosts();
  try {
    return await Promise.any(
      hosts.map(async (base) => {
        const res = await fetch(`${base}/api/v1/videos/${videoId}`, {
          headers: { "User-Agent": BROWSER_UA },
          signal: AbortSignal.timeout(3800),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = parseInvidiousPayload((await res.json()) as InvidiousPayload);
        if (!parsed.qualities?.length) throw new Error("Empty formats");
        return parsed;
      }),
    );
  } catch {
    return null;
  }
}

async function fetchFromPipedParallel(videoId: string): Promise<Partial<VideoInspectResult> | null> {
  try {
    return await Promise.any(
      KNOWN_PIPED_HOSTS.map(async (base) => {
        const res = await fetch(`${base}/streams/${videoId}`, {
          headers: { "User-Agent": BROWSER_UA },
          signal: AbortSignal.timeout(3800),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = parsePipedPayload((await res.json()) as PipedPayload);
        if (!parsed.qualities?.length) throw new Error("Empty formats");
        return parsed;
      }),
    );
  } catch {
    return null;
  }
}

export async function inspectYouTubeVideo(rawUrl: string): Promise<VideoInspectResult> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new Error("Invalid YouTube URL. Paste a youtube.com/watch?v=... or youtu.be/... link.");
  }

  let title: string | undefined;
  let author: string | undefined;
  let thumbnail: string | undefined;
  let durationSec: number | undefined;
  const rawQualities: VideoQualityOption[] = [];

  // 1. Direct Innertube (works cleanly on unblocked/local networks)
  try {
    ensureEvalShim();
    const yt = await Innertube.create({ generate_session_locally: true });
    const [iosResult, tvResult] = await Promise.allSettled([
      yt.getBasicInfo(videoId, { client: "IOS" }),
      yt.getBasicInfo(videoId, { client: "TV_SIMPLY" }),
    ]);

    const iosInfo = iosResult.status === "fulfilled" ? iosResult.value : null;
    const tvInfo = tvResult.status === "fulfilled" ? tvResult.value : null;
    const primary = iosInfo ?? tvInfo;

    if (primary) {
      title = primary.basic_info.title || undefined;
      author = primary.basic_info.author || primary.basic_info.channel?.name || undefined;
      durationSec = primary.basic_info.duration || undefined;
      const thumbs = primary.basic_info.thumbnail;
      thumbnail = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[0]?.url : undefined;
    }

    if (tvInfo) {
      for (const fmt of tvInfo.streaming_data?.formats ?? []) {
        const container = containerFromMime(fmt.mime_type);
        rawQualities.push({
          id: `yt-${fmt.itag}-TV_SIMPLY`,
          itag: fmt.itag,
          client: "TV_SIMPLY",
          qualityLabel: fmt.quality_label || `${fmt.height ?? 360}p`,
          container,
          mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
          hasVideo: Boolean(fmt.has_video),
          hasAudio: Boolean(fmt.has_audio),
          fps: fmt.fps,
          bitrate: fmt.bitrate,
          contentLength: positiveSize(fmt.content_length),
        });
      }
    }

    if (iosInfo) {
      const iosAll = [
        ...(iosInfo.streaming_data?.formats ?? []),
        ...(iosInfo.streaming_data?.adaptive_formats ?? []),
      ];
      for (const fmt of iosAll) {
        if (!fmt.url) continue;
        const container = containerFromMime(fmt.mime_type);
        const isAudioOnly = Boolean(fmt.has_audio && !fmt.has_video);
        rawQualities.push({
          id: `yt-${fmt.itag}-IOS`,
          itag: fmt.itag,
          client: "IOS",
          qualityLabel: isAudioOnly
            ? `Audio (${Math.round((fmt.bitrate ?? 128000) / 1000)} kbps)`
            : fmt.quality_label || (fmt.height ? `${fmt.height}p` : "Video"),
          container,
          mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
          hasVideo: Boolean(fmt.has_video),
          hasAudio: Boolean(fmt.has_audio),
          fps: fmt.fps,
          bitrate: fmt.bitrate,
          contentLength: positiveSize(fmt.content_length),
        });
      }
    }
  } catch {
    // Fall back to Invidious / Piped
  }

  // 2. Fast parallel Invidious + Piped fallback
  if (rawQualities.length === 0) {
    const [invRes, pipedRes] = await Promise.allSettled([
      fetchFromInvidiousParallel(videoId),
      fetchFromPipedParallel(videoId),
    ]);
    const inv = invRes.status === "fulfilled" ? invRes.value : null;
    const piped = pipedRes.status === "fulfilled" ? pipedRes.value : null;

    for (const src of [piped, inv]) {
      if (!src) continue;
      title ||= src.title;
      author ||= src.author;
      thumbnail ||= src.thumbnail;
      durationSec ||= src.durationSec;
      if (src.qualities) rawQualities.push(...src.qualities);
    }
  }

  // 3. oEmbed metadata enrichment
  if (!title || !thumbnail) {
    try {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
        { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(3000) },
      );
      if (oe.ok) {
        const meta = (await oe.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
        title ||= meta.title;
        author ||= meta.author_name;
        thumbnail ||= meta.thumbnail_url;
      }
    } catch {
      // ignore
    }
  }

  const qualities = deduplicateQualities(rawQualities);
  if (qualities.length === 0) {
    throw new Error(
      "Could not extract YouTube streams from server (cloud IP rate-limited).",
    );
  }

  return {
    source: "youtube",
    videoId,
    title: title || `YouTube Video (${videoId})`,
    author,
    thumbnail: thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSec,
    qualities,
  };
}

export async function resolveYouTubeStreamUrl(
  videoId: string,
  itag: number,
  client: "IOS" | "TV_SIMPLY",
): Promise<{ url: string; mimeType: string; title: string; contentLength?: number }> {
  try {
    ensureEvalShim();
    const yt = await Innertube.create({ generate_session_locally: true });
    const info = await yt.getBasicInfo(videoId, { client });
    const all = [
      ...(info.streaming_data?.formats ?? []),
      ...(info.streaming_data?.adaptive_formats ?? []),
    ];
    const fmt = all.find((f) => f.itag === itag);
    if (fmt) {
      const url = fmt.url || (await fmt.decipher(yt.session.player));
      if (url) {
        return {
          url,
          mimeType: (fmt.mime_type || "video/mp4").split(";")[0],
          title: info.basic_info.title || `video-${videoId}`,
          contentLength: positiveSize(fmt.content_length),
        };
      }
    }
  } catch {
    // Fall back to Invidious
  }

  const inv = await fetchFromInvidiousParallel(videoId);
  const match = inv?.qualities?.find((q) => q.itag === itag) ?? inv?.qualities?.[0];
  if (match?.url) {
    return {
      url: match.url,
      mimeType: match.mimeType,
      title: inv?.title || `video-${videoId}`,
      contentLength: match.contentLength,
    };
  }

  throw new Error("Could not resolve video stream URL.");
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

async function tryPlatformSpecificOther(parsed: URL): Promise<VideoInspectResult | null> {
  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /\/(\d{5,12})/.exec(parsed.pathname);
    if (m) {
      try {
        const res = await fetch(`https://player.vimeo.com/video/${m[1]}/config`, {
          headers: { "User-Agent": BROWSER_UA, Referer: "https://vimeo.com/" },
          signal: AbortSignal.timeout(5500),
        });
        if (res.ok) {
          const cfg = (await res.json()) as {
            video?: { title?: string; duration?: number; owner?: { name?: string }; thumbs?: Record<string, string> };
            request?: { files?: { progressive?: { url?: string; quality?: string; mime?: string; fps?: number }[] } };
          };
          const prog = cfg.request?.files?.progressive ?? [];
          if (prog.length > 0) {
            const qualities: VideoQualityOption[] = prog
              .filter((p) => p.url)
              .map((p, i) => ({
                id: `vimeo-${i}`,
                url: p.url!,
                qualityLabel: p.quality || "MP4",
                container: containerFromMime(p.mime),
                mimeType: p.mime || "video/mp4",
                hasVideo: true,
                hasAudio: true,
                fps: p.fps,
              }));
            return {
              source: "other",
              title: cfg.video?.title || "Vimeo Video",
              author: cfg.video?.owner?.name,
              durationSec: cfg.video?.duration,
              thumbnail: cfg.video?.thumbs?.["640"] || cfg.video?.thumbs?.base,
              qualities: sortQualities(qualities),
            };
          }
        }
      } catch {
        // Fall through
      }
    }
  }

  if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
    const m = /\/status\/(\d+)/.exec(parsed.pathname);
    if (m) {
      try {
        const res = await fetch(`https://api.vxtwitter.com/Twitter/status/${m[1]}`, {
          headers: { "User-Agent": BROWSER_UA },
          signal: AbortSignal.timeout(5500),
        });
        if (res.ok) {
          const tw = (await res.json()) as {
            text?: string;
            user_name?: string;
            media_extended?: { type?: string; url?: string; thumbnail_url?: string }[];
          };
          const videos = (tw.media_extended ?? []).filter((item) => item.url && item.type === "video");
          if (videos.length > 0) {
            return {
              source: "other",
              title: tw.text?.slice(0, 80) || "X / Twitter Video",
              author: tw.user_name,
              thumbnail: videos[0]?.thumbnail_url,
              qualities: videos.map((v, idx) => ({
                id: `tw-${idx}`,
                url: v.url!,
                qualityLabel: guessQualityLabel(v.url!),
                container: "mp4",
                mimeType: "video/mp4",
                hasVideo: true,
                hasAudio: true,
              })),
            };
          }
        }
      } catch {
        // Fall through
      }
    }
  }

  if (host === "reddit.com" || host === "old.reddit.com" || host === "v.redd.it") {
    try {
      const jsonUrl = `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}.json`;
      const res = await fetch(jsonUrl, {
        headers: { "User-Agent": BROWSER_UA },
        signal: AbortSignal.timeout(5500),
      });
      if (res.ok) {
        const arr = (await res.json()) as {
          data?: {
            children?: {
              data?: {
                title?: string;
                author?: string;
                thumbnail?: string;
                secure_media?: { reddit_video?: { fallback_url?: string; height?: number; duration?: number } };
              };
            }[];
          };
        }[];
        const post = arr?.[0]?.data?.children?.[0]?.data;
        const rv = post?.secure_media?.reddit_video;
        if (rv?.fallback_url) {
          return {
            source: "other",
            title: post?.title || "Reddit Video",
            author: post?.author,
            durationSec: rv.duration,
            thumbnail: post?.thumbnail?.startsWith("http") ? post.thumbnail : undefined,
            qualities: [
              {
                id: "reddit-0",
                url: rv.fallback_url,
                qualityLabel: rv.height ? `${rv.height}p` : "MP4",
                container: "mp4",
                mimeType: "video/mp4",
                hasVideo: true,
                hasAudio: false,
              },
            ],
          };
        }
      }
    } catch {
      // Fall through
    }
  }

  return null;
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

  const uaHeaders = { "User-Agent": BROWSER_UA };

  let isDirectMedia = /\.(mp4|webm|mov|m4v|ogv|mp3|m4a|wav|ogg|aac|flac|opus)(\?|$)/i.test(parsed.pathname);
  let directContentType = "";
  let directLength: number | undefined;

  try {
    const head = await fetch(parsed.toString(), {
      method: "HEAD",
      headers: uaHeaders,
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
    });
    directContentType = head.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
    directLength = positiveSize(head.headers.get("content-length"));
    if (directContentType.startsWith("video/") || directContentType.startsWith("audio/")) {
      isDirectMedia = true;
    }
  } catch {
    // Fall back below
  }

  if (isDirectMedia) {
    const isAudioOnly =
      directContentType.startsWith("audio/") ||
      /\.(mp3|m4a|wav|ogg|aac|flac|opus)(\?|$)/i.test(parsed.pathname);
    const ext = containerFromMime(directContentType || parsed.pathname);
    const filenameTitle = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "media").replace(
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
          qualityLabel: isAudioOnly ? `Audio (${ext.toUpperCase()})` : guessQualityLabel(parsed.toString()),
          container: ext,
          mimeType: directContentType || (isAudioOnly ? `audio/${ext}` : `video/${ext}`),
          hasVideo: !isAudioOnly,
          hasAudio: true,
          contentLength: directLength,
        },
      ],
    };
  }

  const platformRes = await tryPlatformSpecificOther(parsed);
  if (platformRes && platformRes.qualities.length > 0) return platformRes;

  const res = await fetch(parsed.toString(), {
    headers: uaHeaders,
    redirect: "follow",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Could not fetch URL (HTTP ${res.status}).`);
  }

  const ct = res.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
  if (ct.startsWith("video/") || ct.startsWith("audio/")) {
    const isAudioOnly = ct.startsWith("audio/");
    const ext = containerFromMime(ct);
    return {
      source: "other",
      title: parsed.hostname,
      qualities: [
        {
          id: "direct-0",
          url: res.url || parsed.toString(),
          qualityLabel: isAudioOnly ? `Audio (${ext.toUpperCase()})` : guessQualityLabel(parsed.toString()),
          container: ext,
          mimeType: ct,
          hasVideo: !isAudioOnly,
          hasAudio: true,
          contentLength: positiveSize(res.headers.get("content-length")),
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

  const qualities: VideoQualityOption[] = [];
  let idx = 0;
  for (const candidate of candidates) {
    let size: number | undefined;
    let mime = "video/mp4";
    try {
      const h = await fetch(candidate, {
        method: "HEAD",
        headers: uaHeaders,
        redirect: "follow",
        signal: AbortSignal.timeout(3500),
      });
      const hct = h.headers.get("content-type")?.split(";")[0].toLowerCase();
      // Skip embedded HTML player pages (not direct media streams)
      if (hct && hct.startsWith("text/")) continue;
      size = positiveSize(h.headers.get("content-length"));
      if (hct?.startsWith("video/")) mime = hct;
    } catch {
      // Optional probe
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

  if (qualities.length === 0) {
    throw new Error("No downloadable video streams were found at that URL.");
  }

  return {
    source: "other",
    title: titleMatch?.[1]?.trim() || parsed.hostname,
    author: parsed.hostname,
    thumbnail: thumbMatch?.[1] ? normalizeCandidateUrl(thumbMatch[1], parsed.toString()) ?? undefined : undefined,
    qualities: sortQualities(qualities),
  };
}
