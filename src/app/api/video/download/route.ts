import { connection } from "next/server";
import { isBlockedHost, resolveYouTubeStreamUrl } from "@/lib/video-extract";

function safeFilename(raw: string, ext: string): string {
  const clean = raw
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return `${clean || "video"}.${ext}`;
}

export async function GET(req: Request) {
  await connection();
  try {
    const { searchParams } = new URL(req.url);
    const source = searchParams.get("source");
    const ext = (searchParams.get("ext") || "mp4").replace(/[^a-z0-9]/gi, "").slice(0, 6) || "mp4";
    const title = searchParams.get("title") || "video";

    let targetUrl: string;
    let mimeType = `video/${ext === "m4a" ? "mp4" : ext}`;

    if (source === "youtube") {
      const videoId = searchParams.get("videoId") || "";
      const itag = Number(searchParams.get("itag"));
      const client = searchParams.get("client") === "TV_SIMPLY" ? "TV_SIMPLY" : "IOS";
      if (!videoId || !Number.isFinite(itag)) {
        return new Response("Missing videoId or itag.", { status: 400 });
      }
      const resolved = await resolveYouTubeStreamUrl(videoId, itag, client);
      targetUrl = resolved.url;
      mimeType = resolved.mimeType || mimeType;
    } else if (source === "other") {
      const rawUrl = searchParams.get("url") || "";
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return new Response("Invalid download URL.", { status: 400 });
      }
      if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || isBlockedHost(parsed.hostname)) {
        return new Response("Blocked download host.", { status: 403 });
      }
      targetUrl = parsed.toString();
    } else {
      return new Response("Unsupported source.", { status: 400 });
    }

    const upstream = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      redirect: "follow",
    });

    if (!upstream.ok || !upstream.body) {
      return new Response(`Upstream stream failed (HTTP ${upstream.status}).`, { status: 502 });
    }

    const headers = new Headers();
    headers.set("Content-Type", upstream.headers.get("content-type") || mimeType);
    const cl = upstream.headers.get("content-length");
    if (cl) headers.set("Content-Length", cl);
    headers.set("Content-Disposition", `attachment; filename="${safeFilename(title, ext)}"`);
    headers.set("Cache-Control", "no-store");

    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Download failed.";
    return new Response(msg, { status: 500 });
  }
}
