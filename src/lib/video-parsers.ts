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

export const KNOWN_INVIDIOUS_HOSTS = [
  "https://yt.chocolatemoo53.com",
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de",
];

export const KNOWN_PIPED_HOSTS = [
  "https://api.piped.private.coffee",
  "https://pipedapi.ducks.party",
  "https://pipedapi.kavin.rocks",
];

export function positiveSize(n: unknown): number | undefined {
  const num = Number(n);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export function qualityRank(label: string): number {
  const m = /(\d{3,4})p/i.exec(label);
  return m ? Number(m[1]) : 0;
}

export function containerFromMime(mime?: string): string {
  if (!mime) return "mp4";
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base.includes("webm")) return "webm";
  if (base.includes("audio/mp4") || base.includes("m4a")) return "m4a";
  if (base.includes("mpeg") || base.includes("mp3")) return "mp3";
  if (base.includes("quicktime")) return "mov";
  return "mp4";
}

export function sortQualities(list: VideoQualityOption[]): VideoQualityOption[] {
  return [...list].sort((a, b) => {
    const aMux = a.hasVideo && a.hasAudio ? 2 : a.hasVideo ? 1 : 0;
    const bMux = b.hasVideo && b.hasAudio ? 2 : b.hasVideo ? 1 : 0;
    if (aMux !== bMux) return bMux - aMux;
    const rankDiff = qualityRank(b.qualityLabel) - qualityRank(a.qualityLabel);
    if (rankDiff !== 0) return rankDiff;
    return (b.bitrate ?? 0) - (a.bitrate ?? 0);
  });
}

export function deduplicateQualities(items: VideoQualityOption[]): VideoQualityOption[] {
  const seen = new Set<string>();
  const out: VideoQualityOption[] = [];
  for (const q of items) {
    const key = `${q.qualityLabel}-${q.container}-${q.hasVideo}-${q.hasAudio}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return sortQualities(out);
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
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

export interface InvidiousFormat {
  itag?: string | number;
  url?: string;
  type?: string;
  qualityLabel?: string;
  bitrate?: string | number;
  fps?: number;
  clen?: string | number;
}

export interface InvidiousPayload {
  title?: string;
  author?: string;
  lengthSeconds?: number;
  videoThumbnails?: { url?: string }[];
  formatStreams?: InvidiousFormat[];
  adaptiveFormats?: InvidiousFormat[];
}

export function parseInvidiousPayload(data: InvidiousPayload): Partial<VideoInspectResult> {
  const qualities: VideoQualityOption[] = [];

  for (const fmt of data.formatStreams ?? []) {
    if (!fmt.url) continue;
    const container = containerFromMime(fmt.type);
    qualities.push({
      id: `inv-mux-${fmt.itag ?? qualities.length}`,
      itag: fmt.itag ? Number(fmt.itag) : undefined,
      url: fmt.url,
      qualityLabel: fmt.qualityLabel || "360p",
      container,
      mimeType: (fmt.type || "video/mp4").split(";")[0],
      hasVideo: true,
      hasAudio: true,
      fps: fmt.fps,
      bitrate: positiveSize(fmt.bitrate),
      contentLength: positiveSize(fmt.clen),
    });
  }

  for (const fmt of data.adaptiveFormats ?? []) {
    if (!fmt.url) continue;
    const mime = (fmt.type || "").split(";")[0].toLowerCase();
    const isAudio = mime.startsWith("audio/");
    const isVideo = mime.startsWith("video/");
    if (!isAudio && !isVideo) continue;

    const container = containerFromMime(mime);
    const bitrate = positiveSize(fmt.bitrate);
    qualities.push({
      id: `inv-${fmt.itag ?? qualities.length}`,
      itag: fmt.itag ? Number(fmt.itag) : undefined,
      url: fmt.url,
      qualityLabel: isAudio
        ? `Audio (${bitrate ? Math.round(bitrate / 1000) : 128} kbps)`
        : fmt.qualityLabel || "Video",
      container,
      mimeType: mime || "video/mp4",
      hasVideo: isVideo,
      hasAudio: isAudio,
      fps: fmt.fps,
      bitrate,
      contentLength: positiveSize(fmt.clen),
    });
  }

  return {
    title: data.title,
    author: data.author,
    durationSec: data.lengthSeconds,
    thumbnail: data.videoThumbnails?.[0]?.url,
    qualities: deduplicateQualities(qualities),
  };
}

export interface PipedStreamItem {
  url?: string;
  format?: string;
  quality?: string;
  mimeType?: string;
  videoOnly?: boolean;
  bitrate?: number;
  fps?: number;
  contentLength?: number;
}

export interface PipedPayload {
  title?: string;
  uploader?: string;
  thumbnailUrl?: string;
  duration?: number;
  videoStreams?: PipedStreamItem[];
  audioStreams?: PipedStreamItem[];
}

export function parsePipedPayload(data: PipedPayload): Partial<VideoInspectResult> {
  const qualities: VideoQualityOption[] = [];

  for (const s of data.videoStreams ?? []) {
    if (!s.url) continue;
    const qUpper = (s.quality || "").toUpperCase();
    if (qUpper.includes("LBRY") || s.format === "HLS") continue;
    const container = containerFromMime(s.mimeType || s.format);
    qualities.push({
      id: `piped-v-${qualities.length}`,
      url: s.url,
      qualityLabel: s.quality || "Video",
      container,
      mimeType: (s.mimeType || `video/${container}`).split(";")[0],
      hasVideo: true,
      hasAudio: !s.videoOnly,
      fps: s.fps,
      bitrate: positiveSize(s.bitrate),
      contentLength: positiveSize(s.contentLength),
    });
  }

  for (const a of data.audioStreams ?? []) {
    if (!a.url) continue;
    const container = containerFromMime(a.mimeType || a.format);
    const kbps = a.bitrate ? Math.round(a.bitrate / 1000) : 128;
    qualities.push({
      id: `piped-a-${qualities.length}`,
      url: a.url,
      qualityLabel: `Audio (${kbps} kbps)`,
      container,
      mimeType: (a.mimeType || "audio/mp4").split(";")[0],
      hasVideo: false,
      hasAudio: true,
      bitrate: positiveSize(a.bitrate),
      contentLength: positiveSize(a.contentLength),
    });
  }

  return {
    title: data.title,
    author: data.uploader,
    thumbnail: data.thumbnailUrl,
    durationSec: data.duration,
    qualities: deduplicateQualities(qualities),
  };
}
