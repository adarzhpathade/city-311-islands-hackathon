import {readFileSync} from "node:fs";
import {describe, expect, test} from "vitest";
import {analyze} from "../src/analysis";
import {buildCloseSpeed, buildCompareHeader, buildHeatmap, buildViewTabs, formatHours} from "../src/app/compareView";
import {compareBoroughViews} from "../src/data/compareCharts";
import type {Agency, Summary} from "../src/contract";
import {loadText, parseRequests} from "../src/data/load";
import sample from "../fixtures/summary.sample.json";

const summary = sample as unknown as Summary;
const sampleCsv = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");
const decCsv = readFileSync(new URL("../fixtures/nyc-dec-2026-22k.csv", import.meta.url), "utf8");

function agency(code: string, total: number, open: number, medianCloseHours: number | null = null): Agency {
  return {code, name: code, total, open, openShare: total ? open / total : 0, medianCloseHours, oldestOpenDays: null};
}

describe("buildCompareHeader", () => {
  test("sample: Parks leads by count, Taxi & Limousine by share", () => {
    const header = buildCompareHeader(summary.agencies);
    expect(header.bars.map(b => [b.code, b.open, b.total])).toEqual([
      ["DPR", 94, 278],
      ["TLC", 50, 65],
    ]);
    expect(header.bars[0].code).toBe(summary.lookFirst?.agency);
    expect(header.sentence).toBe("Parks has the most waiting. Taxi & Limousine leaves the biggest share open.");
  });

  test("a small department cannot be the share leader", () => {
    const header = buildCompareHeader([agency("BIG", 100, 40), agency("TINY", 2, 2)], 30);
    expect(header.bars.map(b => b.code)).toEqual(["BIG"]);
    expect(header.sentence).toBe("BIG has the most waiting and the biggest share still open.");
  });

  test("nothing open: no bars, plain sentence", () => {
    expect(buildCompareHeader([agency("A", 10, 0)]).bars).toEqual([]);
  });
});

describe("buildHeatmap", () => {
  test("sample: the hottest cell is Parks in Queens (48)", () => {
    const heat = buildHeatmap(summary);
    expect(heat.top).toMatchObject({code: "DPR", borough: "QUEENS", open: 48});
    expect(heat.max).toBe(48);
    const parks = heat.rows.find(r => r.code === "DPR");
    expect(parks?.open).toBe(94);
    expect(parks?.cells.find(c => c.borough === "QUEENS")?.ratio).toBe(1);
  });

  test("rows follow the department ranking and only list departments with something waiting", () => {
    const heat = buildHeatmap(summary);
    expect(heat.rows.map(r => r.code)).toEqual(summary.agencies.filter(a => a.open > 0).map(a => a.code).slice(0, 12));
  });

  test("a pair with no requests is null, not zero", () => {
    const tlc = buildHeatmap(summary).rows.find(r => r.code === "TLC");
    expect(tlc?.cells.find(c => c.borough === "STATEN ISLAND")?.open).toBeNull();
  });

  test("grid totals plus the no-borough remainder equal the department totals, also after a Data Check toggle", () => {
    const {rows} = parseRequests(sampleCsv);
    for (const exclude of [{}, {"status-date-mismatch": true}, {"no-borough": false}]) {
      const s = analyze(rows, "sample", {exclude});
      const heat = buildHeatmap(s, 99);
      const gridOpen = heat.rows.reduce((sum, r) => sum + r.open, 0);
      expect(gridOpen + heat.noBoroughOpen).toBe(s.agencies.reduce((sum, a) => sum + a.open, 0));
      for (const row of heat.rows) {
        const agencyOpen = s.agencies.find(a => a.code === row.code)?.open ?? 0;
        expect(row.open).toBeLessThanOrEqual(agencyOpen);
      }
    }
  });

  test("limit hides the smallest rows and says how many", () => {
    const heat = buildHeatmap(summary, 3);
    expect(heat.rows).toHaveLength(3);
    expect(heat.hiddenRows).toBe(summary.agencies.filter(a => a.open > 0).length - 3);
  });
});

describe("buildCloseSpeed", () => {
  test("sample: slowest first, small departments last; the reading names Police as fastest", () => {
    const speed = buildCloseSpeed(summary.agencies);
    const ranked = speed.rows.filter(r => !r.small);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].hours).toBeGreaterThanOrEqual(ranked[i].hours);
    expect(speed.rows.slice(ranked.length).every(r => r.small)).toBe(true);
    expect(speed.fastest?.code).toBe("NYPD");
    expect(speed.fastest?.label).toBe("1.3 h");
    expect(speed.slowest?.hours).toBe(Math.max(...ranked.map(r => r.hours)));
  });

  test("positions grow with hours and stay inside 0..1", () => {
    const speed = buildCloseSpeed(summary.agencies);
    const sorted = [...speed.rows].sort((a, b) => a.hours - b.hours);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].pos).toBeGreaterThanOrEqual(sorted[i - 1].pos);
    expect(speed.rows.every(r => r.pos >= 0 && r.pos <= 1)).toBe(true);
    expect(speed.ticks.map(t => t.label)).toEqual(["1 hour", "1 day", "1 week", "30 days"]);
  });

  test("departments with no close time are counted, not drawn", () => {
    const speed = buildCloseSpeed([agency("A", 50, 5, 10), agency("B", 50, 50, null)]);
    expect(speed.rows.map(r => r.code)).toEqual(["A"]);
    expect(speed.missing).toBe(1);
  });

  test("formatHours switches to days from 48 h", () => {
    expect(formatHours(1.3)).toBe("1.3 h");
    expect(formatHours(42.4)).toBe("42 h");
    expect(formatHours(98.4)).toBe("4.1 days");
    expect(formatHours(742.2)).toBe("31 days");
  });
});

describe("another extract (22k December file)", () => {
  test("every card builds from a different real export", () => {
    const {summary: dec} = loadText(decCsv, "nyc-dec-2026-22k.csv");
    const header = buildCompareHeader(dec.agencies);
    const heat = buildHeatmap(dec);
    const speed = buildCloseSpeed(dec.agencies);
    expect(header.bars.length).toBeGreaterThan(0);
    expect(heat.rows.length).toBeLessThanOrEqual(12);
    expect(heat.rows.length + heat.hiddenRows).toBe(dec.agencies.filter(a => a.open > 0).length);
    expect(heat.boroughs.map(b => b.name)).toEqual(dec.boroughs.map(b => b.name));
    expect(speed.rows.length + speed.missing).toBe(dec.agencies.length);
  });
});

describe("buildViewTabs", () => {
  test("sample: four tabs in order, headlines name the real leaders", () => {
    const tabs = buildViewTabs(summary, "per100k");
    expect(tabs.map(t => t.id)).toEqual(["heat", "boroughs", "speed", "slope"]);
    expect(tabs[0].headline).toBe("Parks in Queens · 48");
    const perLeader = compareBoroughViews(summary.boroughs).per100k.leader;
    expect(tabs[1].headline).toBe(`${perLeader?.label} leads per 100k`);
    const slowest = buildCloseSpeed(summary.agencies).slowest;
    expect(tabs[2].headline).toBe(`${slowest?.name} slowest · ${slowest?.label}`);
    expect(tabs[3].headline).toBe("Parks by count, Taxi & Limousine by share");
  });

  test("the borough headline follows the borough mode", () => {
    const views = compareBoroughViews(summary.boroughs);
    const raw = buildViewTabs(summary, "raw")[1].headline;
    const noPolice = buildViewTabs(summary, "per100kExcludingNypd")[1].headline;
    expect(raw).toBe(`${views.raw.leader?.label} leads by count`);
    expect(noPolice).toBe(`${views.per100kExcludingNypd.leader?.label} leads without police`);
  });

  test("nothing waiting: plain fallbacks, no throw", () => {
    const empty = {...summary, agencies: summary.agencies.map(a => ({...a, open: 0, openShare: 0}))} as Summary;
    const tabs = buildViewTabs(empty, "raw");
    expect(tabs[0].headline).toBe("Nothing waiting with no closed date");
    expect(tabs[3].headline).toBe("Nothing waiting with no closed date");
  });

  test("a Data Check toggle changes the headline the same way it changes the view", () => {
    const {rows} = parseRequests(sampleCsv);
    const s = analyze(rows, "sample", {exclude: {"status-date-mismatch": true}});
    const top = buildHeatmap(s).top;
    const headline = buildViewTabs(s, "per100k")[0].headline;
    expect(headline.startsWith(`${top?.name} in `)).toBe(true);
    expect(headline.endsWith(`· ${top?.open.toLocaleString("en-US")}`)).toBe(true);
  });
});
