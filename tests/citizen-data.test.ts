import fs from "node:fs";
import path from "node:path";
import {describe, expect, it} from "vitest";
import {AGENCY_NAMES} from "../src/contract";
import {parseRequests} from "../src/data/load";
import {buildComplaintCatalog, COMPLAINT_GROUPS} from "../src/citizen/catalog";
import {
  computeBoroughPublicView,
  computeExpectations,
  deriveSampleWindow,
  lookupReal311Request,
} from "../src/citizen/expectations";

const csvPath = path.resolve(process.cwd(), "data/requests.csv");
const {rows: requests} = parseRequests(fs.readFileSync(csvPath, "utf8"));
const windowInfo = deriveSampleWindow(requests);

describe("citizen expectations against real data/requests.csv", () => {
  it("derives the sample window and computes exact Parks in Queens figures", () => {
    expect(windowInfo.asOf).toBe("2026-12-04");
    expect(windowInfo.dayCount).toBe(4);
    expect(windowInfo.totalRows).toBe(8000);

    const parksQueens = computeExpectations(requests, {
      agency: "DPR",
      borough: "QUEENS",
      asOf: windowInfo.asOf,
      dayCount: windowInfo.dayCount,
    });

    expect(parksQueens.totalRequests).toBe(95);
    expect(parksQueens.openRequests).toBe(48);
    expect(parksQueens.typicalOpenAgeDays).toBe(122);
    expect(parksQueens.medianCloseHours).not.toBeNull();
    expect(parksQueens.medianCloseHours!).toBeCloseTo(80.82, 1);
  });

  it("looks up real 311 request #69945050 with still open age and percentile", () => {
    const result = lookupReal311Request(requests, "69945050", windowInfo.asOf, windowInfo.dayCount);
    expect(result).not.toBeNull();
    expect(result!.request.agency).toBe("DPR");
    expect(result!.request.borough).toBe("QUEENS");
    expect(result!.isOpen).toBe(true);
    expect(result!.openDays).toBe(122);
    expect(result!.stage).toBe("with_department");
    expect(result!.expectations.olderThanPct).toBe(98);
  });

  it("excludes closed-before-created and 0-second closures from medianCloseHours", () => {
    const synthetic = [
      {
        id: "1",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/03/2026 12:00:00 AM",
        agency: "DOT",
        problem: "Street Condition",
        borough: "QUEENS",
        status: "Closed",
        createdStamp: Date.UTC(2026, 7, 4),
        day: "2026-08-04",
        elapsed: null,
      },
      {
        id: "2",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 12:00:00 AM",
        agency: "DOT",
        problem: "Street Condition",
        borough: "QUEENS",
        status: "Closed",
        createdStamp: Date.UTC(2026, 7, 4),
        day: "2026-08-04",
        elapsed: null,
      },
      {
        id: "3",
        created: "08/04/2026 12:00:00 AM",
        closed: "08/04/2026 06:00:00 AM",
        agency: "DOT",
        problem: "Street Condition",
        borough: "QUEENS",
        status: "Closed",
        createdStamp: Date.UTC(2026, 7, 4),
        day: "2026-08-04",
        elapsed: 6,
      },
    ];
    const stats = computeExpectations(synthetic, {
      agency: "DOT",
      borough: "QUEENS",
      asOf: "2026-12-04",
      dayCount: 1,
    });
    expect(stats.closedValidCount).toBe(1);
    expect(stats.medianCloseHours).toBe(6);
  });

  it("builds grouped complaint catalog with every item mapped to AGENCY_NAMES", () => {
    const groups = buildComplaintCatalog(requests);
    expect(groups.map(g => g.name)).toEqual([...COMPLAINT_GROUPS]);
    const allItems = groups.flatMap(g => g.items);
    expect(allItems.length).toBeGreaterThan(90);
    for (const item of allItems) {
      expect(item.agency in AGENCY_NAMES).toBe(true);
      expect(item.agencyName).toBe(AGENCY_NAMES[item.agency]);
    }
  });

  it("computes public borough view for Queens without analyst or banned wording", () => {
    const queens = computeBoroughPublicView(requests, "QUEENS", windowInfo.asOf, windowInfo.dayCount);
    expect(queens.totalRequests).toBe(2129);
    expect(queens.openRequests).toBe(98);
    expect(queens.topOpenProblems).toHaveLength(3);
    expect(queens.topOpenProblems[0]).toMatchObject({
      problem: "Overgrown Tree/Branches",
      agency: "DPR",
      openCount: 22,
    });
    expect(queens.departments.length).toBeGreaterThan(5);

    const serialized = JSON.stringify(queens);
    expect(serialized).not.toMatch(/\b(ignored|neglected|hazards?|escalate|backlogged)\b/i);
  });
});
