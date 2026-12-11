import {describe, expect, test} from "vitest";
import mock from "../fixtures/summary.sample.json";
import {MIN_TOTAL_FOR_SHARE, type Agency, type Borough} from "../src/contract";
import {
  buildAgencyCompareChart,
  buildBoroughCompareChart,
  compareAgencyViews,
  compareBoroughViews,
  zeroScale,
} from "../src/data/compareCharts";

describe("K-5.7: Compare page chart helpers", () => {
  test("zeroScale always starts at 0, yields proportional ratios, and handles empty/zero inputs", () => {
    const scale = zeroScale([100, 200], 4);
    expect(scale.min).toBe(0);
    expect(scale.max).toBe(200);
    expect(scale.ticks.map(t => t.value)).toEqual([0, 50, 100, 150, 200]);

    const empty = zeroScale([], 4);
    expect(empty.min).toBe(0);
    expect(empty.max).toBe(1);
    expect(empty.ticks[0].value).toBe(0);

    const zeros = zeroScale([0, 0], 4);
    expect(zeros.min).toBe(0);
    expect(zeros.max).toBe(1);
  });

  test("buildBoroughCompareChart sorts descending, uses zero-based ratios, and formats labels", () => {
    const boroughs = mock.boroughs as Borough[];
    const raw = buildBoroughCompareChart(boroughs, "total");

    expect(raw.min).toBe(0);
    expect(raw.ticks[0].value).toBe(0);
    expect(raw.bars[0].key).toBe("BROOKLYN");
    expect(raw.bars[0].label).toBe("Brooklyn");
    expect(raw.bars[0].ratio).toBe(1);
    expect(raw.bars[4].key).toBe("STATEN ISLAND");
    expect(raw.bars[4].ratio).toBeCloseTo(271 / 2485, 5);

    const fair = buildBoroughCompareChart(boroughs, "per100k");
    expect(fair.bars[0].key).toBe("BRONX");

    const noNypd = buildBoroughCompareChart(boroughs, "per100kExcludingNypd");
    expect(noNypd.bars[0].key).toBe("MANHATTAN");
  });

  test("compareBoroughViews produces all three views and explains why leaders differ", () => {
    const views = compareBoroughViews(mock.boroughs as Borough[]);
    expect(views.raw.leader?.key).toBe("BROOKLYN");
    expect(views.per100k.leader?.key).toBe("BRONX");
    expect(views.per100kExcludingNypd.leader?.key).toBe("MANHATTAN");
    expect(views.differenceSummary).toContain("Brooklyn");
    expect(views.differenceSummary).toContain("Bronx");
    expect(views.differenceSummary).toContain("Manhattan");
  });

  test("buildAgencyCompareChart respects minTotal, excludes null medians, and sorts proportionally", () => {
    expect(MIN_TOTAL_FOR_SHARE).toBe(30);
    const sampleAgencies: Agency[] = [
      {code: "TINY", name: "Tiny", total: 2, open: 2, openShare: 1, medianCloseHours: null, oldestOpenDays: 10},
      {code: "SMALL", name: "Small", total: 25, open: 24, openShare: 24 / 25, medianCloseHours: 12, oldestOpenDays: 20},
      {code: "DPR", name: "Parks", total: 278, open: 94, openShare: 94 / 278, medianCloseHours: 98.4, oldestOpenDays: 122},
      {code: "TLC", name: "Taxi & Limousine", total: 65, open: 50, openShare: 50 / 65, medianCloseHours: 37.2, oldestOpenDays: 121.7},
    ];

    const byShare = buildAgencyCompareChart(sampleAgencies, "openShare", {minTotal: MIN_TOTAL_FOR_SHARE});
    expect(byShare.excludedSmallCount).toBe(2);
    expect(byShare.bars.map(b => b.code)).toEqual(["TLC", "DPR"]);
    expect(byShare.bars[0].ratio).toBe(1);
    expect(byShare.bars[1].ratio).toBeCloseTo((94 / 278) / (50 / 65), 5);

    const byMedian = buildAgencyCompareChart(sampleAgencies, "medianCloseHours");
    expect(byMedian.omittedCodes).toEqual(["TINY"]);
    expect(byMedian.bars.map(b => b.code)).toEqual(["DPR", "TLC", "SMALL"]);
  });

  test("compareAgencyViews explains count vs share trade-off on sample summary", () => {
    const views = compareAgencyViews(mock.agencies as Agency[]);
    expect(views.byCount.leader?.code).toBe("DPR");
    expect(views.byShare.leader?.code).toBe("TLC");
    expect(views.differenceSummary).toContain("Parks");
    expect(views.differenceSummary).toContain("Taxi & Limousine");
    expect(views.differenceSummary).toContain("30 requests");
  });

  test("handles empty arrays without throwing", () => {
    const bEmpty = buildBoroughCompareChart([], "total");
    expect(bEmpty.bars).toEqual([]);
    expect(bEmpty.leader).toBeNull();
    expect(bEmpty.min).toBe(0);

    const aEmpty = buildAgencyCompareChart([], "open");
    expect(aEmpty.bars).toEqual([]);
    expect(aEmpty.leader).toBeNull();
    expect(aEmpty.min).toBe(0);

    expect(compareBoroughViews([]).differenceSummary).toBe("No borough data to compare.");
    expect(compareAgencyViews([]).differenceSummary).toBe("No agency data to compare.");
  });
});
