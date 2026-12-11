import {openAgeDays} from "../analysis";
import {AGENCY_NAMES, type Request} from "../contract";
import {formatProblemLabel} from "./catalog";

export const NYC_BOROUGHS = [
  "BRONX",
  "BROOKLYN",
  "MANHATTAN",
  "QUEENS",
  "STATEN ISLAND",
] as const;

export interface SampleWindow {
  asOf: string;
  days: string[];
  dayCount: number;
  totalRows: number;
  agencyCount: number;
}

export interface ExpectationStats {
  agency: string;
  agencyName: string;
  borough: string;
  scopeLabel: string;
  totalRequests: number;
  openRequests: number;
  closedValidCount: number;
  medianCloseHours: number | null;
  citywideMedianCloseHours: number | null;
  typicalOpenAgeDays: number | null;
  olderThanPct: number | null;
  asOf: string;
  dayCount: number;
  caveat: string;
}

export interface Real311TrackResult {
  request: Request;
  agencyName: string;
  isOpen: boolean;
  openDays: number | null;
  stage: "received" | "with_department" | "closed";
  expectations: ExpectationStats;
}

export interface BoroughTopProblem {
  problem: string;
  displayProblem: string;
  agency: string;
  agencyName: string;
  openCount: number;
  typicalOpenAgeDays: number | null;
}

export interface BoroughDepartmentPace {
  agency: string;
  agencyName: string;
  total: number;
  open: number;
  closedValidCount: number;
  medianCloseHours: number | null;
}

export interface BoroughPublicView {
  borough: string;
  totalRequests: number;
  openRequests: number;
  topOpenProblems: BoroughTopProblem[];
  departments: BoroughDepartmentPace[];
  asOf: string;
  dayCount: number;
  caveat: string;
}

export function isRowOpen(row: Pick<Request, "closed">): boolean {
  return (row.closed ?? "").trim() === "";
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function titleBorough(borough: string): string {
  const upper = borough.trim().toUpperCase();
  if (upper === "UNSPECIFIED" || upper === "NO BOROUGH GIVEN" || !upper) {
    return "Unspecified borough";
  }
  return upper.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
}

export function formatDuration(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "No closed sample";
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min`;
  }
  if (hours < 48) {
    const rounded = hours < 10 ? hours.toFixed(1) : Math.round(hours).toString();
    return `${rounded} hours`;
  }
  const days = hours / 24;
  return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
}

export function deriveSampleWindow(
  requests: Request[],
  fallbackAsOf = "2026-12-04",
): SampleWindow {
  let maxClosedMs = -Infinity;
  const daysSet = new Set<string>();
  const agenciesSet = new Set<string>();

  for (const row of requests) {
    if (row.day) daysSet.add(row.day);
    if (row.agency && row.agency in AGENCY_NAMES) agenciesSet.add(row.agency);
    if (row.createdStamp !== null && row.elapsed !== null && row.elapsed > 0) {
      const closedMs = row.createdStamp + row.elapsed * 3_600_000;
      if (closedMs > maxClosedMs) maxClosedMs = closedMs;
    }
  }

  const days = [...daysSet].sort();
  const asOf =
    Number.isFinite(maxClosedMs) && maxClosedMs > 0
      ? new Date(maxClosedMs).toISOString().slice(0, 10)
      : fallbackAsOf;

  return {
    asOf,
    days,
    dayCount: days.length || 4,
    totalRows: requests.length,
    agencyCount: agenciesSet.size,
  };
}

export function computeExpectations(
  requests: Request[],
  params: {
    agency: string;
    borough: string;
    asOf: string;
    dayCount?: number;
    targetCreatedStamp?: number | null;
    targetOpenAgeDays?: number | null;
  },
): ExpectationStats {
  const agency = params.agency.trim().toUpperCase();
  const rawBorough = params.borough.trim().toUpperCase();
  const hasSpecificBorough = (NYC_BOROUGHS as readonly string[]).includes(rawBorough);
  const borough = hasSpecificBorough ? rawBorough : "UNSPECIFIED";
  const scopeLabel = hasSpecificBorough ? `in ${titleBorough(borough)}` : "across New York City";

  const scoped = requests.filter(
    row => row.agency === agency && (!hasSpecificBorough || row.borough === borough),
  );
  const agencyAll = requests.filter(row => row.agency === agency);

  const openRows = scoped.filter(isRowOpen);
  const closeHours = scoped
    .map(row => row.elapsed)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  const citywideCloseHours = agencyAll
    .map(row => row.elapsed)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);

  const openAges = openRows
    .map(row => openAgeDays(row.createdStamp, params.asOf))
    .filter((v): v is number => v !== null && Number.isFinite(v));

  let olderThanPct: number | null = null;
  if (openRows.length > 0) {
    if (params.targetCreatedStamp !== undefined && params.targetCreatedStamp !== null) {
      const youngerCount = openRows.filter(
        row => row.createdStamp !== null && row.createdStamp > params.targetCreatedStamp!,
      ).length;
      olderThanPct = Math.round((youngerCount / openRows.length) * 100);
    } else if (params.targetOpenAgeDays !== undefined && params.targetOpenAgeDays !== null) {
      const youngerCount = openAges.filter(age => age < params.targetOpenAgeDays!).length;
      olderThanPct = Math.round((youngerCount / openRows.length) * 100);
    }
  }

  const dayCount = params.dayCount ?? (deriveSampleWindow(requests, params.asOf).dayCount || 4);

  return {
    agency,
    agencyName: AGENCY_NAMES[agency] ?? agency,
    borough,
    scopeLabel,
    totalRequests: scoped.length,
    openRequests: openRows.length,
    closedValidCount: closeHours.length,
    medianCloseHours: computeMedian(closeHours),
    citywideMedianCloseHours: computeMedian(citywideCloseHours),
    typicalOpenAgeDays: computeMedian(openAges),
    olderThanPct,
    asOf: params.asOf,
    dayCount,
    caveat: `Based on ${dayCount} days of August data (first 2,000 rows per morning), measured as of ${params.asOf}.`,
  };
}

export function lookupReal311Request(
  requests: Request[],
  rawId: string,
  asOf: string,
  dayCount?: number,
): Real311TrackResult | null {
  const cleanId = rawId.trim().replace(/^#/, "");
  if (!cleanId) return null;

  const row = requests.find(r => r.id === cleanId);
  if (!row) return null;

  const isOpen = isRowOpen(row);
  const openDays = isOpen ? openAgeDays(row.createdStamp, asOf) : null;
  const stage: Real311TrackResult["stage"] = !isOpen
    ? "closed"
    : /in progress|assigned/i.test(row.status)
      ? "with_department"
      : "received";

  const expectations = computeExpectations(requests, {
    agency: row.agency,
    borough: row.borough,
    asOf,
    dayCount,
    targetCreatedStamp: isOpen ? row.createdStamp : null,
    targetOpenAgeDays: isOpen ? openDays : null,
  });

  return {
    request: row,
    agencyName: AGENCY_NAMES[row.agency] ?? row.agency,
    isOpen,
    openDays,
    stage,
    expectations,
  };
}

export function computeBoroughPublicView(
  requests: Request[],
  borough: string,
  asOf: string,
  dayCount?: number,
): BoroughPublicView {
  const upperBorough = borough.trim().toUpperCase();
  const rows = requests.filter(r => r.borough === upperBorough);
  const openRows = rows.filter(isRowOpen);

  // Top 3 most common problems with no closed date
  const problemGroups = new Map<
    string,
    {problem: string; agencyCounts: Map<string, number>; openCount: number; ages: number[]}
  >();

  for (const row of openRows) {
    let entry = problemGroups.get(row.problem);
    if (!entry) {
      entry = {problem: row.problem, agencyCounts: new Map(), openCount: 0, ages: []};
      problemGroups.set(row.problem, entry);
    }
    entry.openCount += 1;
    entry.agencyCounts.set(row.agency, (entry.agencyCounts.get(row.agency) ?? 0) + 1);
    const age = openAgeDays(row.createdStamp, asOf);
    if (age !== null) entry.ages.push(age);
  }

  const topOpenProblems: BoroughTopProblem[] = [...problemGroups.values()]
    .sort((a, b) => b.openCount - a.openCount || a.problem.localeCompare(b.problem))
    .slice(0, 3)
    .map(entry => {
      const agency =
        [...entry.agencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      return {
        problem: entry.problem,
        displayProblem: formatProblemLabel(entry.problem),
        agency,
        agencyName: AGENCY_NAMES[agency] ?? agency,
        openCount: entry.openCount,
        typicalOpenAgeDays: computeMedian(entry.ages),
      };
    });

  // How long each department typically takes there
  const byDept = new Map<
    string,
    {total: number; open: number; closeHours: number[]}
  >();

  for (const row of rows) {
    if (!(row.agency in AGENCY_NAMES)) continue;
    let dept = byDept.get(row.agency);
    if (!dept) {
      dept = {total: 0, open: 0, closeHours: []};
      byDept.set(row.agency, dept);
    }
    dept.total += 1;
    if (isRowOpen(row)) dept.open += 1;
    if (row.elapsed !== null && Number.isFinite(row.elapsed) && row.elapsed > 0) {
      dept.closeHours.push(row.elapsed);
    }
  }

  const departments: BoroughDepartmentPace[] = [...byDept.entries()]
    .map(([agency, stats]) => ({
      agency,
      agencyName: AGENCY_NAMES[agency] ?? agency,
      total: stats.total,
      open: stats.open,
      closedValidCount: stats.closeHours.length,
      medianCloseHours: computeMedian(stats.closeHours),
    }))
    .sort((a, b) => b.total - a.total || a.agencyName.localeCompare(b.agencyName));

  const resolvedDayCount = dayCount ?? (deriveSampleWindow(requests, asOf).dayCount || 4);

  return {
    borough: upperBorough,
    totalRequests: rows.length,
    openRequests: openRows.length,
    topOpenProblems,
    departments,
    asOf,
    dayCount: resolvedDayCount,
    caveat: `Based on ${resolvedDayCount} days of August data (first 2,000 rows per morning), measured as of ${asOf}.`,
  };
}

/** "2026-12-04" -> "4 Dec 2026" for display; leaves anything else unchanged. */
export function formatAsOf(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}`;
}
