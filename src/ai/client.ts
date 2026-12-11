// Calls our own /api/ai route. Never throws: when AI is busy, missing or slow, it returns
// {ok: false} and the screen keeps the rules-only result.

export type AiTask = "columns" | "values" | "review" | "ask" | "handoff";

export type AiOutcome<T> =
  | {ok: true; result: T; model: string}
  | {ok: false; message: string};

const CLIENT_TIMEOUT_MS = 30_000;
const cache = new Map<string, Promise<AiOutcome<unknown>>>();

export async function askAi<T>(task: AiTask, input: unknown, options: {signal?: AbortSignal; cacheKey?: string} = {}): Promise<AiOutcome<T>> {
  if (options.cacheKey) {
    const key = `${task}:${options.cacheKey}`;
    const hit = cache.get(key);
    if (hit) return hit as Promise<AiOutcome<T>>;
    const pending = send<T>(task, input, options.signal).then(outcome => {
      if (!outcome.ok) cache.delete(key); // let a later try reach the AI again
      return outcome;
    });
    cache.set(key, pending as Promise<AiOutcome<unknown>>);
    return pending;
  }
  return send<T>(task, input, options.signal);
}

async function send<T>(task: AiTask, input: unknown, signal?: AbortSignal): Promise<AiOutcome<T>> {
  try {
    const timeout = AbortSignal.timeout(CLIENT_TIMEOUT_MS);
    const response = await fetch("/api/ai", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({task, input}),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const json = (await response.json().catch(() => null)) as {result?: T; model?: string; error?: string} | null;
    if (!response.ok || !json || json.result === undefined) {
      return {ok: false, message: json?.error ?? "AI is not available right now."};
    }
    return {ok: true, result: json.result, model: json.model ?? "gemini"};
  } catch {
    return {ok: false, message: "AI is not available right now."};
  }
}

export function clearAiCacheForTests(): void {
  cache.clear();
}
