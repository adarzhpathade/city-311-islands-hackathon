import {describe, expect, test} from "vitest";
import type {Request} from "../src/contract";
import {
  DEFAULT_QUERY,
  ageShare,
  countMatching,
  daysOpen,
  facetCounts,
  filterRequests,
  issuesByRequestId,
  oldestOpenDays,
  shortDay,
  type RequestQuery,
} from "../src/app/requestsView";
import type {TrustIssue} from "../src/contract";

function row(partial: Partial<Request> & {id: string}): Request {
  return {
    created: "08/04/2026 12:00:00 AM",
    closed: "",
    agency: "HPD",
    problem: "UNSANITARY CONDITION",
    borough: "QUEENS",
    status: "Open",
    createdStamp: Date.UTC(2026, 7, 4),
    day: "2026-08-04",
    elapsed: null,
    ...partial,
  };
}

const rows: Request[] = [
  row({id: "1", created: "08/10/2026 09:00:00 AM", createdStamp: Date.UTC(2026, 7, 10), agency: "DOT", problem: "Street Light", borough: "BRONX"}),
  row({id: "2", createdStamp: Date.UTC(2026, 7, 1), agency: "NYPD", problem: "Noise - Residential", borough: "BROOKLYN"}),
  row({id: "3", closed: "08/06/2026 11:00:00 PM", createdStamp: Date.UTC(2026, 7, 5), agency: "HPD", problem: "Heat", borough: "BRONX"}),
  row({id: "4", createdStamp: null, borough: ""}),
];

function ids(query: Partial<RequestQuery>): string[] {
  return filterRequests(rows, {...DEFAULT_QUERY, ...query}).map(r => r.id);
}

describe("All Requests view model", () => {
  test("default query keeps every row, newest first, with undated rows last", () => {
    expect(ids({})).toEqual(["1", "3", "2", "4"]);
  });

  test("oldest sorts ascending and keeps undated rows last", () => {
    expect(ids({sort: "oldest"})).toEqual(["2", "3", "1", "4"]);
  });

  test("longest open lists open requests first, oldest at the top", () => {
    expect(ids({sort: "longest-open"})).toEqual(["2", "1", "4", "3"]);
  });

  test("state filter separates open (no closed date) from closed", () => {
    expect(ids({state: "open"})).toEqual(["1", "2", "4"]);
    expect(ids({state: "closed"})).toEqual(["3"]);
  });

  test("borough and department filters combine with search", () => {
    expect(ids({borough: "BRONX"})).toEqual(["1", "3"]);
    expect(ids({agency: "HPD"})).toEqual(["3", "4"]);
    expect(ids({borough: "BRONX", state: "open", search: "light"})).toEqual(["1"]);
  });

  test("search matches request number, complaint type and department name", () => {
    expect(ids({search: "  2 "})).toEqual(["2"]);
    expect(ids({search: "street"})).toEqual(["1"]);
    expect(ids({search: "sanitation"})).toEqual([]);
    expect(ids({search: "police"})).toEqual(["2"]);
  });

  test("does not mutate the input array", () => {
    const copy = rows.map(r => r.id);
    filterRequests(rows, {...DEFAULT_QUERY, sort: "oldest"});
    expect(rows.map(r => r.id)).toEqual(copy);
  });

  test("daysOpen counts whole days to the as-of date", () => {
    expect(daysOpen(row({id: "x", createdStamp: Date.UTC(2026, 7, 4)}), "2026-08-14")).toBe(10);
    expect(daysOpen(row({id: "y", createdStamp: null}), "2026-08-14")).toBeNull();
  });

  test("shortDay reads the file's date text", () => {
    expect(shortDay("08/21/2026 01:37:15 PM")).toBe("21 Aug 2026");
    expect(shortDay("not a date")).toBe("not a date");
    expect(shortDay("")).toBe("");
  });

  test("countMatching applies every filter unless one facet is left out", () => {
    expect(countMatching(rows, DEFAULT_QUERY)).toBe(4);
    expect(countMatching(rows, {...DEFAULT_QUERY, borough: "BRONX"})).toBe(2);
    expect(countMatching(rows, {...DEFAULT_QUERY, borough: "BRONX"}, "borough")).toBe(4);
  });

  test("borough counts ignore the chosen borough but respect status and search", () => {
    const query: RequestQuery = {...DEFAULT_QUERY, borough: "BRONX", state: "open"};
    const counts = facetCounts(rows, query, "borough");
    expect(counts.get("BRONX")).toBe(1);
    expect(counts.get("BROOKLYN")).toBe(1);
    const searched = facetCounts(rows, {...DEFAULT_QUERY, search: "heat"}, "borough");
    expect(searched.get("BRONX")).toBe(1);
    expect(searched.has("QUEENS")).toBe(false);
  });

  test("status counts show all, open and closed under the other filters", () => {
    const hpd = facetCounts(rows, {...DEFAULT_QUERY, agency: "HPD"}, "state");
    expect([hpd.get("all"), hpd.get("open"), hpd.get("closed")]).toEqual([2, 1, 1]);
    const closedPicked = facetCounts(rows, {...DEFAULT_QUERY, borough: "BRONX", state: "closed"}, "state");
    expect([closedPicked.get("all"), closedPicked.get("open"), closedPicked.get("closed")]).toEqual([2, 1, 1]);
  });

  test("department counts respect the borough but not the department itself", () => {
    const counts = facetCounts(rows, {...DEFAULT_QUERY, borough: "BRONX", agency: "HPD"}, "agency");
    expect(counts.get("DOT")).toBe(1);
    expect(counts.get("HPD")).toBe(1);
    expect(counts.has("NYPD")).toBe(false);
  });

  test("oldestOpenDays is the longest open age, and 0 when nothing is open", () => {
    expect(oldestOpenDays(rows, "2026-08-14")).toBe(13);
    expect(oldestOpenDays([rows[2]], "2026-08-14")).toBe(0);
    expect(oldestOpenDays([], "2026-08-14")).toBe(0);
  });

  test("ageShare is a clamped fraction of the oldest open request", () => {
    expect(ageShare(13, 13)).toBe(1);
    expect(ageShare(4, 13)).toBeCloseTo(4 / 13);
    expect(ageShare(null, 13)).toBe(0);
    expect(ageShare(5, 0)).toBe(0);
    expect(ageShare(20, 10)).toBe(1);
  });

  test("issuesByRequestId groups Data Check issues by the ids they touch", () => {
    const trust: TrustIssue[] = [
      {kind: "blank-borough", label: "No borough given", count: 2, requestIds: ["1", "4"], excluded: false},
      {kind: "closed-before-created", label: "Closed before created", count: 1, requestIds: ["3"], excluded: true},
    ];
    const map = issuesByRequestId(trust);
    expect(map.get("1")?.map(issue => issue.kind)).toEqual(["blank-borough"]);
    expect(map.get("3")?.[0]?.excluded).toBe(true);
    expect(map.has("2")).toBe(false);
  });
});
