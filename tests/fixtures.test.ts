import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {loadText, parseRequests} from "../src/data/load";
import {detectTrustIssues} from "../src/trust";
import {daily} from "../counts.js";

function readFixture(relPath: string): string {
  return readFileSync(new URL(`../fixtures/${relPath}`, import.meta.url), "utf8");
}

function issuesByKind(relPath: string) {
  const text = readFixture(relPath);
  const loaded = loadText(text, relPath);
  const {rows, skipped} = parseRequests(text);
  const issues = detectTrustIssues(rows, skipped);
  return {
    loaded,
    rows,
    skipped,
    byKind: Object.fromEntries(issues.map(issue => [issue.kind, issue])),
  };
}

describe("K-3.8: every fixture loads without throwing and reports its problems", () => {
  test("reordered-extra-quoted.csv handles reordered columns, aliases, quotes, and no-borough", () => {
    const {rows, skipped, byKind} = issuesByKind("messy/reordered-extra-quoted.csv");

    expect(skipped).toEqual([]);
    expect(rows.map(row => row.id)).toEqual(["800001", "800002", "800003"]);
    expect(rows[0].problem).toBe("Noise - Street/Sidewalk");
    expect(rows[0].elapsed).toBe(2);
    expect(byKind["no-borough"].requestIds).toEqual(["800003"]);
  });

  test("broken-rows.csv skips all 4 malformed rows with line numbers and keeps valid rows", () => {
    const {loaded, rows, skipped, byKind} = issuesByKind("messy/broken-rows.csv");

    expect(rows.map(row => row.id)).toEqual(["810001", "810003", "810005", "810007"]);
    expect(skipped.map(item => item.line)).toEqual([3, 5, 7, 9]);
    expect(loaded.summary.source.rowsSkipped).toBe(4);
    expect(byKind["skipped-row"].count).toBe(4);
    expect(byKind["skipped-row"].requestIds).toHaveLength(4);
  });

  test("iso-bom-crlf.csv strips BOM, handles CRLF/ISO dates, and reports all trust problems", () => {
    const {rows, skipped, byKind} = issuesByKind("messy/iso-bom-crlf.csv");

    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(4);
    expect(rows[0].elapsed).toBe(24);
    expect(rows[1].elapsed).toBe(2);
    expect(byKind["no-borough"].requestIds).toEqual(["820002"]);
    expect(byKind["status-date-mismatch"].requestIds).toEqual(["820002"]);
    expect(byKind["closed-before-created"].requestIds).toEqual(["820003"]);
    expect(byKind["closed-same-second"].requestIds).toEqual(["820004"]);
  });

  test("empty.csv and header-only.csv load cleanly with zero rows and zero errors", () => {
    for (const file of ["messy/empty.csv", "messy/header-only.csv"]) {
      const {loaded, rows, skipped, byKind} = issuesByKind(file);
      expect(loaded.requests).toEqual([]);
      expect(rows).toEqual([]);
      expect(skipped).toEqual([]);
      expect(Object.values(byKind).every(issue => issue.count === 0)).toBe(true);
    }
  });

  test("nyc-dec-2026-22k.csv loads all 22,500 real NYC Open Data rows and reports real issues", () => {
    const {rows, skipped, byKind} = issuesByKind("nyc-dec-2026-22k.csv");
    const days = daily(rows);

    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(22500);
    expect(days.length).toBe(13);
    expect(days[0][0]).toBe("2026-11-27");
    expect(days[days.length - 1][0]).toBe("2026-12-09");
    expect(byKind["closed-before-created"].count).toBe(27);
    expect(byKind["closed-same-second"].count).toBe(682);
    expect(byKind["status-date-mismatch"].count).toBe(799);
  });
});
