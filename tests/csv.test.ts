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

describe("K-3.2: flexible column order, extra columns, and aliases", () => {
  test("reads 40+ reordered columns with Complaint Type and NYC Open Data aliases", () => {
    const extraCols = Array.from({length: 35}, (_, i) => `Extra Col ${i + 1}`);
    const header = [
      "Status",
      ...extraCols.slice(0, 15),
      "Complaint Type",
      "Boro",
      ...extraCols.slice(15, 25),
      "Created-Date",
      "Agency Code",
      ...extraCols.slice(25),
      "Closed Date",
      "Unique_Key",
    ];
    const row = [
      "Closed",
      ...extraCols.slice(0, 15).map(() => "ignored"),
      "Damaged Tree",
      "QUEENS",
      ...extraCols.slice(15, 25).map(() => "x"),
      "08/04/2026 12:00:00 AM",
      "DPR",
      ...extraCols.slice(25).map(() => ""),
      "08/04/2026 02:00:00 AM",
      "900001",
    ];

    const {rows, skipped} = readRequestsWithSkipped([header.join(","), row.join(",")].join("\n"));
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      {
        id: "900001",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 02:00:00 AM",
        agency: "DPR",
        problem: "Damaged Tree",
        borough: "QUEENS",
        status: "Closed",
      },
    ]);
  });

  test("prefers primary column names over fallback aliases", () => {
    const csv = [
      "ID,Unique Key,Created Date,Closed Date,Agency,Complaint Type,Borough,Status",
      "wrong-id,real-key,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open",
    ].join("\n");

    const {rows} = readRequestsWithSkipped(csv);
    expect(rows[0].id).toBe("real-key");
  });
});

describe("K-3.4: CSV file quirks", () => {
  test("handles BOM, CRLF, quoted commas, escaped quotes, padded quotes, and blank trailing lines", () => {
    const csv =
      "\uFEFF" +
      [
        "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status",
        '401,08/04/2026 12:00:00 AM,,"DSNY","Dirty Condition, ""Sidewalk""","STATEN ISLAND",Open',
        '402,08/04/2026 12:01:00 AM,08/04/2026 01:01:00 AM,NYPD, "Noise, Street/Sidewalk" ,BRONX,Closed',
        "",
        "",
      ].join("\r\n") +
      "\r\n\r\n";

    const {rows, skipped} = readRequestsWithSkipped(csv);
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      {
        id: "401",
        created: "08/04/2026 12:00:00 AM",
        closed: "",
        agency: "DSNY",
        problem: 'Dirty Condition, "Sidewalk"',
        borough: "STATEN ISLAND",
        status: "Open",
      },
      {
        id: "402",
        created: "08/04/2026 12:01:00 AM",
        closed: "08/04/2026 01:01:00 AM",
        agency: "NYPD",
        problem: "Noise, Street/Sidewalk",
        borough: "BRONX",
        status: "Closed",
      },
    ]);
  });

  test("handles empty files, BOM-only files, and header-only files without throwing", () => {
    expect(readRequestsWithSkipped("")).toEqual({rows: [], skipped: []});
    expect(readRequestsWithSkipped("\uFEFF\r\n  \r\n")).toEqual({rows: [], skipped: []});
    expect(readRequestsWithSkipped(`${HEADER}\r\n\r\n`)).toEqual({rows: [], skipped: []});
  });
});

describe("K-3.10: 100k-row parsing speed", () => {
  test("parses 100,000 rows under 2 seconds", () => {
    const sampleLine = "69946550,08/04/2026 12:00:14 AM,08/04/2026 10:58:25 AM,DPR,Damaged Tree,QUEENS,Closed";
    const bigCsv = HEADER + "\n" + Array.from({length: 100000}, () => sampleLine).join("\n") + "\n";

    const started = performance.now();
    const {rows, skipped} = readRequestsWithSkipped(bigCsv);
    const elapsedMs = performance.now() - started;

    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(100000);
    expect(elapsedMs).toBeLessThan(2000);
  });
});
