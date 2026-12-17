import type { AiProvider } from "@/lib/ai-keys";

interface ImageBody {
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  prompt?: string;
  aspectRatio?: "1:1" | "16:9" | "9:16" | "4:3";
  referenceImageBase64?: string;
  referenceImageMime?: string;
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

async function runGeminiImage({
  apiKey,
  model,
  prompt,
  aspectRatio,
  referenceImageBase64,
  referenceImageMime,
}: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: string;
  referenceImageBase64?: string;
  referenceImageMime?: string;
}) {
  const candidates = Array.from(
    new Set(
      [model, "gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"].filter(Boolean),
    ),
  );

  let lastError = "Gemini image generation failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (referenceImageBase64) {
      parts.push({
        inline_data: {
          mime_type: referenceImageMime || "image/png",
          data: referenceImageBase64,
        },
      });
    }

    const attemptConfigs: Array<Record<string, unknown>> = [
      {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: { aspectRatio },
      },
      {
        responseModalities: ["TEXT", "IMAGE"],
      },
    ];

    for (const generationConfig of attemptConfigs) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig,
          }),
        },
      );

      const data = (await res.json().catch(() => null)) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              text?: string;
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      } | null;

      if (!res.ok) {
        lastStatus = res.status;
        lastError = extractApiError(data, `Gemini returned HTTP ${res.status}`);
        // Retry without `imageConfig` if 400 mentions generationConfig/imageConfig
        if (res.status === 400 && generationConfig.imageConfig) continue;
        break;
      }

      const respParts = data?.candidates?.[0]?.content?.parts ?? [];
      let imageDataUrl: string | null = null;
      let caption = "";

      for (const part of respParts) {
        const inline = part.inlineData ?? part.inline_data;
        if (inline?.data) {
          const mime =
            ("mimeType" in inline ? inline.mimeType : undefined) ??
            ("mime_type" in inline ? inline.mime_type : undefined) ??
            "image/png";
          imageDataUrl = `data:${mime};base64,${inline.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (imageDataUrl) {
        return { ok: true as const, imageDataUrl, caption: caption.trim(), modelUsed: m };
      }
      lastError = caption.trim() || "Gemini did not return an image for this prompt.";
    }

    if (lastStatus !== 404 && lastStatus !== 400) break;
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

async function runOpenAiImage({
  apiKey,
  model,
  prompt,
  aspectRatio,
  referenceImageBase64,
  referenceImageMime,
}: {
  apiKey: string;
  model: string;
  prompt: string;
  aspectRatio: string;
  referenceImageBase64?: string;
  referenceImageMime?: string;
}) {
  const candidates = Array.from(new Set([model, "gpt-image-1", "dall-e-3"].filter(Boolean)));
  let lastError = "OpenAI image generation failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    const isDalle = m.startsWith("dall-e");
    const size =
      aspectRatio === "16:9" || aspectRatio === "4:3"
        ? isDalle
          ? "1792x1024"
          : "1536x1024"
        : aspectRatio === "9:16"
          ? isDalle
            ? "1024x1792"
            : "1024x1536"
          : "1024x1024";

    let res: Response;
    if (referenceImageBase64 && !isDalle) {
      const form = new FormData();
      const bytes = Uint8Array.from(Buffer.from(referenceImageBase64, "base64"));
      form.append("model", m);
      form.append("prompt", prompt);
      form.append("size", size);
      form.append("image", new Blob([bytes], { type: referenceImageMime || "image/png" }), "reference.png");

      res = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
    } else {
      res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: m,
          prompt,
          n: 1,
          size,
          ...(isDalle ? { response_format: "b64_json" } : {}),
        }),
      });
    }

    const data = (await res.json().catch(() => null)) as {
      data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
    } | null;

    if (!res.ok) {
      lastStatus = res.status;
      lastError = extractApiError(data, `OpenAI returned HTTP ${res.status}`);
      // Fall back to dall-e-3 if gpt-image-1 requires org verification or 404/403
      if ((res.status === 403 || res.status === 404) && !isDalle) continue;
      break;
    }

    const item = data?.data?.[0];
    if (item?.b64_json) {
      return {
        ok: true as const,
        imageDataUrl: `data:image/png;base64,${item.b64_json}`,
        caption: item.revised_prompt ?? "",
        modelUsed: m,
      };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const mime = imgRes.headers.get("content-type") || "image/png";
      return {
        ok: true as const,
        imageDataUrl: `data:${mime};base64,${buf.toString("base64")}`,
        caption: item.revised_prompt ?? "",
        modelUsed: m,
      };
    }
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ImageBody;
    const provider: AiProvider = body.provider === "openai" ? "openai" : "gemini";
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const model = typeof body.model === "string" ? body.model.trim() : "";
    const aspectRatio = body.aspectRatio ?? "1:1";

    if (!apiKey) {
      return Response.json(
        { error: `Missing ${provider === "gemini" ? "Google Gemini" : "OpenAI"} API key. Save it in Application Settings → AI API Keys.` },
        { status: 400 },
      );
    }
    if (!prompt) {
      return Response.json({ error: "Describe the image you want to generate." }, { status: 400 });
    }

    const result =
      provider === "gemini"
        ? await runGeminiImage({
            apiKey,
            model,
            prompt,
            aspectRatio,
            referenceImageBase64: body.referenceImageBase64,
            referenceImageMime: body.referenceImageMime,
          })
        : await runOpenAiImage({
            apiKey,
            model,
            prompt,
            aspectRatio,
            referenceImageBase64: body.referenceImageBase64,
            referenceImageMime: body.referenceImageMime,
          });

    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }

    return Response.json({
      ok: true,
      provider,
      modelUsed: result.modelUsed,
      imageDataUrl: result.imageDataUrl,
      caption: result.caption,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Image generation failed." },
      { status: 500 },
    );
  }
}
