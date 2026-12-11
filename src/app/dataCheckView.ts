// Builds the Data Check view model from Summary, parsed rows, and skipped CSV lines.
// Pure functions only so every derived number can be tested without a browser.
import {DEFAULT_EXCLUDE} from "../analysis";
import type {Request, Summary, TrustIssue, TrustKind} from "../contract";
import type {SkippedRow} from "../data/load";
import {formatDay, trustIssueCount} from "./morning";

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
  count: number;
  requestIds: string[];
  excluded: boolean;
  excludedByDefault: boolean;
  explanation: string;
  defaultNote: string;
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
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

  return {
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
