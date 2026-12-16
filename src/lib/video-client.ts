import {
  deduplicateQualities,
  extractYouTubeVideoId,
  KNOWN_INVIDIOUS_HOSTS,
  KNOWN_PIPED_HOSTS,
  parseInvidiousPayload,
  parsePipedPayload,
  type InvidiousPayload,
  type PipedPayload,
  type VideoInspectResult,
  type VideoQualityOption,
} from "./video-parsers";

async function discoverBrowserInvidious(): Promise<string[]> {
  const hosts = new Set<string>(KNOWN_INVIDIOUS_HOSTS);
  try {
    const res = await fetch("https://api.invidious.io/instances.json", {
      signal: AbortSignal.timeout(3000),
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

/**
 * Queries CORS-enabled public YouTube extraction endpoints directly from the
 * user's browser so requests originate from their residential IP rather than
 * Vercel's datacenter IP.
 */
export async function inspectYouTubeInBrowser(rawUrl: string): Promise<VideoInspectResult | null> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) return null;

  const invHosts = await discoverBrowserInvidious();

  const invPromises = invHosts.map(async (base): Promise<Partial<VideoInspectResult>> => {
    const res = await fetch(`${base}/api/v1/videos/${videoId}`, {
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parseInvidiousPayload((await res.json()) as InvidiousPayload);
    if (!parsed.qualities?.length) throw new Error("Empty formats");
    return parsed;
  });

  const pipedPromises = KNOWN_PIPED_HOSTS.map(async (base): Promise<Partial<VideoInspectResult>> => {
    const res = await fetch(`${base}/streams/${videoId}`, {
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parsePipedPayload((await res.json()) as PipedPayload);
    if (!parsed.qualities?.length) throw new Error("Empty formats");
    return parsed;
  });

  const [invBest, pipedBest] = await Promise.allSettled([
    Promise.any(invPromises),
    Promise.any(pipedPromises),
  ]);

  const inv = invBest.status === "fulfilled" ? invBest.value : null;
  const piped = pipedBest.status === "fulfilled" ? pipedBest.value : null;

  const merged: VideoQualityOption[] = [];
  if (piped?.qualities) merged.push(...piped.qualities);
  if (inv?.qualities) merged.push(...inv.qualities);

  const qualities = deduplicateQualities(merged);
  if (!qualities.length) return null;

  return {
    source: "youtube",
    videoId,
    title: piped?.title || inv?.title || `YouTube Video (${videoId})`,
    author: piped?.author || inv?.author,
    thumbnail:
      piped?.thumbnail || inv?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSec: piped?.durationSec || inv?.durationSec,
    qualities,
  };
}
