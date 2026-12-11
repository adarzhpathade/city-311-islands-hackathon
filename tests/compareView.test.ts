import {describe, expect, test} from "vitest";
import mock from "../fixtures/summary.sample.json";
import type {Summary} from "../src/contract";
import {MIN_TOTAL_FOR_SHARE} from "../src/app/morning";
import {
  buildAgencyCaption,
  buildAgencyComparison,
  buildBoroughCaption,
  buildBoroughComparison,
  buildCompareExplainSentence,
  zeroBasedScale,
} from "../src/app/compareView";

const summary = mock as unknown as Summary;

describe("compareView: zeroBasedScale", () => {
  test("starts at 0 and makes bar ratios strictly proportional to values", () => {
    const scale = zeroBasedScale([
      {id: "a", value: 200},
      {id: "b", value: 100},
      {id: "c", value: 50},
      {id: "d", value: 0},
    ]);

    expect(scale.min).toBe(0);
    expect(scale.max).toBe(200);
    expect(scale.ticks[0]).toEqual({ratio: 0, value: 0});
    expect(scale.ticks[scale.ticks.length - 1]).toEqual({ratio: 1, value: 200});
    expect(scale.bars.map(b => b.ratio)).toEqual([1, 0.5, 0.25, 0]);
  });

  test("respects maxDomain for percentage scales without breaking zero-based proportionality", () => {
    const scale = zeroBasedScale(
      [
        {id: "tlc", value: 0.769},
        {id: "dpr", value: 0.338},
      ],
      {maxDomain: 1},
    );

    expect(scale.min).toBe(0);
    expect(scale.max).toBe(1);
    expect(scale.bars[0].ratio).toBeCloseTo(0.769, 6);
    expect(scale.bars[1].ratio).toBeCloseTo(0.338, 6);
    expect(scale.bars[0].ratio / scale.bars[1].ratio).toBeCloseTo(0.769 / 0.338, 6);
  });

  test("handles zero and non-positive values without dividing by zero", () => {
    const scale = zeroBasedScale([
      {id: "x", value: 0},
      {id: "y", value: -10},
    ]);

    expect(scale.min).toBe(0);
    expect(scale.max).toBe(0);
    expect(scale.bars.every(b => b.ratio === 0)).toBe(true);
  });
});

describe("compareView: boroughs raw vs fair", () => {
  test("raw mode puts Brooklyn first and includes 'No borough given' with null population", () => {
    const comp = buildBoroughComparison(summary, "raw");

    expect(comp.scale.min).toBe(0);
    expect(comp.rows[0].key).toBe("BROOKLYN");
    expect(comp.rows[0].value).toBe(2485);
    expect(comp.rows[0].ratio).toBe(1);

    const noBorough = comp.rows.find(r => r.isMissingPopulation);
    expect(noBorough).toBeDefined();
    expect(noBorough?.label).toBe("No borough given");
    expect(noBorough?.value).toBe(4);
    expect(noBorough?.ratio).toBeCloseTo(4 / 2485, 6);

    // Every bar width is strictly proportional from zero.
    for (const row of comp.rows) {
      expect(row.ratio).toBeCloseTo(row.value / comp.rows[0].value, 6);
    }
  });

  test("per100k mode puts Bronx first and hides null-population rows", () => {
    const comp = buildBoroughComparison(summary, "per100k");

    expect(comp.rows.map(r => r.key)).toEqual([
      "BRONX",
      "BROOKLYN",
      "QUEENS",
      "MANHATTAN",
      "STATEN ISLAND",
    ]);
    expect(comp.rows[0].value).toBe(112.1);
    expect(comp.rows[0].ratio).toBe(1);
    expect(comp.rows.some(r => r.isMissingPopulation)).toBe(false);
    expect(comp.noBoroughCount).toBe(4);

    for (const row of comp.rows) {
      expect(row.ratio).toBeCloseTo(row.value / 112.1, 6);
    }
  });

  test("noPolice mode puts Manhattan first using per100kExcludingNypd", () => {
    const comp = buildBoroughComparison(summary, "noPolice");

    expect(comp.rows[0].key).toBe("MANHATTAN");
    expect(comp.rows[0].value).toBe(45.0);
    expect(comp.rows.map(r => r.key)).toEqual([
      "MANHATTAN",
      "BRONX",
      "BROOKLYN",
      "QUEENS",
      "STATEN ISLAND",
    ]);
    expect(comp.rows.some(r => r.isMissingPopulation)).toBe(false);

    for (const row of comp.rows) {
      expect(row.ratio).toBeCloseTo(row.value / 45.0, 6);
    }
  });

  test("explicit population: null entry inside summary.boroughs appears in raw mode only", () => {
    const custom: Summary = {
      ...summary,
      boroughs: [
        ...summary.boroughs,
        {
          name: "UNKNOWN",
          population: null,
          total: 12,
          per100k: null,
          per100kExcludingNypd: null,
          open: 2,
        },
      ],
    };

    const raw = buildBoroughComparison(custom, "raw");
    const fair = buildBoroughComparison(custom, "per100k");
    expect(raw.rows.some(r => r.key === "UNKNOWN" && r.isMissingPopulation)).toBe(true);
    expect(fair.rows.some(r => r.key === "UNKNOWN")).toBe(false);
    expect(fair.noBoroughCount).toBe(12);
  });
});

describe("compareView: agencies count vs share", () => {
  test("count mode puts lookFirst agency Parks first and tracks share rank shifts", () => {
    const comp = buildAgencyComparison(summary, "count");

    expect(comp.scale.min).toBe(0);
    expect(comp.rows[0].code).toBe("DPR");
    expect(comp.rows[0].open).toBe(94);
    expect(comp.rows[0].isLookFirst).toBe(true);
    expect(comp.rows[0].countRank).toBe(1);
    expect(comp.rows[0].shareRank).toBe(2);
    expect(comp.rows[0].rankShift).toBe(-1);
    expect(comp.rows[0].ratio).toBe(1);

    const tlc = comp.rows.find(r => r.code === "TLC")!;
    expect(tlc.countRank).toBe(2);
    expect(tlc.shareRank).toBe(1);
    expect(tlc.rankShift).toBe(1);
    expect(tlc.ratio).toBeCloseTo(50 / 94, 6);

    // Small agencies (< 30 total) stay unranked in share.
    const edc = comp.rows.find(r => r.code === "EDC")!;
    expect(edc.qualifiesForShare).toBe(false);
    expect(edc.shareRank).toBeNull();
    expect(edc.rankShift).toBeNull();
  });

  test("share mode enforces MIN_TOTAL_FOR_SHARE = 30 and ranks TLC #1", () => {
    expect(MIN_TOTAL_FOR_SHARE).toBe(30);
    const comp = buildAgencyComparison(summary, "share");

    expect(comp.rows[0].code).toBe("TLC");
    expect(comp.rows[0].openShare).toBeCloseTo(0.769, 3);
    expect(comp.rows[0].rankShift).toBe(1);
    expect(comp.rows[1].code).toBe("DPR");
    expect(comp.rows[1].isLookFirst).toBe(true);
    expect(comp.rows[1].rankShift).toBe(-1);

    // Every included agency must have total >= 30.
    expect(comp.rows.every(r => r.total >= MIN_TOTAL_FOR_SHARE)).toBe(true);
    expect(comp.belowThreshold.map(a => a.code)).toEqual(["EDC", "OOS"]);
    expect(comp.zeroOpenCount).toBe(4);

    // Scale starts at 0 and ratios are proportional to openShare.
    expect(comp.scale.min).toBe(0);
    expect(comp.rows[0].ratio / comp.rows[1].ratio).toBeCloseTo(0.769 / 0.338, 5);
  });
});

describe("compareView: generated explanations", () => {
  test("builds one honest sentence from sample data without forbidden words", () => {
    const sentence = buildCompareExplainSentence(summary);

    expect(sentence).toContain("Brooklyn");
    expect(sentence).toContain("2,485");
    expect(sentence).toContain("Bronx");
    expect(sentence).toContain("112.1");
    expect(sentence).toContain("Manhattan");
    expect(sentence).toContain("45.0");
    expect(sentence).toContain("Parks");
    expect(sentence).toContain("94");
    expect(sentence).toContain("Taxi & Limousine");
    expect(sentence).toContain("77%");
    expect(sentence).toContain("no closed date");
    expect(sentence.toLowerCase()).not.toContain("ignored");
    expect(sentence.toLowerCase()).not.toContain("hazard");
  });

  test("derives leaders dynamically from arbitrary summaries (no hard-coded names)", () => {
    const synthetic: Summary = {
      ...summary,
      boroughs: [
        {name: "QUEENS", population: 2405464, total: 900, per100k: 37.4, per100kExcludingNypd: 20.0, open: 10},
        {name: "STATEN ISLAND", population: 495747, total: 400, per100k: 80.7, per100kExcludingNypd: 55.2, open: 5},
      ],
      agencies: [
        {code: "DOT", name: "Transportation", total: 100, open: 40, openShare: 0.4, medianCloseHours: 10, oldestOpenDays: 20},
        {code: "HPD", name: "Housing", total: 50, open: 35, openShare: 0.7, medianCloseHours: 10, oldestOpenDays: 20},
      ],
      lookFirst: {agency: "DOT", headline: "", detail: "", requestIds: []},
    };

    const sentence = buildCompareExplainSentence(synthetic);
    expect(sentence).toContain("Queens");
    expect(sentence).toContain("Staten Island");
    expect(sentence).toContain("Transportation");
    expect(sentence).toContain("Housing");
    expect(sentence).not.toContain("Brooklyn");
    expect(sentence).not.toContain("Parks");
  });

  test("caption helpers reflect active mode", () => {
    expect(buildBoroughCaption(buildBoroughComparison(summary, "raw"))).toContain("Brooklyn");
    expect(buildBoroughCaption(buildBoroughComparison(summary, "per100k"))).toContain("2020 Decennial Census");
    expect(buildBoroughCaption(buildBoroughComparison(summary, "noPolice"))).toContain("Manhattan");
    expect(buildAgencyCaption(buildAgencyComparison(summary, "count"))).toContain("Parks");
    expect(buildAgencyCaption(buildAgencyComparison(summary, "share"))).toContain("Taxi & Limousine");
  });
});
