// Pure view model for the All Requests page: filtering, sorting and labels. No React here.
import {openAgeDays} from "../analysis";
import {AGENCY_NAMES, type Request, type TrustIssue} from "../contract";
import {formatDay} from "./morning";

export type StateFilter = "all" | "open" | "closed";
export type SortKey = "newest" | "oldest" | "longest-open";

export const PAGE_SIZE = 100;

export interface RequestQuery {
  search: string;
  borough: string | null;
  agency: string | null;
  state: StateFilter;
  sort: SortKey;
}

export const DEFAULT_QUERY: RequestQuery = {
  search: "",
  borough: null,
  agency: null,
  state: "all",
  sort: "newest",
};

/** A request is open when no closed date is recorded. */
export function isOpenRequest(row: Request): boolean {
  return (row.closed || "").trim() === "";
}

export function matchesSearch(row: Request, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (needle === "") return true;
  const haystack = [row.id, row.problem, row.agency, AGENCY_NAMES[row.agency] ?? ""];
  return haystack.some(value => (value || "").toLowerCase().includes(needle));
}

/** Oldest-first or newest-first by created stamp; requests with no valid created date go last. */
function byCreated(direction: 1 | -1) {
  return (a: Request, b: Request): number => {
    const sa = a.createdStamp;
    const sb = b.createdStamp;
    if (sa === null && sb === null) return a.id.localeCompare(b.id);
    if (sa === null) return 1;
    if (sb === null) return -1;
    return direction * (sa - sb) || a.id.localeCompare(b.id);
  };
}

export function sortRequests(rows: Request[], sort: SortKey): Request[] {
  if (sort === "newest") return rows.sort(byCreated(-1));
  if (sort === "oldest") return rows.sort(byCreated(1));
  // Longest open: open requests first, the oldest of them at the top. Closed requests follow.
  const oldest = byCreated(1);
  return rows.sort((a, b) => {
    const openA = isOpenRequest(a);
    const openB = isOpenRequest(b);
    if (openA !== openB) return openA ? -1 : 1;
    return oldest(a, b);
  });
}

/** Filter facets. A count for one facet ignores that facet's own filter, so its options stay useful. */
export type Facet = "borough" | "agency" | "state";

/** True when a row passes every filter, optionally leaving one facet out. */
export function passesFilters(row: Request, query: RequestQuery, skip?: Facet): boolean {
  if (skip !== "borough" && query.borough !== null && row.borough !== query.borough) return false;
  if (skip !== "agency" && query.agency !== null && row.agency !== query.agency) return false;
  if (skip !== "state") {
    if (query.state === "open" && !isOpenRequest(row)) return false;
    if (query.state === "closed" && isOpenRequest(row)) return false;
  }
  return matchesSearch(row, query.search);
}

/** Returns a new array of matching rows, sorted. Pure: the input is not changed. */
export function filterRequests(requests: Request[], query: RequestQuery): Request[] {
  return sortRequests(
    requests.filter(row => passesFilters(row, query)),
    query.sort,
  );
}

/** How many rows match, leaving one facet out when given. */
export function countMatching(requests: Request[], query: RequestQuery, skip?: Facet): number {
  let total = 0;
  for (const row of requests) if (passesFilters(row, query, skip)) total += 1;
  return total;
}

/**
 * Per-option counts for one facet, under all the other filters.
 * borough / agency: keyed by the file's value. state: keyed "all", "open", "closed".
 */
export function facetCounts(requests: Request[], query: RequestQuery, facet: Facet): Map<string, number> {
  const counts = new Map<string, number>();
  if (facet === "state") {
    let all = 0;
    let open = 0;
    let closed = 0;
    for (const row of requests) {
      if (!passesFilters(row, query, "state")) continue;
      all += 1;
      if (isOpenRequest(row)) open += 1;
      else closed += 1;
    }
    counts.set("all", all);
    counts.set("open", open);
    counts.set("closed", closed);
    return counts;
  }
  for (const row of requests) {
    if (!passesFilters(row, query, facet)) continue;
    const key = facet === "borough" ? row.borough : row.agency;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The oldest open request's age in whole days (0 when nothing is open). */
export function oldestOpenDays(rows: Request[], asOf: string): number {
  let oldest = 0;
  for (const row of rows) {
    if (!isOpenRequest(row)) continue;
    const days = daysOpen(row, asOf);
    if (days !== null && days > oldest) oldest = days;
  }
  return oldest;
}

/** A 0 to 1 bar fraction: this request's age against the oldest open one. */
export function ageShare(days: number | null, max: number): number {
  if (days === null || max <= 0) return 0;
  return Math.min(1, Math.max(0, days / max));
}

/** Data Check issues grouped by the request ids they touch. */
export function issuesByRequestId(issues: TrustIssue[]): Map<string, TrustIssue[]> {
  const map = new Map<string, TrustIssue[]>();
  for (const issue of issues) {
    for (const id of issue.requestIds) {
      const list = map.get(id) ?? [];
      list.push(issue);
      map.set(id, list);
    }
  }
  return map;
}

/** Real boroughs only: the "No borough given" placeholder is not something to filter by. */
export function boroughOptions(requests: Request[]): string[] {
  const names = requests.map(row => row.borough).filter(name => name && !/^no borough/i.test(name));
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

export function agencyOptions(requests: Request[]): string[] {
  return [...new Set(requests.map(row => row.agency).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Days a request has been open on the file's as-of date, or null when unknown. */
export function daysOpen(row: Request, asOf: string): number | null {
  return openAgeDays(row.createdStamp, asOf);
}

/** "08/21/2026 01:37:15 PM" -> "21 Aug 2026". Falls back to the raw text when the shape is unexpected. */
export function shortDay(text: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec((text || "").trim());
  if (!match) return (text || "").trim();
  return formatDay(`${match[3]}-${match[1]}-${match[2]}`);
}
