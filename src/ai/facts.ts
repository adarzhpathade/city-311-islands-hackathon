// The facts pack: what the AI is allowed to know about a file. Only numbers the rules engine
// computed, plus a few real request IDs for the pick. No addresses, no whole rows.

import {AGENCY_NAMES, MIN_TOTAL_FOR_SHARE, type Summary} from "../contract";

export interface FactsPack {
  file: {name: string; rowsRead: number; rowsSkipped: number; asOf: string; firstDay: string | null; lastDay: string | null; days: number};
  lookHereFirst: {agency: string; name: string; headline: string; detail: string} | null;
  rankingRule: string;
  departments: {code: string; name: string; total: number; noClosedDate: number; shareOpenPct: number; medianCloseHours: number | null; oldestOpenDays: number | null}[];
  boroughs: {name: string; total: number; noClosedDate: number; per100k: number | null; per100kWithoutPolice: number | null}[];
  biggestCells: {borough: string; agency: string; noClosedDate: number; total: number}[];
  dataCheck: {issue: string; rows: number; leftOutOfNumbers: boolean}[];
  limits: string[];
}

const round1 = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

export function buildFacts(summary: Summary, maxDepartments = 15, maxCells = 15): FactsPack {
  const days = summary.source.days;
  const pick = summary.lookFirst;
  return {
    file: {
      name: summary.source.name,
      rowsRead: summary.source.rowsRead,
      rowsSkipped: summary.source.rowsSkipped,
      asOf: summary.source.asOf,
      firstDay: days[0] ?? null,
      lastDay: days[days.length - 1] ?? null,
      days: days.length,
    },
    lookHereFirst: pick
      ? {agency: pick.agency, name: AGENCY_NAMES[pick.agency] ?? pick.agency, headline: pick.headline, detail: pick.detail}
      : null,
    rankingRule: `Most requests with no closed date first; then share still open, which only counts from ${MIN_TOTAL_FOR_SHARE} requests.`,
    departments: summary.agencies.slice(0, maxDepartments).map(agency => ({
      code: agency.code,
      name: agency.name,
      total: agency.total,
      noClosedDate: agency.open,
      shareOpenPct: Math.round(agency.openShare * 100),
      medianCloseHours: round1(agency.medianCloseHours),
      oldestOpenDays: agency.oldestOpenDays,
    })),
    boroughs: summary.boroughs.map(borough => ({
      name: borough.name,
      total: borough.total,
      noClosedDate: borough.open,
      per100k: round1(borough.per100k),
      per100kWithoutPolice: round1(borough.per100kExcludingNypd),
    })),
    biggestCells: [...summary.cells]
      .sort((a, b) => b.open - a.open || b.total - a.total)
      .slice(0, maxCells)
      .map(cell => ({borough: cell.borough, agency: cell.agency, noClosedDate: cell.open, total: cell.total})),
    dataCheck: summary.trust.map(issue => ({issue: issue.label, rows: issue.count, leftOutOfNumbers: issue.excluded})),
    limits: summary.limits,
  };
}

/** Same file and same Data Check switches -> same key, so the AI is asked once. */
export function factsKey(summary: Summary): string {
  const switches = summary.trust.map(issue => `${issue.kind}:${issue.excluded ? 1 : 0}`).join(",");
  return `${summary.source.name}|${summary.source.rowsRead}|${summary.source.asOf}|${switches}`;
}
