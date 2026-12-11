import {describe, expect, test} from "vitest";
import type {Request} from "../src/contract";
import {
  DEFAULT_QUERY,
  daysOpen,
  filterRequests,
  shortDay,
  type RequestQuery,
} from "../src/app/requestsView";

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
});
