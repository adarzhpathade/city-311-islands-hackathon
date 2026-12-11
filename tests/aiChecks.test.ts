import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {analyze} from "../src/analysis";
import type {Request, Summary} from "../src/contract";
import {cleanSuggestions, runCheck} from "../src/ai/checks";
import {loadText} from "../src/data/load";

const sample = loadText(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"), "sample");

function row(over: Partial<Request> & {id: string}): Request {
  const created = over.created ?? "";
  return {
    id: over.id,
    created,
    closed: over.closed ?? "",
    agency: over.agency ?? "DPR",
    problem: over.problem ?? "Tree",
    borough: over.borough ?? "QUEENS",
    status: over.status ?? "Open",
    createdStamp: over.createdStamp ?? null,
    day: over.day ?? "2026-10-01",
    elapsed: over.elapsed ?? null,
  };
}

/** Summary for hand-made rows, built by the real analysis so the agencies and as-of match the app. */
function summaryFor(rows: Request[], asOf: string): Summary {
  const summary = analyze(rows, "hand-made");
  return {...summary, source: {...summary.source, asOf}};
}

describe("checks on the sample file", () => {
  it("finds the batch closes and the empty days", () => {
    const batch = runCheck("batch-close", sample.requests, sample.summary);
    expect(batch.holds).toBe(true);
    expect(batch.count).toBe(173);
    expect(batch.requestIds.length).toBe(173);
    expect(batch.detail).toContain("Housing request");

    const gaps = runCheck("empty-days", sample.requests, sample.summary);
    expect(gaps.holds).toBe(true);
    expect(gaps.count).toBe(23);
    expect(gaps.detail).toContain("23 of the 27 days");
  });

  it("finds the long-open requests with real counts", () => {
    const old = runCheck("long-open", sample.requests, sample.summary);
    expect(old.holds).toBe(true);
    expect(old.count).toBe(257);
    expect(old.detail).toContain("257 requests with no closed date");
  });

  it("does not show a problem that is not there", () => {
    expect(runCheck("duplicate-ids", sample.requests, sample.summary).holds).toBe(false);
    expect(runCheck("after-as-of", sample.requests, sample.summary).holds).toBe(false);
    expect(runCheck("one-borough-agency", sample.requests, sample.summary).holds).toBe(false);
  });
});

describe("checks on hand-made rows", () => {
  it("batch-close needs ten requests from one department closed at the same time", () => {
    const same = "08/04/2026 10:00:00 AM";
    const ten = Array.from({length: 10}, (_, i) => row({id: `B${i}`, closed: same, created: "08/01/2026 9:00:00 AM"}));
    const nine = ten.slice(0, 9);
    expect(runCheck("batch-close", ten, summaryFor(ten, "2026-08-05")).holds).toBe(true);
    const none = runCheck("batch-close", nine, summaryFor(nine, "2026-08-05"));
    expect(none.holds).toBe(false);
    expect(none.count).toBe(0);
  });

  it("duplicate-ids lists the repeated ID once", () => {
    const rows = [row({id: "A"}), row({id: "A"}), row({id: "B"})];
    const result = runCheck("duplicate-ids", rows, summaryFor(rows, "2026-10-02"));
    expect(result.holds).toBe(true);
    expect(result.requestIds).toEqual(["A"]);
    expect(result.count).toBe(1);
  });

  it("long-open counts only open rows older than 30 days before as-of, within one department when asked", () => {
    const asOf = "2026-12-04";
    const stamp = Date.parse("2026-10-01T00:00:00Z");
    const rows = [
      row({id: "OLD", createdStamp: stamp, day: "2026-10-01"}),
      row({id: "NEW", createdStamp: Date.parse("2026-11-28T00:00:00Z"), day: "2026-11-28"}),
      row({id: "OTHER", agency: "NYPD", createdStamp: stamp, day: "2026-10-01"}),
    ];
    const summary = summaryFor(rows, asOf);
    const all = runCheck("long-open", rows, summary);
    expect(all.requestIds.sort()).toEqual(["OLD", "OTHER"]);
    const parks = runCheck("long-open", rows, summary, "DPR");
    expect(parks.requestIds).toEqual(["OLD"]);
    expect(parks.detail).toContain("64 days");
  });

  it("after-as-of finds a created or closed date after the as-of day", () => {
    const rows = [row({id: "LATE", day: "2026-12-10"}), row({id: "OK", day: "2026-11-01", closed: "12/12/2026 9:00:00 AM"})];
    const result = runCheck("after-as-of", rows, summaryFor(rows, "2026-12-04"));
    expect(result.holds).toBe(true);
    expect(result.requestIds.sort()).toEqual(["LATE", "OK"]);
  });

  it("one-borough-agency needs 30 requests and 90% in one borough", () => {
    const rows = [
      ...Array.from({length: 27}, (_, i) => row({id: `Q${i}`, borough: "QUEENS"})),
      ...Array.from({length: 3}, (_, i) => row({id: `M${i}`, borough: "MANHATTAN"})),
    ];
    const hit = runCheck("one-borough-agency", rows, summaryFor(rows, "2026-10-02"));
    expect(hit.holds).toBe(true);
    expect(hit.count).toBe(30);
    expect(hit.detail).toContain("27 of 30 Parks requests (90%) are in Queens.");

    const miss = [...Array.from({length: 26}, (_, i) => row({id: `Q${i}`, borough: "QUEENS"})), ...Array.from({length: 4}, (_, i) => row({id: `M${i}`, borough: "MANHATTAN"}))];
    expect(runCheck("one-borough-agency", miss, summaryFor(miss, "2026-10-02")).holds).toBe(false);
  });
});

describe("cleanSuggestions", () => {
  it("keeps only real check kinds and known agencies, without repeats, in the AI's order", () => {
    const rows = [row({id: "A", agency: "DPR"})];
    const summary = summaryFor(rows, "2026-10-02");
    const cleaned = cleanSuggestions(
      [
        {kind: "made-up", why: "x"},
        {kind: "long-open", agency: "DPR", why: "first"},
        {kind: "long-open", agency: "DPR", why: "repeat"},
        {kind: "empty-days", agency: "ZZZ", why: "unknown agency is dropped"},
      ],
      summary,
    );
    expect(cleaned).toEqual([
      {kind: "long-open", agency: "DPR", why: "first"},
      {kind: "empty-days", agency: null, why: "unknown agency is dropped"},
    ]);
  });
});
