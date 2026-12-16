import { NextResponse } from "next/server";
import { inspectOtherVideoUrl, inspectYouTubeVideo, type VideoSourceKind } from "@/lib/video-extract";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { url?: unknown; source?: unknown };
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const source: VideoSourceKind = body.source === "youtube" ? "youtube" : "other";

    if (!url) {
      return NextResponse.json({ error: "Please paste a video URL." }, { status: 400 });
    }

    const result =
      source === "youtube" ? await inspectYouTubeVideo(url) : await inspectOtherVideoUrl(url);

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not inspect this video URL.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
