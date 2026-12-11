import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {readRequests} from "../csv.js";
import {prepare} from "../counts.js";
import mock from "../fixtures/summary.sample.json";
import type {Request, Summary} from "../src/contract";
import {openAgeDays} from "../src/analysis";
import {
  buildMorningView,
  computeRightInset,
  formatDay,
  primaryWhyLine,
  titleCase,
  trustIssueCount,
} from "../src/app/morning";

const requests = prepare(readRequests(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"))) as Request[];
const summary = mock as unknown as Summary;

describe("morning review view", () => {
  const view = buildMorningView(summary, requests)!;

  test("look-first rows are the agency's open requests", () => {
    expect(view.agencyName).toBe("Parks");
    expect(view.open).toBe(94);
    expect(view.requestIds).toHaveLength(94);
  });

  test("open ages come from the rows and the as-of date", () => {
    expect(view.minAgeDays).toBe(96);
    expect(view.maxAgeDays).toBe(122);
  });

  test("reasons are derived from the data", () => {
    expect(view.topProblems[0]).toEqual({label: "Overgrown Tree/Branches", count: 36});
    expect(view.topBorough).toEqual({label: "QUEENS", count: 48});
    expect(view.runnerUp?.code).toBe("TLC");
    expect(view.highestShare?.code).toBe("TLC");
    expect(view.nextInLine.map(a => a.code)).toEqual(["TLC", "HPD", "DOT"]);
  });

  test("tiny agencies cannot win on share alone", () => {
    expect(view.highestShare?.total).toBeGreaterThanOrEqual(30);
  });

  test("helpers", () => {
    expect(trustIssueCount(summary)).toBe(4);
    expect(formatDay("2026-12-04")).toBe("4 Dec 2026");
    expect(titleCase("STATEN ISLAND")).toBe("Staten Island");
    expect(openAgeDays(Date.UTC(2026, 7, 4, 0, 3), "2026-12-04")).toBe(122);
    expect(openAgeDays(null, "2026-12-04")).toBeNull();
  });

  test("rightInset reserves space only when the card or rail is visible", () => {
    expect(computeRightInset("islands", "card")).toBe(0);
    expect(computeRightInset("islands", "rail")).toBe(0);
    expect(computeRightInset("story", "card", 1920)).toBe(424);
    expect(computeRightInset("ready", "card", 1366)).toBe(384);
    expect(computeRightInset("ready", "rail", 1440)).toBe(398);
    expect(computeRightInset("ready", "folded")).toBe(0);
  });

  test("primaryWhyLine returns one plain sentence derived from data", () => {
    expect(primaryWhyLine(view)).toBe("Most waiting in the file — next is Taxi & Limousine with 50.");
    expect(primaryWhyLine({...view, runnerUp: null})).toBe(
      "Most waiting in the file, led by Overgrown Tree/Branches (36).",
    );
    expect(primaryWhyLine({...view, runnerUp: null, topProblems: []})).toBe("Most waiting in the file.");
  });
});
