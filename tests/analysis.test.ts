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

// Skipped until Adarsh implements real analyze() in Phase 4 (A-4.1..A-4.9).
// Health score (A-4.4) and lookFirst ranking (A-4.5) checks will be added once those rules are finalized.
describe.skip("K-4.8: analyze() matches independent Python numbers (pending Phase 4)", () => {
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
