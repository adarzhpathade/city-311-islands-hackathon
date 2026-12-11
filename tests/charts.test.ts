import {describe, expect, test} from "vitest";
import {boroughScale} from "../charts.js";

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
