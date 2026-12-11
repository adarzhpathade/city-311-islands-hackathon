import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {analyze} from "../src/analysis";
import {parseRequests} from "../src/data/load";
import expected from "../fixtures/expected-analysis.json";

const sampleCsv = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");
const decCsv = readFileSync(new URL("../fixtures/nyc-dec-2026-22k.csv", import.meta.url), "utf8");

type ExpectedDataset = typeof expected.requestsSample;

function checkDataset(csvText: string, sourceName: string, target: ExpectedDataset) {
  const {rows} = parseRequests(csvText);
  const summary = analyze(rows, sourceName);

  expect(summary.source.rowsRead).toBe(target.source.rowsRead);
  expect(summary.source.rowsSkipped).toBe(target.source.rowsSkipped);
  expect(summary.source.asOf).toBe(target.source.asOf);
  expect(summary.source.days).toEqual(target.source.days);

  expect(summary.boroughs).toHaveLength(target.boroughs.length);
  for (const expBorough of target.boroughs) {
    const actual = summary.boroughs.find(b => b.name === expBorough.name);
    expect(actual).toBeDefined();
    expect(actual!.total).toBe(expBorough.total);
    expect(actual!.open).toBe(expBorough.open);
    expect(actual!.per100k).toBeCloseTo(expBorough.per100k, 1);
    expect(actual!.per100kExcludingNypd).toBeCloseTo(expBorough.per100kExcludingNypd, 1);
  }

  for (const expAgency of target.agencies) {
    const actual = summary.agencies.find(a => a.code === expAgency.code);
    expect(actual).toBeDefined();
    expect(actual!.total).toBe(expAgency.total);
    expect(actual!.open).toBe(expAgency.open);
    expect(actual!.openShare).toBeCloseTo(expAgency.openShare, 2);
    if (expAgency.medianCloseHours === null) {
      expect(actual!.medianCloseHours).toBeNull();
    } else {
      expect(actual!.medianCloseHours).toBeCloseTo(expAgency.medianCloseHours, 1);
    }
    if (expAgency.oldestOpenDays === null) {
      expect(actual!.oldestOpenDays).toBeNull();
    } else {
      expect(actual!.oldestOpenDays).toBeCloseTo(expAgency.oldestOpenDays, 1);
    }
  }

  for (const expCell of target.cells) {
    const actual = summary.cells.find(
      c => c.borough === expCell.borough && c.agency === expCell.agency,
    );
    expect(actual).toBeDefined();
    expect(actual!.total).toBe(expCell.total);
    expect(actual!.open).toBe(expCell.open);
    if (expCell.medianOpenAgeDays === null) {
      expect(actual!.medianOpenAgeDays).toBeNull();
    } else {
      expect(actual!.medianOpenAgeDays).toBeCloseTo(expCell.medianOpenAgeDays, 1);
    }
    expect(actual!.openIds).toEqual(expCell.openIds);
  }

  const trustCounts = Object.fromEntries(summary.trust.map(issue => [issue.kind, issue.count]));
  expect(trustCounts).toEqual(target.trustCounts);

  expect(summary.limits.length).toBeGreaterThan(0);
  const limitsText = summary.limits.join(" ");
  expect(limitsText).toContain(String(target.limitsFacts.dayCount));
  expect(limitsText).toContain(target.limitsFacts.topAgency);
}

describe("K-4.8: independent Python fixture sanity check", () => {
  test("expected-analysis.json covers both datasets with consistent totals", () => {
    expect(expected.requestsSample.source.rowsRead).toBe(8000);
    expect(expected.nycDec2026.source.rowsRead).toBe(22500);
    expect(expected.requestsSample.agencies.reduce((sum, a) => sum + a.open, 0)).toBe(257);
    expect(expected.nycDec2026.boroughs.reduce((sum, b) => sum + b.total, 0)).toBe(22500);
  });
});

describe("K-4.8: analyze() matches independent Python numbers", () => {
  test("data/requests.csv matches expected boroughs, agencies, aging, trust, and limits", () => {
    checkDataset(sampleCsv, "data/requests.csv", expected.requestsSample);
  });

  test("fixtures/nyc-dec-2026-22k.csv matches expected boroughs, agencies, aging, trust, and limits", () => {
    checkDataset(decCsv, "fixtures/nyc-dec-2026-22k.csv", expected.nycDec2026);
    const {rows} = parseRequests(decCsv);
    const summary = analyze(rows, "nyc-dec-2026-22k.csv");
    expect(summary.limits.join(" ")).not.toContain("4 days");
  });
});

describe("Phase 4 (A-4.1..A-4.7): real analyze() rules and toggles", () => {
  test("D-21 health formula on a hand-built cell uses 365-day age cap", () => {
    const csv = [
      "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status",
      // 2 of 4 open, created 182.5 days before asOf (2026-07-02 -> 2026-12-31 = 182 days)
      "1,2026-07-02T00:00:00Z,,DPR,Trees,QUEENS,Open",
      "2,2026-07-02T00:00:00Z,,DPR,Trees,QUEENS,Open",
      "3,2026-07-02T00:00:00Z,2026-12-31T00:00:00Z,DPR,Trees,QUEENS,Closed",
      "4,2026-07-02T00:00:00Z,2026-12-31T00:00:00Z,DPR,Trees,QUEENS,Closed",
      // Closed cell for comparison
      "5,2026-07-02T00:00:00Z,2026-12-31T00:00:00Z,DOT,Pothole,QUEENS,Closed",
    ].join("\n");

    const {rows} = parseRequests(csv);
    const summary = analyze(rows, "synthetic.csv");
    const dpr = summary.cells.find(c => c.borough === "QUEENS" && c.agency === "DPR")!;
    const dot = summary.cells.find(c => c.borough === "QUEENS" && c.agency === "DOT")!;

    expect(dpr.medianOpenAgeDays).toBe(182);
    const expectedHealth = Math.round((1 - (0.5 * (2 / 4) + 0.5 * (182 / 365))) * 1000) / 1000;
    expect(dpr.health).toBe(expectedHealth);
    expect(dot.health).toBe(1);
  });

  test("D-20 lookFirst on the sample is DPR with 94 open IDs", () => {
    const {rows} = parseRequests(sampleCsv);
    const summary = analyze(rows, "data/requests.csv");

    expect(summary.lookFirst).not.toBeNull();
    expect(summary.lookFirst!.agency).toBe("DPR");
    expect(summary.lookFirst!.requestIds).toHaveLength(94);
    expect(summary.lookFirst!.headline).toContain("Parks: 94 requests with no closed date as of 04 Dec 2026");
    expect(summary.lookFirst!.detail).toContain("Overgrown Tree/Branches");
    expect(summary.lookFirst!.detail).toContain("Taxi & Limousine has a higher share");
  });

  test("D-20 tiny agency (total < 30) with 100% open is never named as highest share", () => {
    const header = "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status";
    const lines = [header];
    // DPR: 40 rows, 10 open (25%)
    for (let i = 1; i <= 40; i++) {
      const closed = i <= 10 ? "" : "2026-08-05T00:00:00Z";
      lines.push(`dpr-${i},2026-08-04T00:00:00Z,${closed},DPR,Trees,QUEENS,${closed ? "Closed" : "Open"}`);
    }
    // EDC: 3 rows, 3 open (100% — below MIN_TOTAL_FOR_SHARE = 30)
    for (let i = 1; i <= 3; i++) {
      lines.push(`edc-${i},2026-08-04T00:00:00Z,,EDC,Noise,QUEENS,Open`);
    }

    const {rows} = parseRequests(lines.join("\n"));
    const summary = analyze(rows, "tiny-share.csv");
    expect(summary.lookFirst?.agency).toBe("DPR");
    expect(summary.lookFirst?.detail).not.toContain("Economic Development");
  });

  test("A-4.7 excluding status-date-mismatch drops 39 rows and updates trust flags", () => {
    const {rows} = parseRequests(sampleCsv);
    const baseline = analyze(rows, "data/requests.csv");
    const toggled = analyze(rows, "data/requests.csv", {
      exclude: {"status-date-mismatch": true},
    });

    const baseTotal = baseline.agencies.reduce((sum, a) => sum + a.total, 0);
    const toggledTotal = toggled.agencies.reduce((sum, a) => sum + a.total, 0);
    expect(baseTotal).toBe(8000);
    expect(toggledTotal).toBe(8000 - 39);

    const mismatch = toggled.trust.find(t => t.kind === "status-date-mismatch");
    expect(mismatch?.count).toBe(39);
    expect(mismatch?.excluded).toBe(true);
  });

  test("empty dataset and all-closed dataset return lookFirst = null without throwing", () => {
    const emptySummary = analyze([], "empty.csv");
    expect(emptySummary.lookFirst).toBeNull();
    expect(emptySummary.boroughs).toEqual([]);
    expect(emptySummary.agencies).toEqual([]);
    expect(emptySummary.cells).toEqual([]);

    const closedCsv = [
      "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status",
      "1,2026-08-04T00:00:00Z,2026-08-04T02:00:00Z,NYPD,Noise,BRONX,Closed",
    ].join("\n");
    const {rows} = parseRequests(closedCsv);
    const closedSummary = analyze(rows, "closed.csv");
    expect(closedSummary.lookFirst).toBeNull();
    expect(closedSummary.agencies[0].open).toBe(0);
    expect(closedSummary.cells[0].health).toBe(1);
  });
});
