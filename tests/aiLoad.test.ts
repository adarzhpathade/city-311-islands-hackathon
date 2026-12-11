// AI column and value matching in the load flow. Nothing here calls the real API: every AI
// answer comes from an injected fake ask function.
import {readFileSync} from "node:fs";
import {describe, expect, test} from "vitest";
import {inspectColumns, readRequestsWithSkipped} from "../csv.js";
import {parseTimestamp} from "../counts.js";
import {
  applyValueMatches,
  aiSummaryLine,
  columnsInput,
  unknownValues,
  verifyColumnReply,
  verifyValueReply,
  type AskFn,
  type RawRow,
} from "../src/data/aiMatch";
import {runLoad, type LoadEvent} from "../src/data/loadRun";
import {describeProblem, undoChoice} from "../src/app/loadPanelModel";
import {AGENCY_NAMES} from "../src/contract";

const FIXTURE = "fixtures/messy-ai/renamed-columns.csv";
const fixtureText = () => readFileSync(FIXTURE, "utf8");
const HEADER = "Unique Key,Created Date,Closed Date,Agency,Problem,Borough,Status";

// The fixture's real header names, mapped to the fields they stand for.
const FIXTURE_MAP = {
  id: "Ticket No",
  created: "Opened On",
  closed: "Resolved On",
  agency: "Dept",
  problem: "Issue",
  borough: "Area",
  status: "State",
};

// What a good model would answer for the fixture (the inverse of scripts/make-messy-ai-fixture.mjs).
const FULL_AGENCY_NAMES: Record<string, string> = {
  "Dept of Consumer and Worker Protection": "DCWP",
  "Dept of Environmental Protection": "DEP",
  "Dept of Homeless Services": "DHS",
  "Dept of Buildings": "DOB",
  "Health Dept": "DOHMH",
  "Dept of Transportation": "DOT",
  "Dept of Parks & Recreation": "DPR",
  "Dept of Sanitation": "DSNY",
  "Economic Development Corporation": "EDC",
  "Housing Preservation & Development": "HPD",
  "Police Department": "NYPD",
  "Office of Technology & Innovation": "OTI",
  "Taxi & Limousine Commission": "TLC",
};

function goodAnswers(): AskFn {
  return async (task, input) => {
    if (task === "columns") {
      return {
        ok: true,
        model: "stub",
        result: {mapping: Object.entries(FIXTURE_MAP).map(([field, column]) => ({field, column}))},
      };
    }
    const values = input as {borough: string[]; agency: string[]; status: string[]};
    const borough = values.borough.flatMap(from => {
      const to = ({BKLYN: "BROOKLYN", "Kings County": "BROOKLYN", Bx: "BRONX", "S.I.": "STATEN ISLAND"} as Record<string, string>)[from];
      return to ? [{from, to}] : [];
    });
    const agency = values.agency.flatMap(from => (FULL_AGENCY_NAMES[from] ? [{from, to: FULL_AGENCY_NAMES[from]}] : []));
    const status = values.status.flatMap(from => {
      if (from === "Closed - Resolved") return [{from, to: "Closed"}];
      if (from === "In Progress") return [{from, to: "Open"}];
      return [];
    });
    return {ok: true, model: "stub", result: {borough, agency, status}};
  };
}

const busy: AskFn = async () => ({ok: false, message: "AI is busy right now."});

async function run(text: string, ask: AskFn, options: {rulesOnly?: boolean} = {}): Promise<LoadEvent[]> {
  const events: LoadEvent[] = [];
  await runLoad(new Blob([text]), "upload.csv", event => events.push(event), {ask, ...options});
  return events;
}

/** Department totals over a list of rows, for comparing two loads. */
function totals(rows: {agency: string}[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) out[row.agency] = (out[row.agency] ?? 0) + 1;
  return out;
}

describe("csv: inspectColumns and columnMap", () => {
  test("inspectColumns lists the headers, up to 3 non-empty samples per column, and every missing field", () => {
    const inspection = inspectColumns(fixtureText()) as {headers: string[]; samples: string[][]; missing: string[]};
    expect(inspection.headers).toEqual(["Area", "Ticket No", "Issue", "State", "Dept", "Resolved On", "Opened On"]);
    expect(inspection.samples).toHaveLength(7);
    for (const values of inspection.samples) {
      expect(values.length).toBeGreaterThan(0);
      expect(values.length).toBeLessThanOrEqual(3);
      expect(values.every(value => value.trim() === value && value !== "")).toBe(true);
    }
    expect(inspection.missing).toEqual(["id", "created", "closed", "agency", "problem", "borough", "status"]);
  });

  test("inspectColumns reports only the fields the usual names cannot find", () => {
    const inspection = inspectColumns(["Unique Key,Opened On,Closed Date,Agency,Problem,Borough,Status", "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open"].join("\n"));
    expect(inspection.missing).toEqual(["created"]);
  });

  test("readRequestsWithSkipped reads the fixture with its column map", () => {
    const {rows, skipped} = readRequestsWithSkipped(fixtureText(), FIXTURE_MAP);
    expect(skipped).toEqual([]);
    expect(rows.length).toBe(500);
    expect(rows[0]).toMatchObject({id: "69946550", borough: "Queens", agency: "Dept of Parks & Recreation", status: "Closed - Resolved"});
  });

  test("without a map the first missing column still throws the same message as before", () => {
    expect(() => readRequestsWithSkipped(fixtureText())).toThrow("Missing column: unique key");
  });

  test("a map entry overrides the alias for that field only", () => {
    const text = ["Ticket,Created Date,Closed Date,Agency,Problem,Borough,Status", "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open"].join("\n");
    expect(() => readRequestsWithSkipped(text)).toThrow("Missing column: unique key");
    const {rows} = readRequestsWithSkipped(text, {id: "Ticket"});
    expect(rows[0].id).toBe("1");
  });
});

describe("column reply verification", () => {
  const inspection = inspectColumns(fixtureText()) as {headers: string[]; samples: string[][]; missing: string[]};
  const replyFor = (overrides: Record<string, string> = {}) => ({
    mapping: Object.entries({...FIXTURE_MAP, ...overrides}).map(([field, column]) => ({field, column})),
  });

  test("accepts a complete mapping whose created column reads as dates", () => {
    const checked = verifyColumnReply(inspection.headers, inspection.samples, inspection.missing as never, replyFor());
    expect(checked.ok).toBe(true);
    if (checked.ok) expect(checked.matches).toHaveLength(7);
  });

  test("rejects a map whose created column does not parse as dates", () => {
    const checked = verifyColumnReply(inspection.headers, inspection.samples, inspection.missing as never, replyFor({created: "Area", borough: "Opened On"}));
    expect(checked).toEqual({ok: false, reason: "created column does not read as dates"});
  });

  test("rejects a mapping that leaves a required field out", () => {
    const reply = {mapping: replyFor().mapping.filter(pair => pair.field !== "borough")};
    const checked = verifyColumnReply(inspection.headers, inspection.samples, inspection.missing as never, reply);
    expect(checked).toEqual({ok: false, reason: "not mapped: borough"});
  });

  test("rejects a column that is not in the header, and a column used twice", () => {
    const invented = verifyColumnReply(inspection.headers, inspection.samples, inspection.missing as never, replyFor({id: "Nope"}));
    expect(invented.ok).toBe(false);
    const twice = verifyColumnReply(inspection.headers, inspection.samples, inspection.missing as never, replyFor({closed: "Opened On"}));
    expect(twice.ok).toBe(false);
  });

  test("a map that reuses a column the usual names already found is rejected", () => {
    const text = ["Unique Key,Created Date,Closed Date,Agency,Issue,Borough,Status", "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open"].join("\n");
    const {inspection: found, input, claimed} = columnsInput(text);
    expect(input.missing).toEqual(["problem"]);
    expect(claimed).toContain("Agency");
    const clash = verifyColumnReply(input.headers, found.samples, input.missing, {mapping: [{field: "problem", column: "Agency"}]}, claimed);
    expect(clash).toEqual({ok: false, reason: "not mapped: problem"});
    const fine = verifyColumnReply(input.headers, found.samples, input.missing, {mapping: [{field: "problem", column: "Issue"}]}, claimed);
    expect(fine.ok).toBe(true);
  });
});

describe("value matching", () => {
  test("unknownValues lists only spellings the rules do not know; open-ish statuses are known", () => {
    const rows: RawRow[] = [
      {id: "1", created: "", closed: "", agency: "DPR", problem: "", borough: "QUEENS", status: "Closed"},
      {id: "2", created: "", closed: "", agency: "Dept of Parks", problem: "", borough: "BKLYN", status: "Closed - Resolved"},
      {id: "3", created: "", closed: "", agency: "DPR", problem: "", borough: "Unspecified", status: "Unspecified"},
      {id: "4", created: "", closed: "", agency: "DPR", problem: "", borough: "Queens", status: "In Progress"},
      {id: "5", created: "", closed: "", agency: "DPR", problem: "", borough: "Queens", status: "Assigned"},
    ];
    expect(unknownValues(rows)).toEqual({borough: ["BKLYN"], agency: ["Dept of Parks"], status: ["Closed - Resolved"]});
  });

  test("applyValueMatches rewrites the rows and counts the rows each spelling changed", () => {
    const rows: RawRow[] = [
      {id: "1", created: "", closed: "", agency: "DPR", problem: "", borough: "BKLYN", status: "Closed - Resolved"},
      {id: "2", created: "", closed: "", agency: "DPR", problem: "", borough: "BKLYN", status: "Closed"},
      {id: "3", created: "", closed: "", agency: "Parks", problem: "", borough: "Bx", status: "In Progress"},
    ];
    const verified = verifyValueReply(
      {borough: ["BKLYN", "Bx"], agency: ["Parks"], status: ["Closed - Resolved", "In Progress"]},
      {
        borough: [{from: "BKLYN", to: "BROOKLYN"}, {from: "Bx", to: "BRONX"}, {from: "Queens", to: "QUEENS"}],
        agency: [{from: "Parks", to: "DPR"}],
        status: [{from: "Closed - Resolved", to: "Closed"}, {from: "In Progress", to: "Maybe"}],
      },
    );
    const matches = applyValueMatches(rows, verified);
    expect(matches).toHaveLength(4);
    expect(matches).toEqual(expect.arrayContaining([
      {field: "borough", from: "BKLYN", to: "BROOKLYN", rows: 2},
      {field: "borough", from: "Bx", to: "BRONX", rows: 1},
      {field: "agency", from: "Parks", to: "DPR", rows: 1},
      {field: "status", from: "Closed - Resolved", to: "Closed", rows: 1},
    ]));
    expect(rows.map(row => row.borough)).toEqual(["BROOKLYN", "BROOKLYN", "BRONX"]);
    expect(aiSummaryLine({columns: [], values: matches, note: null})).toBe("AI matched 4 spellings");
  });

  test("a value answer may not map a spelling that was never asked, or to an unknown target", () => {
    const verified = verifyValueReply({borough: ["BKLYN"], agency: [], status: []}, {
      borough: [{from: "QUEENS", to: "QUEENS"}, {from: "BKLYN", to: "NEW JERSEY"}],
      agency: [],
      status: [],
    });
    expect(verified.borough.size).toBe(0);
  });
});

describe("load flow with AI", () => {
  test("the renamed fixture loads with AI and gives the same department totals as the rows it came from", async () => {
    const events = await run(fixtureText(), goodAnswers());
    const last = events.at(-1);
    if (last?.type !== "done") throw new Error(`expected done, got ${JSON.stringify(last)}`);

    const original = readRequestsWithSkipped(readFileSync("data/requests.csv", "utf8")).rows.filter((row, index) =>
      index % 16 === 0 && Object.hasOwn(AGENCY_NAMES, row.agency) && ["BRONX", "BROOKLYN", "MANHATTAN", "QUEENS", "STATEN ISLAND"].includes(row.borough.toUpperCase()));
    expect(last.loaded.requests.length).toBe(original.length);
    expect(totals(last.loaded.requests)).toEqual(totals(original));
    for (const row of last.loaded.requests) expect(row.createdStamp === null || Number.isFinite(row.createdStamp)).toBe(true);

    expect(last.loaded.ai?.columns).toHaveLength(7);
    const values = last.loaded.ai?.values ?? [];
    expect(values.find(v => v.from === "BKLYN")).toMatchObject({to: "BROOKLYN", rows: 62});
    expect(values.find(v => v.from === "Closed - Resolved")?.to).toBe("Closed");
    expect(last.loaded.summary.source.rowsRead).toBe(original.length);
    expect(events.filter(e => e.type === "ai").map(e => (e as {state: string}).state)).toEqual(["working", "matched", "working", "matched"]);
  });

  test("the AI column step reports real detail naming each matched column", async () => {
    const events = await run(fixtureText(), goodAnswers());
    const matched = events.find(e => e.type === "ai" && e.phase === "columns" && e.state === "matched");
    expect(matched).toMatchObject({detail: expect.stringContaining("Opened On → created date")});
  });

  test("when AI is busy for columns, the load fails with today's error plus the busy note", async () => {
    const events = await run(fixtureText(), busy);
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "missing-column", column: "unique key", aiNote: "busy"}});
    expect(describeProblem({code: "missing-column", column: "unique key", aiNote: "busy"}).note).toBe("AI is busy, so only the usual column names work.");
  });

  test("when AI's column answer fails the checks, the load says AI couldn't match the columns", async () => {
    const wrong: AskFn = async () => ({ok: true, model: "stub", result: {mapping: [{field: "created", column: "Issue"}]}});
    const events = await run(fixtureText(), wrong);
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "missing-column", column: "unique key", aiNote: "no-match"}});
  });

  test("rules only (Undo) reads the same file without any AI call, and gives the usual missing-column error", async () => {
    let asked = 0;
    const counting: AskFn = async () => ((asked += 1), {ok: false, message: "no"});
    const events = await run(fixtureText(), counting, {rulesOnly: true});
    expect(asked).toBe(0);
    expect(events.at(-1)).toEqual({type: "error", problem: {code: "missing-column", column: "unique key"}});
  });

  test("with AI busy on spellings only, the load still succeeds with rules, and says so", async () => {
    const plain = [HEADER, "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BKLYN,Open", "2,08/04/2026 12:05:00 AM,,DPR,Tree,QUEENS,Closed"].join("\n");
    const events = await run(plain, busy);
    const last = events.at(-1);
    if (last?.type !== "done") throw new Error("expected done");
    const rulesOnly = await run(plain, busy, {rulesOnly: true});
    const rules = rulesOnly.at(-1);
    if (rules?.type !== "done") throw new Error("expected done");
    expect(last.loaded.requests.map(row => row.borough)).toEqual(rules.loaded.requests.map(row => row.borough));
    expect(last.loaded.ai).toEqual({columns: [], values: [], note: "AI is busy, so the spellings were not matched."});
    expect(undoChoice(last.loaded.ai)).toBeNull();
    expect(rules.loaded.ai).toBeUndefined();
  });

  test("undo of a spellings-only AI load is the same file with rules only", async () => {
    const plain = [HEADER, "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BKLYN,Open", "2,08/04/2026 12:05:00 AM,,DPR,Tree,BROOKLYN,Open"].join("\n");
    const withAi = await run(plain, goodAnswers());
    const withAiDone = withAi.at(-1);
    if (withAiDone?.type !== "done") throw new Error("expected done");
    expect(undoChoice(withAiDone.loaded.ai)).toBe("undo");
    const undone = await run(plain, goodAnswers(), {rulesOnly: true});
    const undoneDone = undone.at(-1);
    if (undoneDone?.type !== "done") throw new Error("expected done");
    expect(undoneDone.loaded.requests.map(row => row.borough)).toEqual(["BKLYN", "BROOKLYN"]);
    expect(undoneDone.loaded.ai).toBeUndefined();
  });

  test("a file with the usual names and only known spellings never calls AI", async () => {
    let asked = 0;
    const counting: AskFn = async () => ((asked += 1), {ok: false, message: "no"});
    const text = [HEADER, "1,08/04/2026 12:00:00 AM,,NYPD,Noise,BRONX,Open"].join("\n");
    const events = await run(text, counting);
    expect(asked).toBe(0);
    expect(events.map(e => e.type)).toEqual(["reading", "checking", "parsed", "counting", "done"]);
  });

  test("parseTimestamp is the date check used for the created column", () => {
    expect(parseTimestamp("08/04/2026 12:00:14 AM")).not.toBeNull();
    expect(parseTimestamp("Issue")).toBeNull();
  });
});
