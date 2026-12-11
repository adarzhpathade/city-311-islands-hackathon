import {timingSafeEqual} from "node:crypto";
import type {IncomingMessage, ServerResponse} from "node:http";
import type {ZodError} from "zod";
import {ConfigError} from "./db.js";
import {MAX_BODY_BYTES} from "./rateLimit.js";

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function validationErrorResponse(error: ZodError): Response {
  const issues = error.issues.map(issue => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  return jsonResponse(400, {
    error: issues[0]?.message ?? "Invalid request input.",
    issues,
  });
}

export function verifyAnalystKey(req: Request): Response | null {
  const expected = process.env.ANALYST_KEY?.trim();
  if (!expected) {
    return jsonResponse(503, {error: "Analyst key is not configured on the server."});
  }
  const provided = req.headers.get("x-analyst-key")?.trim() ?? "";
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return jsonResponse(401, {error: "Unauthorized: valid x-analyst-key header required."});
  }
  return null;
}

class PayloadTooLargeError extends Error {
  constructor(limit: number) {
    super(`Request body exceeds ${limit} bytes.`);
  }
}

async function readNodeBody(req: IncomingMessage, limit: number): Promise<Buffer | undefined> {
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return undefined;

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > limit) {
      throw new PayloadTooLargeError(limit);
    }
    chunks.push(buf);
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export async function parseJsonBody(req: Request, limit: number = MAX_BODY_BYTES): Promise<
  | {ok: true; data: unknown}
  | {ok: false; response: Response}
> {
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > limit) {
    return {
      ok: false,
      response: jsonResponse(413, {error: `Request body exceeds ${limit} byte limit.`}),
    };
  }
  if (!raw.trim()) {
    return {ok: false, response: jsonResponse(400, {error: "Request body cannot be empty."})};
  }
  try {
    return {ok: true, data: JSON.parse(raw)};
  } catch {
    return {ok: false, response: jsonResponse(400, {error: "Request body must be valid JSON."})};
  }
}

export function defineVercelHandler(
  fn: (req: Request) => Promise<Response>,
  options: {maxBodyBytes?: number} = {},
) {
  const bodyLimit = options.maxBodyBytes ?? MAX_BODY_BYTES;
  async function execute(req: Request): Promise<Response> {
    try {
      return await fn(req);
    } catch (err) {
      if (err instanceof ConfigError) {
        return jsonResponse(503, {error: err.message});
      }
      console.error("[citizen-api] unexpected error:", err instanceof Error ? err.message : err);
      return jsonResponse(500, {error: "Internal server error."});
    }
  }

  function handler(req: Request): Promise<Response>;
  function handler(req: IncomingMessage, res: ServerResponse): Promise<void>;
  async function handler(
    req: Request | IncomingMessage,
    res?: ServerResponse,
  ): Promise<Response | void> {
    if (req instanceof Request) {
      return execute(req);
    }
    if (!res) {
      throw new Error("ServerResponse is required for Node HTTP requests.");
    }

    let webReq: Request;
    try {
      const host = req.headers.host ?? "localhost";
      const url = new URL(req.url ?? "/", `http://${host}`);
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item);
        } else if (value !== undefined) {
          headers.set(key, value);
        }
      }
      const body = await readNodeBody(req, bodyLimit);
      webReq = new Request(url, {
        method: req.method ?? "GET",
        headers,
        body: body ? new Uint8Array(body) : undefined,
      });
    } catch (err) {
      const status = err instanceof PayloadTooLargeError ? 413 : 400;
      const response = jsonResponse(status, {
        error: err instanceof Error ? err.message : "Bad request.",
      });
      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(await response.text());
      return;
    }

    const response = await execute(webReq);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(await response.text());
  }

  return handler;
}
