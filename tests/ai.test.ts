import {readFileSync} from "node:fs";
import {afterEach, beforeEach, describe, expect, it} from "vitest";
import aiHandler, {resetAiRateLimitForTests} from "../api/ai";
import {AiRequestSchema, buildPrompt, checkReply} from "../api/_lib/aiTasks";
import {callGemini, modelChain, setFetchForTests} from "../api/_lib/gemini";
import {buildFacts, factsKey} from "../src/ai/facts";
import {checkText, textIsSafe} from "../src/ai/verify";
import {loadText} from "../src/data/load";

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(status === 200 ? {candidates: [{content: {parts: [{text: JSON.stringify(data)}]}}]} : {error: {status: "UNAVAILABLE"}}), {status});

function post(body: unknown): Request {
  return new Request("http://localhost/api/ai", {method: "POST", headers: {"Content-Type": "application/json", "x-forwarded-for": "1.2.3.4"}, body: JSON.stringify(body)});
}

const sample = loadText(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"), "sample").summary;

describe("gemini client", () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.GEMINI_MODEL;
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.GEMINI_MODEL;
  });
  afterEach(() => {
    setFetchForTests(null);
    process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  });

  it("tries the next model when one is busy", async () => {
    const asked: string[] = [];
    setFetchForTests(async url => {
      asked.push(String(url));
      return asked.length === 1 ? reply(null, 503) : reply({ok: 1});
    });
    const result = await callGemini({system: "s", prompt: "p", schema: {}});
    expect(result).toEqual({ok: true, data: {ok: 1}, model: "gemini-flash-lite-latest"});
    expect(asked[0]).toContain("gemini-3.5-flash");
  });

  it("gives up cleanly when every model is busy", async () => {
    setFetchForTests(async () => reply(null, 503));
    const result = await callGemini({system: "s", prompt: "p", schema: {}});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("busy");
  });

  it("says so when there is no key, without calling anything", async () => {
    delete process.env.GEMINI_API_KEY;
    let called = false;
    setFetchForTests(async () => ((called = true), reply({})));
    const result = await callGemini({system: "s", prompt: "p", schema: {}});
    expect(result).toMatchObject({ok: false, reason: "no-key"});
    expect(called).toBe(false);
  });

  it("reads the model list from GEMINI_MODEL", () => {
    expect(modelChain("a, b")).toEqual(["a", "b", "a"]);
    expect(modelChain("")[0]).toBe("gemini-3.5-flash");
  });
});

describe("task replies are checked against the input", () => {
  it("drops column matches that name a header the file doesn't have, or reuse one", () => {
    const request = AiRequestSchema.parse({task: "columns", input: {headers: ["Ticket No", "Opened On", "Area"], samples: [], missing: ["id", "created", "borough"]}});
    const checked = checkReply(request, {mapping: [
      {field: "id", column: "Ticket No"},
      {field: "created", column: "Made Up"},
      {field: "borough", column: "Ticket No"},
      {field: "borough", column: "Area"},
    ]});
    expect(checked).toEqual({ok: true, result: {mapping: [{field: "id", column: "Ticket No"}, {field: "borough", column: "Area"}]}});
  });

  it("keeps only value matches for values we asked about, and drops NONE / KEEP", () => {
    const request = AiRequestSchema.parse({task: "values", input: {borough: ["BKLYN", "Mars"], agency: ["Dept of Parks"], status: []}});
    const checked = checkReply(request, {
      borough: [{from: "BKLYN", to: "BROOKLYN"}, {from: "Mars", to: "NONE"}, {from: "Kings", to: "BROOKLYN"}],
      agency: [{from: "Dept of Parks", to: "DPR"}],
      status: [],
    });
    expect(checked).toEqual({ok: true, result: {borough: [{from: "BKLYN", to: "BROOKLYN"}], agency: [{from: "Dept of Parks", to: "DPR"}], status: []}});
  });

  it("rejects a review reply with a check kind we can't run", () => {
    const request = AiRequestSchema.parse({task: "review", input: {facts: {a: 1}}});
    expect(checkReply(request, {secondOpinion: {agrees: true, pick: "DPR", reasons: []}, checks: [{kind: "delete-rows", why: "x"}]}).ok).toBe(false);
  });

  it("puts the facts into the review and ask prompts", () => {
    const facts = buildFacts(sample);
    const prompt = buildPrompt(AiRequestSchema.parse({task: "review", input: {facts}}));
    expect(prompt.prompt).toContain('"noClosedDate":94');
    expect(prompt.system).toContain("Never say unresolved");
  });
});

describe("POST /api/ai", () => {
  beforeEach(() => {
    resetAiRateLimitForTests();
    process.env.GEMINI_API_KEY = "test-key";
  });
  afterEach(() => setFetchForTests(null));

  it("answers a column task", async () => {
    setFetchForTests(async () => reply({mapping: [{field: "id", column: "Ticket No"}]}));
    const response = await aiHandler(post({task: "columns", input: {headers: ["Ticket No"], samples: [["1"]], missing: ["id"]}}));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({result: {mapping: [{field: "id", column: "Ticket No"}]}});
  });

  it("returns 503 rulesOnly when AI is busy", async () => {
    setFetchForTests(async () => reply(null, 503));
    const response = await aiHandler(post({task: "review", input: {facts: buildFacts(sample)}}));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({rulesOnly: true});
  });

  it("refuses unknown tasks and wrong methods", async () => {
    expect((await aiHandler(post({task: "rank", input: {}}))).status).toBe(400);
    expect((await aiHandler(new Request("http://localhost/api/ai"))).status).toBe(405);
  });

  it("limits calls per minute", async () => {
    setFetchForTests(async () => reply({answer: "ok", notInFile: false}));
    const body = {task: "ask", input: {facts: {a: 1}, question: "hi"}};
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await aiHandler(post(body))).status);
    expect(statuses.slice(0, 20).every(s => s === 200)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});

describe("facts pack", () => {
  it("carries the rule's pick and the computed numbers", () => {
    const facts = buildFacts(sample);
    expect(facts.lookHereFirst?.agency).toBe("DPR");
    expect(facts.departments[0]).toMatchObject({code: "DPR", noClosedDate: 94, total: 278, shareOpenPct: 34});
    expect(factsKey(sample)).toContain("8000");
  });

  it("stays small for the 22k file", () => {
    const big = loadText(readFileSync(new URL("../fixtures/nyc-dec-2026-22k.csv", import.meta.url), "utf8"), "dec").summary;
    const bytes = JSON.stringify({task: "ask", input: {facts: buildFacts(big), question: "x".repeat(500)}}).length;
    expect(bytes).toBeLessThan(24 * 1024);
  }, 30_000);
});

describe("wording check", () => {
  const facts = buildFacts(sample);
  it("passes text that quotes real numbers", () => {
    expect(textIsSafe("Parks has 94 requests with no closed date out of 278.", facts)).toBe(true);
  });
  it("flags banned words and invented numbers", () => {
    expect(checkText("Parks left 94 requests unresolved.", facts).bannedWord).toBe("unresolved");
    expect(checkText("Parks has 9,412 open.", facts).unknownNumbers).toEqual(["9412"]);
  });
});
