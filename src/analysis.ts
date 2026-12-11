// Owner: Adarsh. The critical logic: what counts as open, how old it is, the health score,
// the "look here first" ranking and the fair comparison.
import {
  AGENCY_NAMES,
  MIN_TOTAL_FOR_SHARE,
  POPULATION_2020,
  type Agency,
  type Borough,
  type Cell,
  type LookFirst,
  type Request,
  type Summary,
  type TrustIssue,
  type TrustKind,
} from "./contract";
import type {SkippedRow} from "./data/load";
import {detectTrustIssues} from "./trust";
import {NO_BOROUGH, median, parseTimestamp} from "../counts.js";

const DAY_MS = 86_400_000;
const HEALTH_AGE_CAP_DAYS = 365;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const INT_FMT = new Intl.NumberFormat("en-US");

export interface AnalyzeOptions {
  exclude?: Partial<Record<TrustKind, boolean>>;
  skipped?: SkippedRow[];
}

export const DEFAULT_EXCLUDE: Record<TrustKind, boolean> = {
  "closed-before-created": true,
  "closed-same-second": true,
  "status-date-mismatch": false,
  "no-borough": false,
  "skipped-row": true,
};

/**
 * Whole days a request has been open on the as-of date (A-4.1).
 * Both sides are UTC: counts.js builds createdStamp with Date.UTC, and an ISO date parses as UTC midnight.
 */
export function openAgeDays(createdStamp: number | null, asOf: string): number | null {
  const end = Date.parse(asOf);
  if (createdStamp === null || Number.isNaN(end)) return null;
  return Math.round((end - createdStamp) / DAY_MS);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function formatIsoDateUtc(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return isoDate;
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
}

function formatUtcHhMm(totalMinutes: number): string {
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function isOpenRequest(row: Request): boolean {
  return row.closed.trim() === "";
}

function resolveAsOf(requests: Request[]): {asOf: string; asOfReason: string; asOfStamp: number | null} {
  let maxClosed: number | null = null;
  let maxCreated: number | null = null;

  for (const row of requests) {
    const closedStamp = parseTimestamp(row.closed);
    if (closedStamp !== null && (maxClosed === null || closedStamp > maxClosed)) {
      maxClosed = closedStamp;
    }
    if (row.createdStamp !== null && (maxCreated === null || row.createdStamp > maxCreated)) {
      maxCreated = row.createdStamp;
    }
  }

  if (maxClosed !== null) {
    return {
      asOf: new Date(maxClosed).toISOString().slice(0, 10),
      asOfReason: "Latest closed date in the file (no export date given)",
      asOfStamp: maxClosed,
    };
  }
  if (maxCreated !== null) {
    return {
      asOf: new Date(maxCreated).toISOString().slice(0, 10),
      asOfReason: "No closed dates in the file; using the latest created date",
      asOfStamp: maxCreated,
    };
  }
  return {
    asOf: "",
    asOfReason: "No closed or created dates in the file",
    asOfStamp: null,
  };
}

function mergeExcludeFlags(overrides?: Partial<Record<TrustKind, boolean>>): Record<TrustKind, boolean> {
  const merged: Record<TrustKind, boolean> = {...DEFAULT_EXCLUDE};
  if (!overrides) return merged;
  for (const [key, value] of Object.entries(overrides)) {
    if (typeof value === "boolean" && key in merged) {
      merged[key as TrustKind] = value;
    }
  }
  return merged;
}

function maxNumber(values: number[]): number {
  let best = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i] > best) best = values[i];
  }
  return best;
}

function buildBoroughs(rows: Request[]): Borough[] {
  const byBorough = new Map<string, Request[]>();
  for (const row of rows) {
    if (!row.borough || !(row.borough in POPULATION_2020)) continue;
    const list = byBorough.get(row.borough);
    if (list) list.push(row);
    else byBorough.set(row.borough, [row]);
  }

  const boroughs: Borough[] = [];
  for (const name of Object.keys(POPULATION_2020).sort(compareText)) {
    const bRows = byBorough.get(name);
    if (!bRows || bRows.length === 0) continue;
    const population = POPULATION_2020[name];
    const total = bRows.length;
    let nonNypd = 0;
    let open = 0;
    for (const row of bRows) {
      if (row.agency !== "NYPD") nonNypd++;
      if (isOpenRequest(row)) open++;
    }
    boroughs.push({
      name,
      population,
      total,
      per100k: round1((total / population) * 100_000),
      per100kExcludingNypd: round1((nonNypd / population) * 100_000),
      open,
    });
  }
  return boroughs;
}

function buildAgencies(
  rows: Request[],
  asOfStamp: number | null,
  includeClosedBefore: boolean,
  includeClosedSame: boolean,
  closedBeforeIds: Set<string>,
  closedSameIds: Set<string>,
): Agency[] {
  const byAgency = new Map<string, Request[]>();
  for (const row of rows) {
    if (!row.agency) continue;
    const list = byAgency.get(row.agency);
    if (list) list.push(row);
    else byAgency.set(row.agency, [row]);
  }

  const agencies: Agency[] = [];
  for (const [code, aRows] of byAgency.entries()) {
    const total = aRows.length;
    let open = 0;
    const closeHours: number[] = [];
    const openAges: number[] = [];

    for (const row of aRows) {
      if (isOpenRequest(row)) {
        open++;
        if (asOfStamp !== null && row.createdStamp !== null) {
          openAges.push((asOfStamp - row.createdStamp) / DAY_MS);
        }
      } else if (row.elapsed !== null && Number.isFinite(row.elapsed)) {
        closeHours.push(row.elapsed);
      } else if (
        (includeClosedBefore && closedBeforeIds.has(row.id)) ||
        (includeClosedSame && closedSameIds.has(row.id))
      ) {
        closeHours.push(0);
      }
    }

    const medianHours = closeHours.length ? median(closeHours) : null;
    agencies.push({
      code,
      name: AGENCY_NAMES[code] ?? code,
      total,
      open,
      openShare: round3(open / total),
      medianCloseHours: medianHours !== null ? round1(medianHours) : null,
      oldestOpenDays: openAges.length ? round1(maxNumber(openAges)) : null,
    });
  }

  agencies.sort((a, b) => b.open - a.open || b.total - a.total || compareText(a.code, b.code));
  return agencies;
}

function buildCells(rows: Request[], asOfStamp: number | null): Cell[] {
  const byCell = new Map<string, {borough: string; agency: string; rows: Request[]}>();
  for (const row of rows) {
    if (!row.borough || row.borough === NO_BOROUGH || !row.agency) continue;
    const key = `${row.borough}\0${row.agency}`;
    const existing = byCell.get(key);
    if (existing) existing.rows.push(row);
    else byCell.set(key, {borough: row.borough, agency: row.agency, rows: [row]});
  }

  const sortedGroups = [...byCell.values()].sort(
    (a, b) => compareText(a.borough, b.borough) || compareText(a.agency, b.agency),
  );

  return sortedGroups.map(({borough, agency, rows: cRows}) => {
    const total = cRows.length;
    const openIds: string[] = [];
    const openAges: number[] = [];

    for (const row of cRows) {
      if (isOpenRequest(row)) {
        openIds.push(row.id);
        if (asOfStamp !== null && row.createdStamp !== null) {
          openAges.push((asOfStamp - row.createdStamp) / DAY_MS);
        }
      }
    }

    const open = openIds.length;
    const medianAge = openAges.length ? median(openAges) : null;
    const medianOpenAgeDays = medianAge !== null ? round1(medianAge) : null;

    let health = 1;
    if (open > 0) {
      const openShare = open / total;
      const agePart = medianOpenAgeDays !== null ? Math.min(medianOpenAgeDays / HEALTH_AGE_CAP_DAYS, 1) : 0;
      health = Math.max(0, Math.min(1, round3(1 - (0.5 * openShare + 0.5 * agePart))));
    }

    return {
      borough,
      agency,
      total,
      open,
      medianOpenAgeDays,
      health,
      openIds,
    };
  });
}

function buildLookFirst(agencies: Agency[], rows: Request[], asOf: string): LookFirst | null {
  const withOpen = agencies
    .filter(a => a.open > 0)
    .sort((a, b) => b.open - a.open || b.openShare - a.openShare || compareText(a.code, b.code));

  const top = withOpen[0];
  if (!top) return null;

  const openRows: Request[] = [];
  const problemCounts = new Map<string, number>();
  for (const row of rows) {
    if (row.agency === top.code && isOpenRequest(row)) {
      openRows.push(row);
      if (row.problem) {
        problemCounts.set(row.problem, (problemCounts.get(row.problem) ?? 0) + 1);
      }
    }
  }

  const topProblems = [...problemCounts.entries()]
    .map(([label, count]) => ({label, count}))
    .sort((a, b) => b.count - a.count || compareText(a.label, b.label));
  const topProblem = topProblems[0];

  const openFmt = INT_FMT.format(top.open);
  const reqWord = top.open === 1 ? "request" : "requests";
  const headline = asOf
    ? `${top.name}: ${openFmt} ${reqWord} with no closed date as of ${formatIsoDateUtc(asOf)}`
    : `${top.name}: ${openFmt} ${reqWord} with no closed date`;

  const pct = Math.round((top.open / top.total) * 100);
  const problemLead = topProblem ? `${INT_FMT.format(topProblem.count)} of them are ${topProblem.label}. ` : "";
  let detail = `${problemLead}${top.name} has ${pct}% of its requests still open, the largest open backlog of any agency by count.`;

  const higherShare = withOpen
    .filter(a => a.code !== top.code && a.total >= MIN_TOTAL_FOR_SHARE && a.openShare > top.openShare)
    .sort((a, b) => b.openShare - a.openShare || b.open - a.open || compareText(a.code, b.code))[0];

  if (higherShare) {
    const sharePct = Math.round((higherShare.open / higherShare.total) * 100);
    detail += ` ${higherShare.name} has a higher share (${sharePct}%) but fewer open requests (${INT_FMT.format(higherShare.open)}).`;
  }

  return {
    agency: top.code,
    headline,
    detail,
    requestIds: openRows.map(r => r.id),
  };
}

function buildLimits(rows: Request[], days: string[]): string[] {
  const limits: string[] = [];

  let earliestMin: number | null = null;
  let latestMin: number | null = null;
  const agencyCounts = new Map<string, number>();
  let noBoroughCount = 0;

  for (const row of rows) {
    if (row.createdStamp !== null) {
      const d = new Date(row.createdStamp);
      const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
      if (earliestMin === null || mins < earliestMin) earliestMin = mins;
      if (latestMin === null || mins > latestMin) latestMin = mins;
    }
    if (row.agency) {
      agencyCounts.set(row.agency, (agencyCounts.get(row.agency) ?? 0) + 1);
    }
    if (row.borough === NO_BOROUGH) {
      noBoroughCount++;
    }
  }

  if (days.length > 0 && earliestMin !== null && latestMin !== null) {
    const dayWord = days.length === 1 ? "day" : "days";
    const span = `${formatIsoDateUtc(days[0])} to ${formatIsoDateUtc(days[days.length - 1])}`;
    const timePhrase =
      earliestMin <= 60 && latestMin >= 23 * 60
        ? "at all hours of the day"
        : `between ${formatUtcHhMm(earliestMin)} and ${formatUtcHhMm(latestMin)} each day`;
    limits.push(`Only ${INT_FMT.format(days.length)} ${dayWord} of requests (${span}), created ${timePhrase}.`);
  } else {
    limits.push("No valid request dates were found in this file.");
  }

  if (rows.length > 0 && agencyCounts.size > 0) {
    let topCode = "";
    let topCount = -1;
    for (const [code, count] of agencyCounts.entries()) {
      if (count > topCount) {
        topCode = code;
        topCount = count;
      }
    }
    const topName = AGENCY_NAMES[topCode] ?? topCode;
    const pct = Math.round((topCount / rows.length) * 100);
    limits.push(
      `The biggest agency, ${topCode} (${topName}), is ${pct}% of rows (${INT_FMT.format(topCount)} of ${INT_FMT.format(rows.length)}), so it shapes the raw counts.`,
    );
  }

  limits.push("No addresses or coordinates, so we cannot say where inside a borough problems are.");
  limits.push("Shows that a backlog exists, not why it exists.");

  if (noBoroughCount > 0) {
    const noun = noBoroughCount === 1 ? "row has" : "rows have";
    const pron = noBoroughCount === 1 ? "it counts" : "they count";
    limits.push(
      `${INT_FMT.format(noBoroughCount)} ${noun} no borough; ${pron} in agency totals but not in borough numbers.`,
    );
  }

  return limits;
}

/**
 * Computes the complete Summary from parsed requests using documented rules (D-10..D-21).
 */
export function analyze(requests: Request[], sourceName: string, options: AnalyzeOptions = {}): Summary {
  const skipped = options.skipped ?? [];
  const excludeMap = mergeExcludeFlags(options.exclude);

  const rawTrust = detectTrustIssues(requests, skipped);
  const trust: TrustIssue[] = rawTrust.map(issue => ({
    ...issue,
    excluded: issue.kind in excludeMap ? excludeMap[issue.kind as TrustKind] : issue.excluded,
  }));

  const byKind = new Map(trust.map(t => [t.kind, t]));
  const closedBeforeIds = new Set(byKind.get("closed-before-created")?.requestIds ?? []);
  const closedSameIds = new Set(byKind.get("closed-same-second")?.requestIds ?? []);
  const mismatchIds = new Set(byKind.get("status-date-mismatch")?.requestIds ?? []);

  const excludeMismatch = excludeMap["status-date-mismatch"];
  const excludeNoBorough = excludeMap["no-borough"];
  const includeClosedBefore = !excludeMap["closed-before-created"];
  const includeClosedSame = !excludeMap["closed-same-second"];

  const activeRows = requests.filter(row => {
    if (excludeMismatch && mismatchIds.has(row.id)) return false;
    if (excludeNoBorough && row.borough === NO_BOROUGH) return false;
    return true;
  });

  const {asOf, asOfReason, asOfStamp} = resolveAsOf(requests);

  const daySet = new Set<string>();
  for (const row of requests) {
    if (row.day) daySet.add(row.day);
  }
  const days = [...daySet].sort(compareText);

  const boroughs = buildBoroughs(activeRows);
  const agencies = buildAgencies(
    activeRows,
    asOfStamp,
    includeClosedBefore,
    includeClosedSame,
    closedBeforeIds,
    closedSameIds,
  );
  const cells = buildCells(activeRows, asOfStamp);
  const lookFirst = buildLookFirst(agencies, activeRows, asOf);
  const limits = buildLimits(activeRows, days);

  return {
    source: {
      name: sourceName,
      rowsRead: requests.length,
      rowsSkipped: skipped.length,
      asOf,
      asOfReason,
      days,
    },
    boroughs,
    agencies,
    cells,
    lookFirst,
    trust,
    limits,
  };
}
