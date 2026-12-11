import {createHash} from "node:crypto";

export const MAX_BODY_BYTES = 16_384;
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const DUPLICATE_COOLDOWN_MS = 30_000;

const ipBuckets = new Map<string, number[]>();
const recentFingerprints = new Map<string, number>();

export function resetRateLimitsForTests(): void {
  ipBuckets.clear();
  recentFingerprints.clear();
}

export function clientKeyFromRequest(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function checkSubmissionRateLimit(clientKey: string, now = Date.now()): string | null {
  const windowStart = now - WINDOW_MS;
  const timestamps = (ipBuckets.get(clientKey) ?? []).filter(t => t >= windowStart);
  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    return "Too many reports submitted in a short window. Please wait a minute and try again.";
  }
  timestamps.push(now);
  ipBuckets.set(clientKey, timestamps);
  return null;
}

export function computeSubmissionFingerprint(
  clientKey: string,
  payload: {
    complaintType: string;
    borough: string;
    locationText: string | null;
    description: string | null;
  },
): string {
  const raw = JSON.stringify([
    clientKey,
    payload.complaintType.toLowerCase(),
    payload.borough,
    (payload.locationText ?? "").toLowerCase(),
    (payload.description ?? "").toLowerCase(),
  ]);
  return createHash("sha256").update(raw).digest("hex");
}

export function checkAndRecordDuplicate(fingerprint: string, now = Date.now()): string | null {
  for (const [key, expiresAt] of recentFingerprints) {
    if (expiresAt <= now) recentFingerprints.delete(key);
  }
  const existingExpiry = recentFingerprints.get(fingerprint);
  if (existingExpiry && existingExpiry > now) {
    return "This exact report was just submitted moments ago.";
  }
  recentFingerprints.set(fingerprint, now + DUPLICATE_COOLDOWN_MS);
  return null;
}
