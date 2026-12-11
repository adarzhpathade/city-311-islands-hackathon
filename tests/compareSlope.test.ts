import {describe, expect, test} from "vitest";
import type {Agency, Summary} from "../src/contract";
import {buildSlope, rankMove} from "../src/app/compareSlope";
import sample from "../fixtures/summary.sample.json";

const summary = sample as unknown as Summary;

function agency(code: string, total: number, open: number): Agency {
  return {code, name: code, total, open, openShare: total ? open / total : 0, medianCloseHours: null, oldestOpenDays: null} as Agency;
}

describe("buildSlope (Compare rank swap)", () => {
  test("sample: Parks leads by count, Taxi & Limousine leads by share", () => {
    const slope = buildSlope(summary.agencies);
    expect(slope.left[0].code).toBe("DPR");
    expect(slope.left[0].open).toBe(94);
    expect(slope.right[0].code).toBe("TLC");
    expect(rankMove(slope.right[0])).toBe(1);
    expect(slope.left.find(row => row.code === "DPR")?.shareRank).toBe(2);
  });

  test("only departments with requests with no closed date take part", () => {
    const slope = buildSlope(summary.agencies);
    expect(slope.left.every(row => row.open > 0)).toBe(true);
    expect(slope.left.length).toBe(summary.agencies.filter(a => a.open > 0).length);
  });

  test("small departments are listed as unranked, below a gap row", () => {
    const slope = buildSlope([agency("BIG", 100, 10), agency("MID", 40, 20), agency("TINY", 1, 1)], 30);
    expect(slope.right.map(row => row.code)).toEqual(["MID", "BIG"]);
    expect(slope.unranked.map(row => row.code)).toEqual(["TINY"]);
    expect(slope.unranked[0].rightSlot).toBe(3);
    expect(slope.slots).toBe(4);
    expect(rankMove(slope.unranked[0])).toBeNull();
  });

  test("empty input gives an empty model", () => {
    expect(buildSlope([]).slots).toBe(0);
  });
});
