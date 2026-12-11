import {readFileSync} from "node:fs";
import {describe, expect, test} from "vitest";
import {runLoad, type LoadEvent} from "../src/data/loadRun";
import {
  checkingDetail,
  describeProblem,
  formatBytes,
  isLargeFile,
  LARGE_FILE_BYTES,
  reduceLoadEvent,
  stageStep,
  startJob,
  STAGE_MIN_MS,
  successSummary,
} from "../src/app/loadPanelModel";

// AI is always stubbed as busy here, so these tests never reach /api/ai.
const busyAi = async () => ({ok: false as const, message: "AI is busy right now."});

async function run(text: string, name = "upload.csv"): Promise<LoadEvent[]> {
  const events: LoadEvent[] = [];
  await runLoad(new Blob([text]), name, event => events.push(event), {ask: busyAi});
  return events;
}

const HEADER = "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status";

describe("load panel: error copy", () => {
  test("a missing column names the column in display form and lists what is expected", () => {
    const copy = describeProblem({code: "missing-column", column: "created date"});
    expect(copy.title).toBe("A column is missing: Created Date.");
    expect(copy.body).toMatch(/Unique Key, Created Date, Closed Date, Agency, Problem \(or Complaint Type\), Borough, Status/);
  });

  test("zero usable rows quotes the real first skip and keeps the current data", () => {
    const copy = describeProblem({code: "no-usable-rows", skipped: 2, firstSkip: {line: 3, reason: "Unexpected field count (expected 7, got 2)."}});
    expect(copy.body).toBe("2 rows were skipped, e.g. line 3: Unexpected field count (expected 7, got 2). Your current data is still showing.");
  });

  test("empty, binary and header-only files each get their own sentence", () => {
    expect(describeProblem({code: "empty"}).title).toBe("This file is empty.");
    expect(describeProblem({code: "binary"}).title).toMatch(/does not look like a CSV/);
    expect(describeProblem({code: "no-rows"}).title).toMatch(/header but no request rows/);
  });
});

describe("load panel: formatting and thresholds", () => {
  test("sizes read as bytes, KB or MB", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
  });

  test("files over 50 MB are flagged, not refused", () => {
    expect(LARGE_FILE_BYTES).toBe(50 * 1024 * 1024);
    expect(isLargeFile(LARGE_FILE_BYTES)).toBe(false);
    expect(isLargeFile(LARGE_FILE_BYTES + 1)).toBe(true);
  });

  test("the checking line shows real counts only when they exist", () => {
    expect(checkingDetail(null, null)).toBeNull();
    expect(checkingDetail(22503, 3)).toBe("22,503 rows read · 3 skipped");
  });
});

describe("load panel: stage timing", () => {
  test("a stage stays up for its minimum before the display moves on", () => {
    expect(stageStep(0, 2, 1000, 1100)).toBe(STAGE_MIN_MS - 100);
    expect(stageStep(0, 2, 1000, 1000 + STAGE_MIN_MS)).toBe(0);
  });

  test("nothing happens once the display has caught up with the worker", () => {
    expect(stageStep(2, 2, 1000, 5000)).toBeNull();
  });
});

describe("load panel: job reducer", () => {
  test("events fold into the job and done becomes success", async () => {
    let job = startJob(1, "upload.csv", 100);
    const events = await run([HEADER, "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open", "2,bad"].join("\n"));
    for (const event of events) job = reduceLoadEvent(job, event);
    expect(job.status).toBe("success");
    if (job.status !== "success") throw new Error("expected success");
    expect(job.loaded.requests).toHaveLength(1);
    expect(successSummary(job.loaded)).toMatch(/^1 rows loaded · 1 skipped, e\.g\. line 3: /);
  });

  test("events for a job that is no longer running are ignored", () => {
    const job = startJob(1, "a.csv", 1);
    expect(reduceLoadEvent(job, {type: "counting"})).toMatchObject({status: "running", reached: 2});
    const done = {status: "error" as const, id: 1, name: "a.csv", bytes: 1, problem: {code: "empty" as const}};
    expect(reduceLoadEvent(done, {type: "counting"})).toBe(done);
  });
});

describe("load pipeline: real files", () => {
  test("the bundled 22k sample loads with every row and reports its stages in order", async () => {
    const text = readFileSync("fixtures/nyc-dec-2026-22k.csv", "utf8");
    const events = await run(text, "nyc-dec-2026-22k.csv");
    expect(events.map(e => e.type).filter(type => type !== "ai")).toEqual(["reading", "checking", "parsed", "counting", "done"]);
    expect(events.some(e => e.type === "ai")).toBe(false); // only a short code (OOS) is unfamiliar: no AI call
    const done = events[events.length - 1];
    if (done.type !== "done") throw new Error("expected done");
    expect(done.loaded.requests).toHaveLength(22500);
    expect(done.loaded.summary.source.name).toBe("nyc-dec-2026-22k.csv");
    expect(successSummary(done.loaded)).toBe("22,500 rows loaded · nothing skipped");
  });

  test("an empty file is reported as empty", async () => {
    const events = await run(readFileSync("fixtures/messy/empty.csv", "utf8"));
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "empty"}});
  });

  test("a header-only file is reported as having no request rows", async () => {
    const events = await run(readFileSync("fixtures/messy/header-only.csv", "utf8"));
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "no-rows"}});
  });

  test("a file with some malformed rows loads the good ones and reports the first real skip", async () => {
    const events = await run(readFileSync("fixtures/messy/broken-rows.csv", "utf8"));
    const last = events.at(-1);
    if (last?.type !== "done") throw new Error("expected done");
    expect(last.loaded.requests.length).toBeGreaterThan(0);
    expect(successSummary(last.loaded)).toMatch(/ skipped, e\.g\. line 3: Unexpected field count/);
  });

  test("a file where every row is malformed reports zero usable rows with the first real skip", async () => {
    const events = await run([HEADER, "1,bad", "2,also bad"].join("\n"));
    const last = events.at(-1);
    if (last?.type !== "error" || last.problem.code !== "no-usable-rows") throw new Error("expected no-usable-rows");
    expect(last.problem.firstSkip.line).toBe(2);
    expect(last.problem.skipped).toBe(2);
  });

  test("a file with no Borough column names the missing column", async () => {
    const text = ["Unique Key,Created Date,Closed Date,Agency,Problem,Status", "1,08/04/2026 12:00:00 AM,,NYPD,Noise,Open"].join("\n");
    const events = await run(text);
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "missing-column", column: "borough", aiNote: "busy"}});
  });

  test("a binary file is recognised before any parsing", async () => {
    const events = await run("PK\u0003\u0004\u0000\u0000binary");
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "binary"}});
  });
});
