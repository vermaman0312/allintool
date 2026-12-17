import type { AiProvider } from "@/lib/ai-keys";

interface VideoBody {
  action?: "start" | "status" | "download";
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  prompt?: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
  durationSec?: number;
  referenceImageBase64?: string;
  referenceImageMime?: string;
  jobId?: string;
  videoUri?: string;
}

function extractApiError(raw: unknown, fallback: string): string {
  if (raw && typeof raw === "object") {
    const rec = raw as { error?: { message?: string } | string; message?: string };
    if (typeof rec.error === "string") return rec.error;
    if (rec.error && typeof rec.error === "object" && typeof rec.error.message === "string") {
      return rec.error.message;
    }
    if (typeof rec.message === "string") return rec.message;
  }
  return fallback;
}

async function startGeminiVideo(body: VideoBody, apiKey: string) {
  const candidates = Array.from(
    new Set(
      [
        body.model,
        "veo-3.1-generate-preview",
        "veo-3.0-generate-preview",
        "veo-2.0-generate-001",
      ].filter(Boolean) as string[],
    ),
  );

  let lastError = "Gemini Veo video generation failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    const instance: Record<string, unknown> = { prompt: body.prompt };
    if (body.referenceImageBase64) {
      instance.image = {
        bytesBase64Encoded: body.referenceImageBase64,
        mimeType: body.referenceImageMime || "image/png",
      };
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:predictLongRunning`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          instances: [instance],
          parameters: {
            aspectRatio: body.aspectRatio || "16:9",
            ...(body.durationSec ? { durationSeconds: body.durationSec } : {}),
          },
        }),
      },
    );

    const data = (await res.json().catch(() => null)) as { name?: string } | null;
    if (!res.ok) {
      lastStatus = res.status;
      lastError = extractApiError(data, `Gemini Veo returned HTTP ${res.status}`);
      if (res.status === 404 || res.status === 400) continue;
      break;
    }

    if (data?.name) {
      return { ok: true as const, jobId: data.name, modelUsed: m };
    }
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

async function startOpenAiVideo(body: VideoBody, apiKey: string) {
  const candidates = Array.from(
    new Set([body.model, "sora-2", "sora-2-pro"].filter(Boolean) as string[]),
  );
  const size =
    body.aspectRatio === "9:16"
      ? "720x1280"
      : body.aspectRatio === "1:1"
        ? "1024x1024"
        : "1280x720";
  const seconds = String(body.durationSec || 4);

  let lastError = "OpenAI Sora video generation failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    let res: Response;
    if (body.referenceImageBase64) {
      const form = new FormData();
      const bytes = Uint8Array.from(Buffer.from(body.referenceImageBase64, "base64"));
      form.append("model", m);
      form.append("prompt", body.prompt || "");
      form.append("size", size);
      form.append("seconds", seconds);
      form.append(
        "input_reference",
        new Blob([bytes], { type: body.referenceImageMime || "image/png" }),
        "reference.png",
      );
      res = await fetch("https://api.openai.com/v1/videos", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
    } else {
      res = await fetch("https://api.openai.com/v1/videos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: m,
          prompt: body.prompt,
          size,
          seconds,
        }),
      });
    }

    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    if (!res.ok) {
      lastStatus = res.status;
      lastError = extractApiError(data, `OpenAI Sora returned HTTP ${res.status}`);
      if (res.status === 404) continue;
      break;
    }

    if (data?.id) {
      return { ok: true as const, jobId: data.id, modelUsed: m };
    }
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

async function pollGeminiVideo(jobId: string, apiKey: string) {
  const cleanName = jobId.replace(/^\/+/, "");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${cleanName}`, {
    headers: { "x-goog-api-key": apiKey },
  });
  const data = (await res.json().catch(() => null)) as {
    done?: boolean;
    error?: { message?: string };
    response?: {
      generateVideoResponse?: { generatedSamples?: Array<{ video?: { uri?: string } }> };
      generatedVideos?: Array<{ video?: { uri?: string } }>;
    };
  } | null;

  if (!res.ok) {
    return Response.json(
      { error: extractApiError(data, `Failed to poll Gemini operation (${res.status})`) },
      { status: res.status },
    );
  }

  if (data?.error) {
    return Response.json({ ok: true, done: true, failed: true, error: data.error.message || "Video generation failed." });
  }

  const uri =
    data?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri ??
    data?.response?.generatedVideos?.[0]?.video?.uri ??
    null;

  return Response.json({
    ok: true,
    done: Boolean(data?.done),
    failed: Boolean(data?.done && !uri),
    progress: data?.done ? 1 : 0.45,
    videoUri: uri,
    error: data?.done && !uri ? "Generation finished without a playable video URI." : null,
  });
}

async function pollOpenAiVideo(jobId: string, apiKey: string) {
  const res = await fetch(`https://api.openai.com/v1/videos/${encodeURIComponent(jobId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = (await res.json().catch(() => null)) as {
    status?: string;
    progress?: number;
    error?: { message?: string } | string;
  } | null;

  if (!res.ok) {
    return Response.json(
      { error: extractApiError(data, `Failed to poll OpenAI video (${res.status})`) },
      { status: res.status },
    );
  }

  const status = data?.status ?? "queued";
  const done = status === "completed";
  const failed = status === "failed" || status === "cancelled";
  const pct =
    typeof data?.progress === "number"
      ? data.progress > 1
        ? Math.min(0.99, data.progress / 100)
        : Math.max(0.08, data.progress)
      : done
        ? 1
        : 0.35;

  return Response.json({
    ok: true,
    done: done || failed,
    failed,
    progress: done ? 1 : pct,
    videoUri: done ? `https://api.openai.com/v1/videos/${encodeURIComponent(jobId)}/content` : null,
    error: failed ? extractApiError(data, `OpenAI video job ${status}.`) : null,
  });
}

async function streamVideoBinary(provider: AiProvider, apiKey: string, videoUri: string) {
  let targetUrl: URL;
  try {
    targetUrl = new URL(videoUri);
  } catch {
    return Response.json({ error: "Invalid video URI." }, { status: 400 });
  }

  // Only allow official Google or OpenAI video endpoints to prevent SSRF
  const allowedHosts = new Set(["generativelanguage.googleapis.com", "api.openai.com"]);
  if (!allowedHosts.has(targetUrl.hostname)) {
    return Response.json({ error: "Untrusted video download host." }, { status: 400 });
  }

  const headers: Record<string, string> =
    provider === "gemini"
      ? { "x-goog-api-key": apiKey }
      : { Authorization: `Bearer ${apiKey}` };

  const upstream = await fetch(targetUrl.toString(), { headers });
  if (!upstream.ok || !upstream.body) {
    return Response.json({ error: `Failed to fetch generated video (${upstream.status}).` }, { status: 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "video/mp4",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as VideoBody;
    const action = body.action ?? "start";
    const provider: AiProvider = body.provider === "openai" ? "openai" : "gemini";
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";

    if (!apiKey) {
      return Response.json(
        { error: `Missing ${provider === "gemini" ? "Google Gemini" : "OpenAI"} API key. Save it in Application Settings → AI API Keys.` },
        { status: 400 },
      );
    }

    if (action === "start") {
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        return Response.json({ error: "Describe the video scene you want to create." }, { status: 400 });
      }
      const res =
        provider === "gemini" ? await startGeminiVideo({ ...body, prompt }, apiKey) : await startOpenAiVideo({ ...body, prompt }, apiKey);
      if (!res.ok) return Response.json({ error: res.error }, { status: res.status });
      return Response.json({ ok: true, provider, jobId: res.jobId, modelUsed: res.modelUsed });
    }

    if (action === "status") {
      if (!body.jobId) return Response.json({ error: "Missing jobId." }, { status: 400 });
      return provider === "gemini" ? pollGeminiVideo(body.jobId, apiKey) : pollOpenAiVideo(body.jobId, apiKey);
    }

    if (action === "download") {
      if (!body.videoUri) return Response.json({ error: "Missing videoUri." }, { status: 400 });
      return streamVideoBinary(provider, apiKey, body.videoUri);
    }

    return Response.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Video generation error." },
      { status: 500 },
    );
  }
}
