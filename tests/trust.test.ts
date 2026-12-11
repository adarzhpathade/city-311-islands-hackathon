import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {parseRequests} from "../src/data/load";
import {detectTrustIssues} from "../src/trust";
import mock from "../fixtures/summary.sample.json";

const sample = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");

describe("K-3.5: src/trust.ts detects every TrustIssue kind", () => {
  test("returns all five TrustKind issues with request IDs and exclusion defaults", () => {
    const csv = [
      "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status",
      "r-neg,08/04/2026 05:00:00 AM,08/04/2026 03:00:00 AM,NYPD,Noise,BRONX,Closed",
      "r-same,08/04/2026 05:00:00 AM,08/04/2026 05:00:00 AM,DOT,Pothole,QUEENS,Closed",
      "r-mismatch,08/04/2026 05:00:00 AM,08/04/2026 06:00:00 AM,HPD,Heat,BROOKLYN,Assigned",
      "r-noboro,08/04/2026 05:00:00 AM,,DPR,Damaged Tree,Unspecified,Open",
      "r-bad,not-enough-columns",
    ].join("\n");

    const {rows, skipped} = parseRequests(csv);
    const issues = detectTrustIssues(rows, skipped);
    const byKind = Object.fromEntries(issues.map(issue => [issue.kind, issue]));

    expect(Object.keys(byKind)).toEqual([
      "closed-before-created",
      "closed-same-second",
      "status-date-mismatch",
      "no-borough",
      "skipped-row",
    ]);

    expect(byKind["closed-before-created"].count).toBe(1);
    expect(byKind["closed-before-created"].requestIds).toEqual(["r-neg"]);
    expect(byKind["closed-before-created"].excluded).toBe(true);

    expect(byKind["closed-same-second"].count).toBe(1);
    expect(byKind["closed-same-second"].requestIds).toEqual(["r-same"]);
    expect(byKind["closed-same-second"].excluded).toBe(true);

    expect(byKind["status-date-mismatch"].count).toBe(1);
    expect(byKind["status-date-mismatch"].requestIds).toEqual(["r-mismatch"]);
    expect(byKind["status-date-mismatch"].excluded).toBe(false);

    expect(byKind["no-borough"].count).toBe(1);
    expect(byKind["no-borough"].requestIds).toEqual(["r-noboro"]);
    expect(byKind["no-borough"].excluded).toBe(false);

    expect(byKind["skipped-row"].count).toBe(1);
    expect(byKind["skipped-row"].excluded).toBe(true);
    expect(byKind["skipped-row"].requestIds[0]).toMatch(/^Line 6:/);
  });

  test("matches every issue count and request ID set in fixtures/summary.sample.json", () => {
    const {rows, skipped} = parseRequests(sample);
    const issues = detectTrustIssues(rows, skipped);
    const byKind = Object.fromEntries(issues.map(issue => [issue.kind, issue]));
    const mockByKind = Object.fromEntries(mock.trust.map(issue => [issue.kind, issue]));

    for (const kind of [
      "closed-before-created",
      "closed-same-second",
      "status-date-mismatch",
      "no-borough",
      "skipped-row",
    ] as const) {
      expect(byKind[kind].count).toBe(mockByKind[kind].count);
      expect(byKind[kind].requestIds).toEqual(mockByKind[kind].requestIds);
      expect(byKind[kind].excluded).toBe(mockByKind[kind].excluded);
    }
  });
});
