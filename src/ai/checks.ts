// "Things to check": a fixed list of checks the code can run on the real rows.
// AI may only pick from CHECK_KINDS; this file decides whether a check holds and with which counts.
// Pure functions only, so every number can be tested without a browser.

import {AGENCY_NAMES, type Request, type Summary} from "../contract";
import {openAgeDays} from "../analysis";

export const CHECK_KINDS = [
  "batch-close",
  "duplicate-ids",
  "empty-days",
  "after-as-of",
  "long-open",
  "one-borough-agency",
] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export interface CheckResult {
  kind: CheckKind;
  /** True when the rows show the problem. Only holding checks are shown on screen. */
  holds: boolean;
  title: string;
  /** One sentence with the real counts. */
  detail: string;
  /** How many rows (or dates, for empty-days) the check found. */
  count: number;
  requestIds: string[];
  /** Department the check was limited to, if any. */
  agency: string | null;
}

/** Thresholds live here, not in the prompt. */
export const THRESHOLDS = {
  batchCloseMin: 10,
  longOpenDays: 30,
  oneBoroughShare: 0.9,
  oneBoroughMinRows: 30,
} as const;

const TITLES: Record<CheckKind, string> = {
  "batch-close": "Many requests closed at the same time",
  "duplicate-ids": "Repeated request IDs",
  "empty-days": "Days with no requests",
  "after-as-of": "Dates after the as-of day",
  "long-open": "Old requests with no closed date",
  "one-borough-agency": "A department almost all in one borough",
};

const DAY_MS = 86_400_000;
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string, many = `${word}s`) => `${fmt(n)} ${n === 1 ? word : many}`;

function agencyName(code: string): string {
  return AGENCY_NAMES[code] ?? code;
}

function titleCaseBorough(name: string): string {
  return name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

/** "08/04/2026 10:58:25 AM" -> "2026-08-04"; "" when the text doesn't start with a date. */
function closedDay(closed: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(closed.trim());
  return match ? `${match[3]}-${match[1]}-${match[2]}` : "";
}

function isOpen(row: Request): boolean {
  return row.closed.trim() === "";
}

function none(kind: CheckKind, agency: string | null, detail: string): CheckResult {
  return {kind, holds: false, title: TITLES[kind], detail, count: 0, requestIds: [], agency};
}

function scopeRows(requests: Request[], agency: string | null): Request[] {
  return agency ? requests.filter(r => r.agency === agency) : requests;
}

function batchClose(rows: Request[], agency: string | null): CheckResult {
  const groups = new Map<string, Request[]>();
  for (const row of rows) {
    if (isOpen(row)) continue;
    const key = `${row.agency}|${row.closed.trim()}`;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  const big = [...groups.values()]
    .filter(group => group.length >= THRESHOLDS.batchCloseMin)
    .sort((a, b) => b.length - a.length);
  if (big.length === 0) return none("batch-close", agency, "No department closed this many requests at one time.");
  const top = big[0];
  const ids = big.flatMap(group => group.map(r => r.id));
  return {
    kind: "batch-close",
    holds: true,
    title: TITLES["batch-close"],
    detail: `${plural(top.length, `${agencyName(top[0].agency)} request`)} closed at ${top[0].closed.trim()}. ${plural(big.length, "batch", "batches")} like this in the file.`,
    count: ids.length,
    requestIds: ids,
    agency,
  };
}

function duplicateIds(rows: Request[], agency: string | null): CheckResult {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const dupes = [...counts.entries()].filter(([, n]) => n >= 2).map(([id]) => id).sort();
  if (dupes.length === 0) return none("duplicate-ids", agency, "Every request ID appears once.");
  const rowsInvolved = dupes.reduce((sum, id) => sum + (counts.get(id) ?? 0), 0);
  return {
    kind: "duplicate-ids",
    holds: true,
    title: TITLES["duplicate-ids"],
    detail: `${plural(dupes.length, "request ID")} appear more than once, across ${fmt(rowsInvolved)} rows.`,
    count: dupes.length,
    requestIds: dupes,
    agency,
  };
}

function emptyDays(rows: Request[], agency: string | null): CheckResult {
  const days = [...new Set(rows.map(r => r.day).filter(Boolean))].sort();
  if (days.length < 2) return none("empty-days", agency, "Fewer than two days of requests, so there is no gap to check.");
  const first = Date.parse(`${days[0]}T00:00:00Z`);
  const last = Date.parse(`${days[days.length - 1]}T00:00:00Z`);
  const seen = new Set(days);
  const missing: string[] = [];
  for (let t = first; t <= last; t += DAY_MS) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (!seen.has(iso)) missing.push(iso);
  }
  if (missing.length === 0) return none("empty-days", agency, `Every day from ${days[0]} to ${days[days.length - 1]} has requests.`);
  const span = Math.round((last - first) / DAY_MS) + 1;
  return {
    kind: "empty-days",
    holds: true,
    title: TITLES["empty-days"],
    detail: `${fmt(missing.length)} of the ${fmt(span)} days from ${days[0]} to ${days[days.length - 1]} have no requests created. First gap: ${missing[0]}.`,
    count: missing.length,
    requestIds: [],
    agency,
  };
}

function afterAsOf(rows: Request[], asOf: string, agency: string | null): CheckResult {
  const late = rows.filter(r => (r.day && r.day > asOf) || closedDay(r.closed) > asOf);
  if (late.length === 0) return none("after-as-of", agency, `No request was created or closed after ${asOf}.`);
  return {
    kind: "after-as-of",
    holds: true,
    title: TITLES["after-as-of"],
    detail: `${plural(late.length, "request")} ${late.length === 1 ? "has" : "have"} a created or closed date after the as-of day ${asOf}.`,
    count: late.length,
    requestIds: late.map(r => r.id),
    agency,
  };
}

function longOpen(rows: Request[], asOf: string, agency: string | null): CheckResult {
  const old = rows
    .filter(isOpen)
    .map(row => ({row, age: openAgeDays(row.createdStamp, asOf) ?? -1}))
    .filter(item => item.age > THRESHOLDS.longOpenDays);
  if (old.length === 0) {
    return none("long-open", agency, `No request with no closed date is more than ${THRESHOLDS.longOpenDays} days old.`);
  }
  const oldest = Math.max(...old.map(item => item.age));
  const scope = agency ? ` in ${agencyName(agency)}` : "";
  return {
    kind: "long-open",
    holds: true,
    title: TITLES["long-open"],
    detail: `${plural(old.length, "request")} with no closed date${scope} ${old.length === 1 ? "was" : "were"} opened more than ${THRESHOLDS.longOpenDays} days before ${asOf}. Oldest: ${fmt(oldest)} days.`,
    count: old.length,
    requestIds: old.map(item => item.row.id),
    agency,
  };
}

function oneBoroughAgency(rows: Request[], agency: string | null): CheckResult {
  const byAgency = new Map<string, Request[]>();
  for (const row of rows) {
    const list = byAgency.get(row.agency);
    if (list) list.push(row);
    else byAgency.set(row.agency, [row]);
  }
  let best: {code: string; borough: string; inBorough: Request[]; total: number; share: number} | null = null;
  for (const [code, list] of byAgency) {
    if (list.length < THRESHOLDS.oneBoroughMinRows) continue;
    const perBorough = new Map<string, Request[]>();
    for (const row of list) {
      if (!row.borough) continue;
      const bucket = perBorough.get(row.borough);
      if (bucket) bucket.push(row);
      else perBorough.set(row.borough, [row]);
    }
    const top = [...perBorough.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    if (!top) continue;
    const share = top[1].length / list.length;
    if (share >= THRESHOLDS.oneBoroughShare && (!best || share > best.share)) {
      best = {code, borough: top[0], inBorough: top[1], total: list.length, share};
    }
  }
  if (!best) {
    return none("one-borough-agency", agency, `No department with at least ${THRESHOLDS.oneBoroughMinRows} requests has ${Math.round(THRESHOLDS.oneBoroughShare * 100)}% in one borough.`);
  }
  return {
    kind: "one-borough-agency",
    holds: true,
    title: TITLES["one-borough-agency"],
    detail: `${fmt(best.inBorough.length)} of ${fmt(best.total)} ${agencyName(best.code)} requests (${Math.round(best.share * 100)}%) are in ${titleCaseBorough(best.borough)}.`,
    count: best.total,
    requestIds: best.inBorough.map(r => r.id),
    agency,
  };
}

/**
 * Runs one check on the real rows. `agency` limits the check to one department where it makes sense;
 * one-borough-agency always looks at every department.
 */
export function runCheck(kind: CheckKind, requests: Request[], summary: Summary, agency: string | null = null): CheckResult {
  const asOf = summary.source.asOf.slice(0, 10);
  const scoped = scopeRows(requests, agency);
  switch (kind) {
    case "batch-close":
      return batchClose(scoped, agency);
    case "duplicate-ids":
      return duplicateIds(scoped, agency);
    case "empty-days":
      return emptyDays(scoped, agency);
    case "after-as-of":
      return afterAsOf(scoped, asOf, agency);
    case "long-open":
      return longOpen(scoped, asOf, agency);
    case "one-borough-agency":
      return oneBoroughAgency(scoped, agency);
  }
}

export function isCheckKind(value: string): value is CheckKind {
  return (CHECK_KINDS as readonly string[]).includes(value);
}

export interface SuggestedCheck {
  kind: CheckKind;
  agency: string | null;
  /** AI's one-line why, not yet verified. */
  why: string;
}

/**
 * Keeps only real check kinds, drops repeats, and drops an agency code the file doesn't have.
 * Keeps the order the AI gave.
 */
export function cleanSuggestions(
  checks: {kind: string; agency?: string; why: string}[],
  summary: Summary,
): SuggestedCheck[] {
  const codes = new Set(summary.agencies.map(a => a.code));
  const seen = new Set<string>();
  const out: SuggestedCheck[] = [];
  for (const check of checks) {
    if (!isCheckKind(check.kind)) continue;
    const agency = check.agency && codes.has(check.agency) ? check.agency : null;
    const key = `${check.kind}|${agency ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({kind: check.kind, agency, why: check.why.trim()});
  }
  return out;
}
