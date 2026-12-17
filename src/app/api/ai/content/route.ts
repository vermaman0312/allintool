import type { AiProvider } from "@/lib/ai-keys";

interface ContentBody {
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  prompt?: string;
  temperature?: number;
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

async function runGeminiContent({
  apiKey,
  model,
  systemPrompt,
  prompt,
  temperature,
}: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  prompt: string;
  temperature: number;
}) {
  const candidates = Array.from(new Set([model, "gemini-2.5-flash", "gemini-2.0-flash"].filter(Boolean)));
  let lastError = "Gemini API request failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(systemPrompt ? { system_instruction: { parts: [{ text: systemPrompt }] } } : {}),
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: 4096,
          },
        }),
      },
    );

    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;

    if (!res.ok) {
      lastStatus = res.status;
      lastError = extractApiError(data, `Gemini returned HTTP ${res.status}`);
      if (res.status === 404 || res.status === 400) continue;
      break;
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!text) {
      lastStatus = 502;
      lastError = "Gemini returned an empty response. Try adjusting your prompt.";
      continue;
    }
    return { ok: true as const, content: text, modelUsed: m };
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

async function runOpenAiContent({
  apiKey,
  model,
  systemPrompt,
  prompt,
  temperature,
}: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  prompt: string;
  temperature: number;
}) {
  const candidates = Array.from(new Set([model, "gpt-4o-mini", "gpt-4o"].filter(Boolean)));
  let lastError = "OpenAI API request failed.";
  let lastStatus = 502;

  for (const m of candidates) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: m,
        temperature,
        messages: [
          ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
          { role: "user", content: prompt },
        ],
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    } | null;

    if (!res.ok) {
      lastStatus = res.status;
      lastError = extractApiError(data, `OpenAI returned HTTP ${res.status}`);
      if (res.status === 404) continue;
      break;
    }

    const text = data?.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      lastStatus = 502;
      lastError = "OpenAI returned an empty response.";
      continue;
    }
    return { ok: true as const, content: text, modelUsed: m };
  }

  return { ok: false as const, status: lastStatus, error: lastError };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ContentBody;
    const provider: AiProvider = body.provider === "openai" ? "openai" : "gemini";
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.trim() : "";
    const model = typeof body.model === "string" ? body.model.trim() : "";
    const temperature =
      typeof body.temperature === "number" && Number.isFinite(body.temperature)
        ? Math.max(0, Math.min(1.5, body.temperature))
        : 0.7;

    if (!apiKey) {
      return Response.json(
        { error: `Missing ${provider === "gemini" ? "Google Gemini" : "OpenAI"} API key. Save it in Application Settings → AI API Keys.` },
        { status: 400 },
      );
    }
    if (!prompt) {
      return Response.json({ error: "Enter a prompt or topic first." }, { status: 400 });
    }

    const result =
      provider === "gemini"
        ? await runGeminiContent({ apiKey, model, systemPrompt, prompt, temperature })
        : await runOpenAiContent({ apiKey, model, systemPrompt, prompt, temperature });

    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }

    return Response.json({
      ok: true,
      provider,
      modelUsed: result.modelUsed,
      content: result.content,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to generate content." },
      { status: 500 },
    );
  }
}
