import {AiRequestSchema, buildPrompt, checkReply} from "./_lib/aiTasks.js";
import {callGemini} from "./_lib/gemini.js";
import {defineVercelHandler, jsonResponse, parseJsonBody, validationErrorResponse} from "./_lib/http.js";
import {clientKeyFromRequest} from "./_lib/rateLimit.js";

// POST /api/ai  {task, input}  ->  200 {result, model}  |  503 {error, rulesOnly: true}
// Analyst helpers only. The key stays here; the browser sends computed facts, never whole rows.

const AI_BODY_LIMIT = 64 * 1024;
const WINDOW_MS = 60_000;
const MAX_CALLS_PER_WINDOW = 20;
const buckets = new Map<string, number[]>();

export function resetAiRateLimitForTests(): void {
  buckets.clear();
}

function overLimit(clientKey: string, now = Date.now()): boolean {
  const recent = (buckets.get(clientKey) ?? []).filter(t => t >= now - WINDOW_MS);
  if (recent.length >= MAX_CALLS_PER_WINDOW) {
    buckets.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  buckets.set(clientKey, recent);
  return false;
}

export default defineVercelHandler(async req => {
  if (req.method !== "POST") {
    return jsonResponse(405, {error: "Method not allowed. Use POST /api/ai."});
  }
  if (overLimit(clientKeyFromRequest(req))) {
    return jsonResponse(429, {error: "Too many AI requests in a minute. Wait a moment; the numbers still work without AI.", rulesOnly: true});
  }
  const body = await parseJsonBody(req, AI_BODY_LIMIT);
  if (!body.ok) return body.response;
  const request = AiRequestSchema.safeParse(body.data);
  if (!request.success) return validationErrorResponse(request.error);

  const reply = await callGemini(buildPrompt(request.data));
  if (!reply.ok) {
    const error = reply.reason === "no-key" ? "AI is not set up on this server." : "AI is busy right now.";
    return jsonResponse(503, {error, reason: reply.reason, rulesOnly: true});
  }
  const checked = checkReply(request.data, reply.data);
  if (!checked.ok) {
    return jsonResponse(503, {error: "AI gave an answer we could not use.", reason: "bad-reply", rulesOnly: true});
  }
  return jsonResponse(200, {result: checked.result, model: reply.model});
}, {maxBodyBytes: AI_BODY_LIMIT});
