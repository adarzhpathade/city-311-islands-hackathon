import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {readRequests} from "../csv.js";
import {NO_BOROUGH, byBorough, closeTimeIssues, daily, meanElapsed, medianElapsedByAgency, noBoroughIds, per100k, prepare, statusDateMismatchIds} from "../counts.js";
import {POPULATION_2020, type Request} from "../src/contract";

type PreparedRow = Request & {closeIssue: string | null};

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

describe("K-2.2: open requests elapsed time", () => {
  test("open requests get elapsed = null and are excluded from meanElapsed", () => {
    const rows = prepare([
      {
        id: "1",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 04:00:00 AM",
        agency: "NYPD",
        problem: "Noise",
        borough: "BRONX",
        status: "Closed",
      },
      {
        id: "2",
        created: "08/04/2026 12:01:49 AM",
        closed: "",
        agency: "DHS",
        problem: "Encampment",
        borough: "MANHATTAN",
        status: "In Progress",
      },
    ]) as Request[];

    expect(rows[0].elapsed).toBe(4);
    expect(rows[1].elapsed).toBeNull();
    expect(meanElapsed(rows)).toBe(4);
    expect(meanElapsed([rows[1]])).toBeNull();
  });

  test("bundled sample sets elapsed = null for all 257 rows with no closed date", () => {
    const rows = prepare(readRequests(sample)) as Request[];
    const openRows = rows.filter(row => !row.closed);
    expect(openRows).toHaveLength(257);
    expect(openRows.every(row => row.elapsed === null)).toBe(true);
  });
});

describe("K-2.3: negative and zero close times", () => {
  test("flags negative and zero close times and excludes them from elapsed numbers", () => {
    const rows = prepare([
      {
        id: "neg",
        created: "08/04/2026 05:00:00 AM",
        closed: "08/04/2026 03:00:00 AM",
        agency: "NYPD",
        problem: "Noise",
        borough: "BRONX",
        status: "Closed",
      },
      {
        id: "zero",
        created: "08/04/2026 05:00:00 AM",
        closed: "08/04/2026 05:00:00 AM",
        agency: "DOT",
        problem: "Street Condition",
        borough: "QUEENS",
        status: "Closed",
      },
      {
        id: "valid",
        created: "08/04/2026 05:00:00 AM",
        closed: "08/04/2026 11:00:00 AM",
        agency: "DPR",
        problem: "Damaged Tree",
        borough: "BROOKLYN",
        status: "Closed",
      },
    ]) as PreparedRow[];

    expect(rows[0].elapsed).toBeNull();
    expect(rows[0].closeIssue).toBe("closed-before-created");

    expect(rows[1].elapsed).toBeNull();
    expect(rows[1].closeIssue).toBe("closed-same-second");

    expect(rows[2].elapsed).toBe(6);
    expect(rows[2].closeIssue).toBeNull();

    expect(meanElapsed(rows)).toBe(6);
    expect(closeTimeIssues(rows)).toEqual({
      closedBeforeCreated: ["neg"],
      closedSameSecond: ["zero"],
    });
  });

  test("bundled sample flags 11 negative and 48 same-second close times with elapsed = null", () => {
    const rows = prepare(readRequests(sample)) as PreparedRow[];
    const issues = closeTimeIssues(rows);

    expect(issues.closedBeforeCreated).toHaveLength(11);
    expect(issues.closedSameSecond).toHaveLength(48);

    const flaggedIds = new Set([...issues.closedBeforeCreated, ...issues.closedSameSecond]);
    const flaggedRows = rows.filter(row => flaggedIds.has(row.id));
    expect(flaggedRows).toHaveLength(59);
    expect(flaggedRows.every(row => row.elapsed === null)).toBe(true);
  });
});

describe("K-2.4: missing and unspecified boroughs", () => {
  test('turns "Unspecified" and blank boroughs into "No borough given" and keeps them out of comparisons/rates', () => {
    const rows = prepare([
      {
        id: "1",
        created: "08/04/2026 12:00:00 AM",
        closed: "",
        agency: "NYPD",
        problem: "Noise",
        borough: "Unspecified",
        status: "Open",
      },
      {
        id: "2",
        created: "08/04/2026 12:05:00 AM",
        closed: "",
        agency: "DOT",
        problem: "Street Light Condition",
        borough: "  ",
        status: "Open",
      },
      {
        id: "3",
        created: "08/04/2026 12:10:00 AM",
        closed: "",
        agency: "DPR",
        problem: "Damaged Tree",
        borough: "Queens",
        status: "Open",
      },
    ]) as PreparedRow[];

    expect(NO_BOROUGH).toBe("No borough given");
    expect(rows.map(row => row.borough)).toEqual([
      "No borough given",
      "No borough given",
      "QUEENS",
    ]);
    expect(byBorough(rows)).toEqual([["QUEENS", 1]]);
    expect(noBoroughIds(rows)).toEqual(["1", "2"]);
    expect(per100k(2, "No borough given", POPULATION_2020)).toBeNull();
    expect(per100k(2405, "QUEENS", POPULATION_2020)).toBeCloseTo((2405 / POPULATION_2020.QUEENS) * 100000);
  });

  test("bundled sample keeps the 4 unspecified rows out of byBorough and reports their IDs", () => {
    const rows = prepare(readRequests(sample)) as PreparedRow[];
    const missing = noBoroughIds(rows);
    const counts = byBorough(rows);

    expect(missing).toHaveLength(4);
    expect(counts.map(([name]) => name)).not.toContain("UNSPECIFIED");
    expect(counts.map(([name]) => name)).not.toContain("No borough given");
    expect(counts).toHaveLength(5);
    expect(counts.reduce((sum, [, count]) => sum + count, 0)).toBe(7996);
  });
});

describe("K-2.6: status vs closed-date mismatch", () => {
  test("detects both directions of mismatch with request IDs", () => {
    const rows = prepare([
      {
        id: "has-date-not-closed",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 02:00:00 AM",
        agency: "NYPD",
        problem: "Noise",
        borough: "BRONX",
        status: "Assigned",
      },
      {
        id: "closed-no-date",
        created: "08/04/2026 12:00:00 AM",
        closed: "",
        agency: "DOT",
        problem: "Pothole",
        borough: "QUEENS",
        status: "Closed",
      },
      {
        id: "ok-closed",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 02:00:00 AM",
        agency: "DPR",
        problem: "Damaged Tree",
        borough: "BROOKLYN",
        status: "Closed",
      },
      {
        id: "ok-open",
        created: "08/04/2026 12:00:00 AM",
        closed: "",
        agency: "TLC",
        problem: "Taxi Complaint",
        borough: "MANHATTAN",
        status: "In Progress",
      },
    ]) as PreparedRow[];

    expect(statusDateMismatchIds(rows)).toEqual([
      "has-date-not-closed",
      "closed-no-date",
    ]);
  });

  test("bundled sample detects all 39 status vs closed-date mismatches", () => {
    const rows = prepare(readRequests(sample)) as PreparedRow[];
    expect(statusDateMismatchIds(rows)).toHaveLength(39);
  });
});

describe("K-2.9: median close time per agency", () => {
  test("computes per-agency median ignoring open and invalid rows", () => {
    const rows = prepare([
      {id: "1", created: "08/04/2026 12:00:00 AM", closed: "08/04/2026 01:00:00 AM", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "2", created: "08/04/2026 12:00:00 AM", closed: "08/04/2026 02:00:00 AM", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "3", created: "08/04/2026 12:00:00 AM", closed: "08/08/2026 04:00:00 AM", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "4", created: "08/04/2026 12:00:00 AM", closed: "", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Open"},
      {id: "5", created: "08/04/2026 12:00:00 AM", closed: "08/04/2026 03:00:00 AM", agency: "HPD", problem: "Heat", borough: "QUEENS", status: "Closed"},
      {id: "6", created: "08/04/2026 12:00:00 AM", closed: "08/04/2026 07:00:00 AM", agency: "HPD", problem: "Heat", borough: "QUEENS", status: "Closed"},
      {id: "7", created: "08/04/2026 12:00:00 AM", closed: "", agency: "TLC", problem: "Taxi", borough: "MANHATTAN", status: "Open"},
    ]) as PreparedRow[];

    expect(medianElapsedByAgency(rows)).toEqual([
      ["HPD", 5],
      ["NYPD", 2],
      ["TLC", null],
    ]);
  });

  test("bundled sample medians differ sharply by agency", () => {
    const rows = prepare(readRequests(sample)) as PreparedRow[];
    const medians = Object.fromEntries(medianElapsedByAgency(rows));

    expect(medians.NYPD).toBeCloseTo(1.29, 1);
    expect(medians.HPD).toBeCloseTo(266.0, 1);
    expect(medians.DCWP).toBeCloseTo(742.18, 1);
  });
});

describe("K-3.3: date formats (US 12-hour, ISO, ISO with T and ms)", () => {
  test("parses US 12-hour edge cases, ISO, ISO with T/ms, and ISO with Z/offset", () => {
    const rows = prepare([
      {id: "us-midnight", created: "8/4/2026 12:00 AM", closed: "8/4/2026 12:30 PM", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "iso-date", created: "2026-08-04", closed: "2026-08-05", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "iso-space", created: "2026-08-04 01:00:00", closed: "2026-08-04 04:00:00", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "iso-t-ms", created: "2026-08-04T08:15:30.500", closed: "2026-08-04T10:15:30.500", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "iso-t-ms-z", created: "2026-08-04T08:15:30.250Z", closed: "2026-08-04T09:15:30.250Z", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
      {id: "iso-offset", created: "2026-08-04T08:00:00-04:00", closed: "2026-08-04T12:30:00Z", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Closed"},
    ]) as PreparedRow[];

    expect(rows[0].createdStamp).toBe(Date.UTC(2026, 7, 4, 0, 0, 0));
    expect(rows[0].elapsed).toBe(12.5);
    expect(rows[1].day).toBe("2026-08-04");
    expect(rows[1].elapsed).toBe(24);
    expect(rows[2].elapsed).toBe(3);
    expect(rows[3].createdStamp).toBe(Date.UTC(2026, 7, 4, 8, 15, 30, 500));
    expect(rows[3].elapsed).toBe(2);
    expect(rows[4].createdStamp).toBe(Date.UTC(2026, 7, 4, 8, 15, 30, 250));
    expect(rows[4].elapsed).toBe(1);
    expect(rows[5].createdStamp).toBe(Date.UTC(2026, 7, 4, 12, 0, 0));
    expect(rows[5].elapsed).toBe(0.5);
  });

  test("rejects impossible calendar dates", () => {
    const rows = prepare([
      {id: "bad-us", created: "02/30/2026 12:00:00 AM", closed: "", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Open"},
      {id: "bad-iso", created: "2026-13-01T00:00:00Z", closed: "", agency: "NYPD", problem: "Noise", borough: "BRONX", status: "Open"},
    ]) as PreparedRow[];

    expect(rows[0].createdStamp).toBeNull();
    expect(rows[0].day).toBe("");
    expect(rows[1].createdStamp).toBeNull();
    expect(rows[1].day).toBe("");
  });
});
