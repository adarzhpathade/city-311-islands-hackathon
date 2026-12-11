import {describe, expect, test} from "vitest";
import {readRequests, readRequestsWithSkipped} from "../csv.js";

const HEADER = "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status";

describe("K-2.7: skip malformed CSV rows and report line + reason", () => {
  test("skips a row with unexpected field count and keeps valid rows", () => {
    const csv = [
      HEADER,
      "101,08/04/2026 12:00:00 AM,08/04/2026 01:00:00 AM,NYPD,Noise,BRONX,Closed",
      "102,broken-row-missing-columns",
      "103,08/04/2026 12:05:00 AM,,DPR,Damaged Tree,QUEENS,Open",
    ].join("\n");

    const skipped: Array<{line: number; reason: string}> = [];
    const rows = readRequests(csv, (item: {line: number; reason: string}) => skipped.push(item));

    expect(rows.map(r => r.id)).toEqual(["101", "103"]);
    expect(skipped).toHaveLength(1);
    expect(skipped[0].line).toBe(3);
    expect(skipped[0].reason).toMatch(/field count/i);
  });

  test("skips a row with bad quotes and continues loading later rows", () => {
    const csv = [
      HEADER,
      "201,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open",
      '202,08/04/2026 12:01:00 AM,,DOT,"bad"quote,BROOKLYN,Open',
      "203,08/04/2026 12:02:00 AM,,HPD,Heat,MANHATTAN,Open",
    ].join("\n");

    const result = readRequestsWithSkipped(csv);
    expect(result.rows.map(r => r.id)).toEqual(["201", "203"]);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].line).toBe(3);
    expect(result.skipped[0].reason).toMatch(/quote/i);
  });

  test("skips a trailing row with an unclosed quote without losing earlier rows", () => {
    const csv = [
      HEADER,
      "301,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open",
      '302,08/04/2026 12:01:00 AM,,DPR,"unclosed quote,QUEENS,Open',
    ].join("\n");

    const result = readRequestsWithSkipped(csv);
    expect(result.rows.map(r => r.id)).toEqual(["301"]);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].line).toBe(3);
    expect(result.skipped[0].reason).toMatch(/quote/i);
  });
});
