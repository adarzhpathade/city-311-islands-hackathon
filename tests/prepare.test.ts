import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {readRequests} from "../csv.js";
import {daily, prepare} from "../counts.js";
import type {Request} from "../src/contract";

const sample = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");

describe("K-2.1: created date parsing", () => {
  test("parses US month/day created dates without swapping", () => {
    const rows = prepare([
      {
        id: "1",
        created: "08/12/2026 12:00:00 AM",
        closed: "08/12/2026 02:00:00 AM",
        agency: "DPR",
        problem: "Damaged Tree",
        borough: "QUEENS",
        status: "Closed",
      },
      {
        id: "2",
        created: "08/21/2026 08:15:30 AM",
        closed: "",
        agency: "TLC",
        problem: "Taxi Complaint",
        borough: "MANHATTAN",
        status: "Open",
      },
      {
        id: "3",
        created: "08/30/2026 04:33:00 AM",
        closed: "",
        agency: "NYPD",
        problem: "Noise",
        borough: "BRONX",
        status: "Open",
      },
    ]) as Request[];

    expect(rows.map(row => row.day)).toEqual([
      "2026-08-12",
      "2026-08-21",
      "2026-08-30",
    ]);
    expect(rows[0].createdStamp).toBe(Date.UTC(2026, 7, 12, 0, 0, 0));
    expect(rows[1].createdStamp).toBe(Date.UTC(2026, 7, 21, 8, 15, 30));
    expect(rows[2].createdStamp).toBe(Date.UTC(2026, 7, 30, 4, 33, 0));
  });

  test("bundled sample keeps all 4 August days with 2,000 requests each", () => {
    const rows = prepare(readRequests(sample));
    expect(daily(rows)).toEqual([
      ["2026-08-04", 2000],
      ["2026-08-12", 2000],
      ["2026-08-21", 2000],
      ["2026-08-30", 2000],
    ]);
  });
});
