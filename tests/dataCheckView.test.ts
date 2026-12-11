import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import mock from "../fixtures/summary.sample.json";
import {parseRequests} from "../src/data/load";
import type {Summary} from "../src/contract";
import {trustIssueCount} from "../src/app/morning";
import {
  buildDataCheckView,
  buildDepartmentBreakdown,
  buildEvidenceRows,
  buildImpactPreview,
  describeTrustIssue,
  evidenceColumns,
  formatDaysLabel,
  groupSkippedRows,
  resetChanges,
  summaryDeltas,
  uniqueRequestIds,
} from "../src/app/dataCheckView";

const sampleCsv = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");
const sampleSummary = mock as unknown as Summary;

describe("A-5.8: dataCheckView view model", () => {
  const {rows: sampleRows, skipped: sampleSkipped} = parseRequests(sampleCsv);
  const view = buildDataCheckView(sampleSummary, sampleRows, sampleSkipped);

  test("derives file stats and top agency share from summary", () => {
    expect(view.stats.sourceName).toBe("NYC Open Data · August request sample");
    expect(view.stats.rowsRead).toBe(8000);
    expect(view.stats.rowsSkipped).toBe(0);
    expect(view.stats.days).toEqual(["2026-08-04", "2026-08-12", "2026-08-21", "2026-08-30"]);
    expect(view.stats.daysCount).toBe(4);
    expect(view.stats.daysLabel).toBe("4, 12, 21, 30 Aug 2026");
    expect(view.stats.asOf).toBe("2026-12-04");
    expect(view.stats.asOfFormatted).toBe("4 Dec 2026");
    expect(view.stats.asOfReason).toBe("Latest closed date in the file (no export date given)");
    expect(view.stats.topAgency).toEqual({
      code: "NYPD",
      name: "Police",
      total: 4550,
      sharePct: 57,
    });
  });

  test("matches trustIssueCount for the dock badge and sums flagged rows", () => {
    expect(view.issueCount).toBe(trustIssueCount(sampleSummary));
    expect(view.issueCount).toBe(4);
    expect(view.flaggedCount).toBe(102);
    expect(view.activeIssues.map(i => i.kind)).toEqual([
      "closed-before-created",
      "closed-same-second",
      "status-date-mismatch",
      "no-borough",
    ]);
    expect(view.clearIssues.map(i => i.kind)).toEqual(["skipped-row"]);
  });

  test("marks default excluded vs included issues and keeps plain honest wording", () => {
    const byKind = Object.fromEntries(view.issues.map(i => [i.kind, i]));

    expect(byKind["closed-before-created"].excludedByDefault).toBe(true);
    expect(byKind["closed-before-created"].defaultNote).toBe("Excluded by default");
    expect(byKind["closed-before-created"].count).toBe(11);
    expect(byKind["closed-before-created"].requestIds).toHaveLength(11);

    expect(byKind["closed-same-second"].excludedByDefault).toBe(true);
    expect(byKind["closed-same-second"].count).toBe(48);

    expect(byKind["status-date-mismatch"].excludedByDefault).toBe(false);
    expect(byKind["status-date-mismatch"].defaultNote).toBe("Included by default");
    expect(byKind["status-date-mismatch"].count).toBe(39);

    expect(byKind["no-borough"].excludedByDefault).toBe(false);
    expect(byKind["no-borough"].count).toBe(4);

    for (const issue of view.issues) {
      expect(issue.explanation.length).toBeGreaterThan(20);
      expect(issue.explanation.toLowerCase()).not.toContain("ignored");
      expect(issue.explanation.toLowerCase()).not.toContain("hazard");
    }
    expect(describeTrustIssue("unknown-future-check", true)).toContain("left out");
  });

  test("preserves excludedByDefault when an issue is toggled", () => {
    const toggled = {
      ...sampleSummary,
      trust: sampleSummary.trust.map(t =>
        t.kind === "status-date-mismatch" ? {...t, excluded: true} : t,
      ),
    };
    const toggledView = buildDataCheckView(toggled, sampleRows, sampleSkipped);
    const mismatch = toggledView.issues.find(i => i.kind === "status-date-mismatch")!;
    expect(mismatch.excluded).toBe(true);
    expect(mismatch.excludedByDefault).toBe(false);
    expect(mismatch.defaultNote).toBe("Included by default");
  });

  test("carries summary.limits directly without hardcoding", () => {
    expect(view.limits).toEqual(sampleSummary.limits);
    expect(view.limits).toHaveLength(5);
  });

  test("groups skipped CSV rows by reason and preserves line order", () => {
    const brokenCsv = readFileSync(new URL("../fixtures/messy/broken-rows.csv", import.meta.url), "utf8");
    const {rows, skipped} = parseRequests(brokenCsv);
    const brokenView = buildDataCheckView(
      {
        ...sampleSummary,
        source: {...sampleSummary.source, name: "broken-rows.csv", rowsRead: rows.length, rowsSkipped: skipped.length},
      },
      rows,
      skipped,
    );

    expect(brokenView.stats.rowsSkipped).toBe(4);
    expect(brokenView.skippedRows.map(r => r.line)).toEqual([3, 5, 7, 9]);
    expect(brokenView.skippedGroups.length).toBeGreaterThan(0);

    const syntheticGroups = groupSkippedRows([
      {line: 12, reason: "Too few columns"},
      {line: 4, reason: "Unclosed quote"},
      {line: 7, reason: "Too few columns"},
    ]);
    expect(syntheticGroups).toEqual([
      {reason: "Too few columns", count: 2, lines: [7, 12]},
      {reason: "Unclosed quote", count: 1, lines: [4]},
    ]);
  });

  test("formats different day-coverage shapes cleanly", () => {
    expect(formatDaysLabel([])).toBe("no dates recorded");
    expect(formatDaysLabel(["2026-08-04"])).toBe("4 Aug 2026");
    expect(formatDaysLabel(["2026-08-30", "2026-08-04"])).toBe("4, 30 Aug 2026");
    expect(formatDaysLabel(["2026-08-30", "2026-09-02"])).toBe("30 Aug, 2 Sep 2026");
    expect(
      formatDaysLabel([
        "2026-11-27",
        "2026-11-28",
        "2026-11-29",
        "2026-11-30",
        "2026-12-01",
        "2026-12-09",
      ]),
    ).toBe("27 Nov – 9 Dec 2026");
  });
});

describe("Data Check tools: impact, evidence, breakdown, reset", () => {
  const {rows, skipped} = parseRequests(sampleCsv);
  const view = buildDataCheckView(sampleSummary, rows, skipped);
  const byKind = Object.fromEntries(view.issues.map(i => [i.kind, i]));

  test("header sentence is built from the data and copy-all ignores skipped line numbers", () => {
    expect(view.header.flaggedCount).toBe(95);
    expect(view.header.copyableIds).toHaveLength(95);
    expect(view.header.sentence).toBe(
      "95 rows flagged in 4 issues (7 carry two flags); 2 issues left out of the numbers by default",
    );
    expect(view.header.copyableIds.length).toBe(new Set(view.header.copyableIds).size);
    expect(view.header.copyableIds.length).toBeGreaterThan(0);
    expect(view.header.copyableIds.length).toBeLessThanOrEqual(102);
  });

  test("impact preview: excluding status-date-mismatch lowers counted requests by 39", () => {
    const preview = buildImpactPreview(sampleSummary, rows, skipped, "status-date-mismatch");
    expect(preview.kind).toBe("status-date-mismatch");
    expect(preview.deltas[0]).toEqual({label: "Requests counted", before: "8,000", after: "7,961"});
    expect(preview.deltas.length).toBeGreaterThan(0);
    expect(preview.deltas.length).toBeLessThanOrEqual(4);
  });

  test("impact preview: flipping a close-time issue changes close times, not counts", () => {
    const preview = buildImpactPreview(sampleSummary, rows, skipped, "closed-before-created");
    expect(preview.deltas.some(d => d.label === "Requests counted")).toBe(false);
    expect(preview.deltas.length).toBeGreaterThan(0);
    for (const delta of preview.deltas) {
      expect(delta.before).not.toBe(delta.after);
    }
  });

  test("impact preview: unknown kind or skipped lines give no deltas", () => {
    expect(buildImpactPreview(sampleSummary, rows, skipped, "not-a-kind").deltas).toEqual([]);
    expect(buildImpactPreview(sampleSummary, rows, skipped, "skipped-row").deltas).toEqual([]);
  });

  test("summaryDeltas returns nothing when the two summaries match", () => {
    expect(summaryDeltas(sampleSummary, sampleSummary)).toEqual([]);
  });

  test("evidence rows are looked up by ID, capped, and skip unknown IDs", () => {
    const ids = byKind["closed-before-created"].requestIds;
    const rowsOut = buildEvidenceRows("closed-before-created", ["NOPE", ...ids], rows, 4);
    expect(rowsOut).toHaveLength(4);
    expect(rowsOut[0].id).toBe(ids[0]);
    expect(rowsOut[0].values.id).toBe(ids[0]);
    expect(rowsOut[0].values.created).not.toBe("");
    expect(rowsOut[0].values.closed).not.toBe("");
    expect(evidenceColumns("closed-before-created").map(c => c.label)).toEqual([
      "ID",
      "Department",
      "Created",
      "Closed",
    ]);
  });

  test("evidence shows 'no closed date' for open rows", () => {
    const open = rows.find(r => r.closed.trim() === "");
    if (!open) return;
    const [row] = buildEvidenceRows("no-borough", [open.id], rows);
    expect(row.values.closed).toBe("no closed date");
  });

  test("department breakdown counts flagged rows by agency, largest first", () => {
    const ids = byKind["closed-same-second"].requestIds;
    const breakdown = buildDepartmentBreakdown(ids, rows, 3);
    expect(breakdown.total).toBe(ids.length);
    const topSum = breakdown.top.reduce((sum, item) => sum + item.count, 0);
    expect(topSum + breakdown.otherCount).toBe(ids.length);
    for (let i = 1; i < breakdown.top.length; i++) {
      expect(breakdown.top[i - 1].count).toBeGreaterThanOrEqual(breakdown.top[i].count);
    }
    expect(breakdown.top.length).toBeLessThanOrEqual(3);
  });

  test("reset is only needed when a switch differs from its default", () => {
    expect(resetChanges(view.issues)).toEqual([]);
    const toggled = {
      ...sampleSummary,
      trust: sampleSummary.trust.map(t => (t.kind === "status-date-mismatch" ? {...t, excluded: true} : t)),
    };
    const toggledView = buildDataCheckView(toggled, rows, skipped);
    expect(resetChanges(toggledView.issues)).toEqual([{kind: "status-date-mismatch", included: true}]);
  });

  test("uniqueRequestIds drops duplicates across issues", () => {
    expect(uniqueRequestIds([{requestIds: ["a", "b"]}, {requestIds: ["b", "c"]}])).toEqual(["a", "b", "c"]);
  });
});
