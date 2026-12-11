import {describe, expect, test} from "vitest";
import {boroughScale, dayScale} from "../charts.js";

describe("K-2.5: zero-based borough chart scale", () => {
  test("starts axis at 0 and makes bar widths proportional to counts", () => {
    const scale = boroughScale([
      ["BROOKLYN", 200],
      ["STATEN ISLAND", 100],
    ], 280);

    expect(scale.min).toBe(0);
    expect(scale.ticks[0].value).toBe(0);
    expect(scale.ticks[4].value).toBe(200);
    expect(scale.bars[0].width).toBe(280);
    expect(scale.bars[1].width).toBe(140);
  });

  test("handles zero counts without dividing by zero", () => {
    const scale = boroughScale([["BRONX", 0]], 280);
    expect(scale.min).toBe(0);
    expect(scale.bars[0].width).toBe(0);
  });
});

describe("K-2.8: day chart shows all days", () => {
  test("keeps all 30 days instead of slicing to the last 20", () => {
    const entries: Array<[string, number]> = Array.from({length: 30}, (_, index) => [
      `2026-08-${String(index + 1).padStart(2, "0")}`,
      100 + index * 10,
    ]);

    const scale = dayScale(entries);
    expect(scale.bars).toHaveLength(30);
    expect(scale.bars[0].day).toBe("2026-08-01");
    expect(scale.bars[29].day).toBe("2026-08-30");
    expect(scale.bars.every((bar: {barWidth: number; height: number}) => bar.barWidth > 0 && Number.isFinite(bar.height))).toBe(true);
  });
});
