import {describe, expect, test} from "vitest";
import {loadText, parseRequests} from "../src/data/load";

const HEADER = "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status";

describe("K-3.1: loader returns rows and skipped rows", () => {
  test("parseRequests returns {rows, skipped: [{line, reason}]}", () => {
    const csv = [
      HEADER,
      "101,08/04/2026 12:00:00 AM,08/04/2026 02:00:00 AM,NYPD,Noise,BRONX,Closed",
      "102,bad-row",
      "103,08/04/2026 12:05:00 AM,,DPR,Damaged Tree,QUEENS,Open",
    ].join("\n");

    const parsed = parseRequests(csv);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows.map(row => row.id)).toEqual(["101", "103"]);
    expect(parsed.skipped).toHaveLength(1);
    expect(parsed.skipped[0].line).toBe(3);
    expect(parsed.skipped[0].reason).toMatch(/field count/i);
  });

  test("loadText surfaces skipped rows and sets summary.source.rowsSkipped", () => {
    const csv = [
      HEADER,
      "201,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open",
      "202,only-two-cols",
    ].join("\n");

    const loaded = loadText(csv, "test.csv");
    expect(loaded.requests).toHaveLength(1);
    expect(loaded.skipped).toHaveLength(1);
    expect(loaded.skipped[0].line).toBe(3);
    expect(loaded.summary.source.rowsSkipped).toBe(1);
  });
});
