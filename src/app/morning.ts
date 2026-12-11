// Builds what the Morning Review panels show from a Summary plus the parsed rows.
// Pure functions only, so they can be tested without a browser.
import type {Agency, Request, Summary} from "../contract";
import {openAgeDays} from "../analysis";

/** An agency needs at least this many requests before its "share still open" is worth mentioning. */
export const MIN_TOTAL_FOR_SHARE = 30;

export interface Count {
  label: string;
  count: number;
}

export interface MorningView {
  agencyCode: string;
  agencyName: string;
  open: number;
  total: number;
  openShare: number;
  minAgeDays: number | null;
  maxAgeDays: number | null;
  topProblems: Count[];
  topBorough: Count | null;
  runnerUp: Agency | null;
  highestShare: Agency | null;
  nextInLine: Agency[];
  requestIds: string[];
}

function tally(values: string[]): Count[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({label, count}))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function buildMorningView(summary: Summary, requests: Request[]): MorningView | null {
  const look = summary.lookFirst;
  if (!look) return null;
  const agency = summary.agencies.find(a => a.code === look.agency);
  if (!agency) return null;

  const ids = new Set(look.requestIds);
  const rows = requests.filter(r => ids.has(r.id));
  const ages = rows
    .map(r => openAgeDays(r.createdStamp, summary.source.asOf))
    .filter((age): age is number => age !== null);

  const others = summary.agencies.filter(a => a.code !== agency.code && a.open > 0);
  const byOpen = [...others].sort((a, b) => b.open - a.open);
  const byShare = others
    .filter(a => a.total >= MIN_TOTAL_FOR_SHARE)
    .sort((a, b) => b.openShare - a.openShare);
  const highestShare = byShare[0] && byShare[0].openShare > agency.openShare ? byShare[0] : null;

  return {
    agencyCode: agency.code,
    agencyName: agency.name,
    open: agency.open,
    total: agency.total,
    openShare: agency.openShare,
    minAgeDays: ages.length ? Math.min(...ages) : null,
    maxAgeDays: ages.length ? Math.max(...ages) : null,
    topProblems: tally(rows.map(r => r.problem)).slice(0, 2),
    topBorough: tally(rows.map(r => r.borough))[0] ?? null,
    runnerUp: byOpen[0] ?? null,
    highestShare,
    nextInLine: byOpen.slice(0, 3),
    requestIds: look.requestIds,
  };
}

/** Trust issues that actually found rows, for the Data Check badge. */
export function trustIssueCount(summary: Summary): number {
  return summary.trust.filter(t => t.count > 0).length;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-04" -> "4 Dec 2026" without time-zone surprises. */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "STATEN ISLAND" -> "Staten Island" */
export function titleCase(text: string): string {
  return text.toLowerCase().replace(/(^|[\s/-])(\w)/g, (_, gap: string, ch: string) => gap + ch.toUpperCase());
}

export const fmt = new Intl.NumberFormat("en-US");
