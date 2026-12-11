// Builds the Data Check view model from Summary, parsed rows, and skipped CSV lines.
// Pure functions only so every derived number can be tested without a browser.
import {DEFAULT_EXCLUDE, analyze} from "../analysis";
import {AGENCY_NAMES, type Agency, type Request, type Summary, type TrustIssue, type TrustKind} from "../contract";
import type {SkippedRow} from "../data/load";
import {fmt, formatDay, titleCase, trustIssueCount} from "./morning";

export interface SkippedGroup {
  reason: string;
  count: number;
  lines: number[];
}

export interface TopAgencyShare {
  code: string;
  name: string;
  total: number;
  sharePct: number;
}

export interface DataCheckStats {
  sourceName: string;
  rowsRead: number;
  rowsSkipped: number;
  days: string[];
  daysCount: number;
  daysLabel: string;
  asOf: string;
  asOfFormatted: string;
  asOfReason: string;
  topAgency: TopAgencyShare | null;
}

export interface DataCheckIssueView {
  kind: TrustIssue["kind"];
  label: string;
  /** Short category used in the card index, e.g. "Dates". */
  category: string;
  count: number;
  requestIds: string[];
  excluded: boolean;
  excludedByDefault: boolean;
  explanation: string;
  defaultNote: string;
}

export interface DataCheckHeader {
  /** e.g. "95 rows flagged in 4 issues (7 carry two flags); 2 issues left out of the numbers by default". */
  sentence: string;
  flaggedCount: number;
  issueCount: number;
  leftOutByDefault: number;
  /** Unique request IDs across flagged issues (skipped line numbers are not request IDs). */
  copyableIds: string[];
}

export interface ImpactDelta {
  label: string;
  before: string;
  after: string;
}

export interface ImpactPreview {
  kind: string;
  /** Deltas that actually change, at most four. Empty when flipping changes nothing. */
  deltas: ImpactDelta[];
}

export type EvidenceField = "id" | "agency" | "created" | "closed" | "status" | "borough" | "problem";

export interface EvidenceColumn {
  field: EvidenceField;
  label: string;
}

export interface EvidenceRow {
  id: string;
  values: Record<EvidenceField, string>;
}

export interface DepartmentShare {
  code: string;
  name: string;
  count: number;
  share: number;
}

export interface DepartmentBreakdown {
  total: number;
  top: DepartmentShare[];
  otherCount: number;
}

export interface ResetChange {
  kind: string;
  included: boolean;
}

export interface DataCheckView {
  stats: DataCheckStats;
  issueCount: number;
  flaggedCount: number;
  issues: DataCheckIssueView[];
  activeIssues: DataCheckIssueView[];
  clearIssues: DataCheckIssueView[];
  skippedRows: SkippedRow[];
  skippedGroups: SkippedGroup[];
  limits: string[];
  header: DataCheckHeader;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ISSUE_CATEGORY: Record<string, string> = {
  "closed-before-created": "Dates",
  "closed-same-second": "Dates",
  "status-date-mismatch": "Status",
  "no-borough": "Location",
  "skipped-row": "File",
};

const ISSUE_EXPLANATIONS: Record<string, string> = {
  "closed-before-created":
    "The closed timestamp is earlier than the created timestamp, so close duration would be negative. Left out of close-time figures by default.",
  "closed-same-second":
    "Created and closed at the exact same second, which usually points to an automatic or administrative close rather than field work. Left out of close-time figures by default.",
  "status-date-mismatch":
    "Status still says open or in progress even though a closed date is filled in. Counted as closed because a closed date is present.",
  "no-borough":
    "Borough is blank or Unspecified. Kept in citywide totals, but left out of borough-by-borough comparisons and per-100k rates.",
  "skipped-row":
    "Malformed CSV lines that could not be parsed into columns. Left out of all counts and listed with their line numbers.",
};

/** Plain-English explanation for a trust issue kind. */
export function describeTrustIssue(kind: string, excludedByDefault: boolean): string {
  const known = ISSUE_EXPLANATIONS[kind];
  if (known) return known;
  return excludedByDefault
    ? "Flagged during file checks and left out of the numbers by default."
    : "Flagged during file checks and kept in the numbers by default.";
}

function formatDayNoYear(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]}`;
}

/** Formats ISO date coverage into a concise human-readable label. */
export function formatDaysLabel(days: string[]): string {
  const unique = [...new Set(days.filter(Boolean))].sort();
  if (unique.length === 0) return "no dates recorded";
  if (unique.length === 1) return formatDay(unique[0]);

  if (unique.length <= 5) {
    const parts = unique.map(d => d.split("-").map(Number));
    const allValid = parts.every(([y, m, d]) => y > 0 && m >= 1 && m <= 12 && d >= 1 && d <= 31);
    if (allValid) {
      const sameYear = parts.every(([y]) => y === parts[0][0]);
      const sameMonth = sameYear && parts.every(([, m]) => m === parts[0][1]);
      if (sameMonth) {
        return `${parts.map(([, , d]) => d).join(", ")} ${MONTHS[parts[0][1] - 1]} ${parts[0][0]}`;
      }
      if (sameYear) {
        const lastIdx = unique.length - 1;
        return unique.map((iso, i) => (i === lastIdx ? formatDay(iso) : formatDayNoYear(iso))).join(", ");
      }
    }
    return unique.map(formatDay).join(", ");
  }

  const first = unique[0];
  const last = unique[unique.length - 1];
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${sameYear ? formatDayNoYear(first) : formatDay(first)} – ${formatDay(last)}`;
}

/** Groups skipped CSV rows by their parse error reason, ordered by frequency then reason text. */
export function groupSkippedRows(skipped: SkippedRow[]): SkippedGroup[] {
  const byReason = new Map<string, number[]>();
  for (const row of skipped) {
    const lines = byReason.get(row.reason) ?? [];
    lines.push(row.line);
    byReason.set(row.reason, lines);
  }
  return [...byReason.entries()]
    .map(([reason, lines]) => {
      const sortedLines = [...lines].sort((a, b) => a - b);
      return {reason, count: sortedLines.length, lines: sortedLines};
    })
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

function findTopAgencyShare(summary: Summary, requests: Request[]): TopAgencyShare | null {
  const denominator = summary.source.rowsRead > 0 ? summary.source.rowsRead : requests.length;
  if (denominator <= 0) return null;

  if (summary.agencies.length > 0) {
    const top = [...summary.agencies].sort((a, b) => b.total - a.total || a.code.localeCompare(b.code))[0];
    if (top && top.total > 0) {
      return {
        code: top.code,
        name: top.name,
        total: top.total,
        sharePct: Math.round((top.total / denominator) * 100),
      };
    }
  }

  if (requests.length === 0) return null;
  const counts = new Map<string, number>();
  for (const r of requests) {
    if (r.agency) counts.set(r.agency, (counts.get(r.agency) ?? 0) + 1);
  }
  const topEntry = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (!topEntry) return null;
  return {
    code: topEntry[0],
    name: topEntry[0],
    total: topEntry[1],
    sharePct: Math.round((topEntry[1] / denominator) * 100),
  };
}

/** Builds the complete view model for the Data Check page from live props. */
export function buildDataCheckView(
  summary: Summary,
  requests: Request[],
  skipped: SkippedRow[],
): DataCheckView {
  const sortedSkipped = [...skipped].sort((a, b) => a.line - b.line);
  const issues: DataCheckIssueView[] = summary.trust.map(item => {
    const excludedByDefault =
      item.kind in DEFAULT_EXCLUDE ? DEFAULT_EXCLUDE[item.kind as TrustKind] : item.excluded;
    return {
      kind: item.kind,
      label: item.label,
      category: ISSUE_CATEGORY[item.kind] ?? "Issue",
      count: item.count,
      requestIds: item.requestIds,
      excluded: item.excluded,
      excludedByDefault,
      explanation: describeTrustIssue(item.kind, excludedByDefault),
      defaultNote: excludedByDefault ? "Excluded by default" : "Included by default",
    };
  });

  const activeIssues = issues.filter(i => i.count > 0);
  const clearIssues = issues.filter(i => i.count === 0);
  const flaggedCount = activeIssues.reduce((sum, item) => sum + item.count, 0);

  const leftOutByDefault = activeIssues.filter(i => i.excludedByDefault).length;
  const issueWord = activeIssues.length === 1 ? "issue" : "issues";
  const leftWord = leftOutByDefault === 1 ? "issue" : "issues";
  const leftPart =
    leftOutByDefault === 0
      ? "none left out of the numbers by default"
      : `${fmt.format(leftOutByDefault)} ${leftWord} left out of the numbers by default`;
  // A request can carry two flags (e.g. same-second close and a status mismatch), so the header counts
  // distinct requests, plus skipped lines, which have no request ID. It matches "Copy all N IDs".
  const copyableIds = uniqueRequestIds(activeIssues.filter(i => i.kind !== "skipped-row"));
  const skippedCount = activeIssues.find(i => i.kind === "skipped-row")?.count ?? 0;
  const flaggedRows = copyableIds.length + skippedCount;
  const doubled = flaggedCount - flaggedRows;
  const doubledPart = doubled > 0 ? ` (${fmt.format(doubled)} carry two flags)` : "";
  const header: DataCheckHeader = {
    sentence: `${fmt.format(flaggedRows)} rows flagged in ${fmt.format(activeIssues.length)} ${issueWord}${doubledPart}; ${leftPart}`,
    flaggedCount: flaggedRows,
    issueCount: trustIssueCount(summary),
    leftOutByDefault,
    copyableIds,
  };

  return {
    header,
    stats: {
      sourceName: summary.source.name,
      rowsRead: summary.source.rowsRead,
      rowsSkipped: sortedSkipped.length,
      days: summary.source.days,
      daysCount: summary.source.days.length,
      daysLabel: formatDaysLabel(summary.source.days),
      asOf: summary.source.asOf,
      asOfFormatted: summary.source.asOf ? formatDay(summary.source.asOf) : "Not set",
      asOfReason: summary.source.asOfReason,
      topAgency: findTopAgencyShare(summary, requests),
    },
    issueCount: trustIssueCount(summary),
    flaggedCount,
    issues,
    activeIssues,
    clearIssues,
    skippedRows: sortedSkipped,
    skippedGroups: groupSkippedRows(sortedSkipped),
    limits: summary.limits,
  };
}

/** Unique request IDs across the given issues, in first-seen order. */
export function uniqueRequestIds(issues: Pick<DataCheckIssueView, "requestIds">[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const issue of issues) {
    for (const id of issue.requestIds) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

/** Columns that best explain each kind of flagged row. */
export function evidenceColumns(kind: string): EvidenceColumn[] {
  const id: EvidenceColumn = {field: "id", label: "ID"};
  const agency: EvidenceColumn = {field: "agency", label: "Department"};
  const created: EvidenceColumn = {field: "created", label: "Created"};
  const closed: EvidenceColumn = {field: "closed", label: "Closed"};
  switch (kind) {
    case "closed-before-created":
    case "closed-same-second":
      return [id, agency, created, closed];
    case "status-date-mismatch":
      return [id, agency, {field: "status", label: "Status"}, closed];
    case "no-borough":
      return [id, agency, {field: "borough", label: "Borough"}, {field: "status", label: "Status"}];
    default:
      return [id, agency, {field: "problem", label: "Problem"}, {field: "status", label: "Status"}];
  }
}

/** Looks up the first `limit` flagged rows by ID, skipping IDs that are not in the file. */
export function buildEvidenceRows(
  kind: string,
  requestIds: string[],
  requests: Request[],
  limit = Number.POSITIVE_INFINITY,
): EvidenceRow[] {
  if (kind === "skipped-row") return [];
  const byId = new Map<string, Request>();
  for (const row of requests) byId.set(row.id, row);
  const out: EvidenceRow[] = [];
  for (const id of requestIds) {
    if (out.length >= limit) break;
    const row = byId.get(id);
    if (!row) continue;
    out.push({
      id,
      values: {
        id,
        agency: row.agency || "Blank",
        created: row.created || "Blank",
        closed: row.closed.trim() ? row.closed : "no closed date",
        status: row.status || "Blank",
        borough: row.borough ? titleCase(row.borough) : "Blank",
        problem: row.problem || "Blank",
      },
    });
  }
  return out;
}

/** Counts flagged rows by department (agency code), largest first, with the top N named. */
export function buildDepartmentBreakdown(
  requestIds: string[],
  requests: Request[],
  top = 3,
): DepartmentBreakdown {
  const byId = new Map<string, Request>();
  for (const row of requests) byId.set(row.id, row);
  const counts = new Map<string, number>();
  let total = 0;
  for (const id of requestIds) {
    const row = byId.get(id);
    if (!row || !row.agency) continue;
    counts.set(row.agency, (counts.get(row.agency) ?? 0) + 1);
    total++;
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const shares = sorted.map(([code, count]) => ({
    code,
    name: AGENCY_NAMES[code] ?? code,
    count,
    share: total > 0 ? count / total : 0,
  }));
  const topItems = shares.slice(0, top);
  const otherCount = shares.slice(top).reduce((sum, item) => sum + item.count, 0);
  return {total, top: topItems, otherCount};
}

function totalCounted(summary: Summary): number {
  return summary.agencies.reduce((sum, a) => sum + a.total, 0);
}

function totalOpen(summary: Summary): number {
  return summary.agencies.reduce((sum, a) => sum + a.open, 0);
}

/** Median close time as shown on the page; compared as text so only visible changes count. */
export function formatMedianHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "none yet";
  return `${hours.toFixed(1)} h`;
}

const NO_AGENCY: Agency = {code: "", name: "", total: 0, open: 0, openShare: 0, medianCloseHours: null, oldestOpenDays: null};

/** Lists only the numbers that differ between two summaries, most important first, at most four. */
export function summaryDeltas(before: Summary, after: Summary): ImpactDelta[] {
  const deltas: ImpactDelta[] = [];

  const countedBefore = totalCounted(before);
  const countedAfter = totalCounted(after);
  if (countedBefore !== countedAfter) {
    deltas.push({label: "Requests counted", before: fmt.format(countedBefore), after: fmt.format(countedAfter)});
  }
  const openBefore = totalOpen(before);
  const openAfter = totalOpen(after);
  if (openBefore !== openAfter) {
    deltas.push({label: "With no closed date", before: fmt.format(openBefore), after: fmt.format(openAfter)});
  }

  const beforeByCode = new Map(before.agencies.map(a => [a.code, a]));
  const afterByCode = new Map(after.agencies.map(a => [a.code, a]));
  const codes = [...new Set([...beforeByCode.keys(), ...afterByCode.keys()])].sort();
  const changedAgencies = codes
    .map(code => {
      const b = beforeByCode.get(code) ?? {...NO_AGENCY, code};
      const a = afterByCode.get(code) ?? {...NO_AGENCY, code};
      return {
        code,
        name: a.name || b.name || AGENCY_NAMES[code] || code,
        b,
        a,
        dTotal: Math.abs(a.total - b.total),
        dOpen: Math.abs(a.open - b.open),
        dMedian: formatMedianHours(b.medianCloseHours) !== formatMedianHours(a.medianCloseHours),
      };
    })
    .filter(x => x.dTotal > 0 || x.dOpen > 0 || x.dMedian)
    .sort((x, y) => y.dTotal - x.dTotal || y.dOpen - x.dOpen || x.code.localeCompare(y.code));

  const lead = changedAgencies[0];
  if (lead) {
    if (lead.dTotal > 0) {
      deltas.push({label: `${lead.name} requests counted`, before: fmt.format(lead.b.total), after: fmt.format(lead.a.total)});
    }
    if (lead.dOpen > 0) {
      deltas.push({label: `${lead.name} with no closed date`, before: fmt.format(lead.b.open), after: fmt.format(lead.a.open)});
    }
    if (lead.dMedian) {
      deltas.push({
        label: `${lead.name} median close time`,
        before: formatMedianHours(lead.b.medianCloseHours),
        after: formatMedianHours(lead.a.medianCloseHours),
      });
    }
  }

  const beforeLook = before.lookFirst?.agency ?? null;
  const afterLook = after.lookFirst?.agency ?? null;
  if (beforeLook !== afterLook) {
    const nameOf = (code: string | null) => (code ? (AGENCY_NAMES[code] ?? code) : "none");
    deltas.push({label: "Look here first", before: nameOf(beforeLook), after: nameOf(afterLook)});
  }

  const beforeBoroughs = new Map(before.boroughs.map(b => [b.name, b.total]));
  const boroughChanges = after.boroughs
    .map(b => ({name: b.name, diff: Math.abs(b.total - (beforeBoroughs.get(b.name) ?? 0)), before: beforeBoroughs.get(b.name) ?? 0, after: b.total}))
    .filter(b => b.diff > 0)
    .sort((x, y) => y.diff - x.diff || x.name.localeCompare(y.name));
  const topBorough = boroughChanges[0];
  if (topBorough) {
    deltas.push({
      label: `${titleCase(topBorough.name)} requests counted`,
      before: fmt.format(topBorough.before),
      after: fmt.format(topBorough.after),
    });
  }

  return deltas.slice(0, 4);
}

/**
 * What the numbers would say if this issue's switch were flipped from its current state.
 * Runs analyze() once; callers should memoise per (summary, requests, skipped).
 */
export function buildImpactPreview(
  summary: Summary,
  requests: Request[],
  skipped: SkippedRow[],
  kind: string,
): ImpactPreview {
  const target = summary.trust.find(t => t.kind === kind);
  if (!target || kind === "skipped-row") return {kind, deltas: []};
  const exclude = Object.fromEntries(summary.trust.map(t => [t.kind, t.excluded])) as Partial<Record<TrustKind, boolean>>;
  exclude[kind as TrustKind] = !target.excluded;
  const flipped = analyze(requests, summary.source.name, {exclude, skipped});
  return {kind, deltas: summaryDeltas(summary, flipped)};
}

/** Issues whose switch differs from its default, with the value that restores the default. */
export function resetChanges(issues: Pick<DataCheckIssueView, "kind" | "excluded" | "excludedByDefault">[]): ResetChange[] {
  return issues
    .filter(i => i.kind !== "skipped-row" && i.excluded !== i.excludedByDefault)
    .map(i => ({kind: i.kind, included: !i.excludedByDefault}));
}

/** Department breakdown is shown as "HPD 25 · DOT 6 · …"; this formats one piece of that line. */
export function formatDepartmentChip(item: DepartmentShare): string {
  return `${item.code} ${fmt.format(item.count)}`;
}
