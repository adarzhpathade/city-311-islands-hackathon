// Gemini client for the analyst AI helpers. Server-side only: the key never reaches the browser.
//
// Free AI Studio keys are often busy (503) or rate-limited (429), so every call walks a short
// chain of models with a per-attempt timeout and an overall budget. When every attempt fails the
// caller gets {ok: false} and the app carries on with the rules alone.

export interface GeminiCall {
  /** Standing instructions (rules the model must follow). */
  system: string;
  /** The task text, including the facts it may use. */
  prompt: string;
  /** JSON Schema the reply must follow. */
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
}

export type GeminiResult =
  | {ok: true; data: unknown; model: string}
  | {ok: false; reason: "no-key" | "busy" | "bad-reply"; detail: string};

const DEFAULT_MODELS = ["gemini-3.5-flash", "gemini-flash-lite-latest"];
const ATTEMPT_TIMEOUT_MS = 9_000;
const TOTAL_BUDGET_MS = 25_000;
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

type FetchLike = typeof fetch;
let fetchImpl: FetchLike | null = null;

/** Tests swap in a stub so vitest never calls the real API. */
export function setFetchForTests(fn: FetchLike | null): void {
  fetchImpl = fn;
}

export function modelChain(env: string | undefined = process.env.GEMINI_MODEL): string[] {
  const listed = (env ?? "").split(",").map(name => name.trim()).filter(Boolean);
  const chain = listed.length ? listed : DEFAULT_MODELS;
  // Try the first model twice: a 503 on the free tier is often gone a second later.
  return [chain[0]!, ...chain.slice(1), chain[0]!];
}

function replyText(json: unknown): string {
  const parts = (json as {candidates?: {content?: {parts?: {text?: string; thought?: boolean}[]}}[]})
    ?.candidates?.[0]?.content?.parts ?? [];
  return parts.filter(part => !part.thought && typeof part.text === "string").map(part => part.text).join("").trim();
}

export async function callGemini(call: GeminiCall, now: () => number = Date.now): Promise<GeminiResult> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return {ok: false, reason: "no-key", detail: "GEMINI_API_KEY is not set on the server."};
  const doFetch = fetchImpl ?? fetch;
  const started = now();
  const body = JSON.stringify({
    systemInstruction: {parts: [{text: call.system}]},
    contents: [{role: "user", parts: [{text: call.prompt}]}],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: call.schema,
      maxOutputTokens: call.maxOutputTokens ?? 2048,
      temperature: 0.2,
      thinkingConfig: {thinkingLevel: "low"},
    },
  });

  let lastDetail = "";
  let sawBadReply = false;
  for (const model of modelChain()) {
    const left = TOTAL_BUDGET_MS - (now() - started);
    if (left < 1_500) break;
    try {
      const response = await doFetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: {"x-goog-api-key": key, "Content-Type": "application/json"},
        body,
        signal: AbortSignal.timeout(Math.min(ATTEMPT_TIMEOUT_MS, left)),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        lastDetail = `${model}: HTTP ${response.status}`;
        continue;
      }
      const text = replyText(json);
      if (!text) {
        sawBadReply = true;
        lastDetail = `${model}: empty reply`;
        continue;
      }
      try {
        return {ok: true, data: JSON.parse(text), model};
      } catch {
        sawBadReply = true;
        lastDetail = `${model}: reply was not JSON`;
      }
    } catch (error) {
      lastDetail = `${model}: ${error instanceof Error && error.name === "TimeoutError" ? "timed out" : "network error"}`;
    }
  }
  return {ok: false, reason: sawBadReply ? "bad-reply" : "busy", detail: lastDetail || "No model answered."};
}
