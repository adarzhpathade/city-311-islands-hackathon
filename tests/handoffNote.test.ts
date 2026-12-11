import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {aiDraftToText, buildHandoffNote, noteToText, verifyAiHandoff} from "../src/app/handoffNote";
import {buildFacts} from "../src/ai/facts";
import {loadText} from "../src/data/load";

const {summary, requests} = loadText(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"), "sample");

describe("rule handoff note", () => {
  const note = buildHandoffNote(summary, requests);
  const text = noteToText(note);

  it("has the sections an analyst needs, in order", () => {
    expect(note.sections.map(s => s.heading)).toEqual([
      "File",
      "Look here first",
      "Top 3 by requests with no closed date",
      "Per 100k people",
      "Data Check left out",
      "Limits",
      "What we'd do next",
    ]);
  });

  it("states the pick with its real counts", () => {
    expect(text).toContain("Parks (DPR): 94 requests with no closed date, 34% of 278 requests.");
  });

  it("lists the top three departments by no closed date", () => {
    const top = note.sections.find(s => s.heading.startsWith("Top 3"))!;
    expect(top.lines).toHaveLength(3);
    expect(top.lines[0]).toBe("1. Parks: 94 with no closed date, of 278.");
  });

  it("names the borough per 100k leader from the summary", () => {
    const leader = summary.boroughs.reduce((a, b) => ((b.per100k ?? 0) > (a.per100k ?? 0) ? b : a));
    expect(text).toContain(`Highest per 100k people: Bronx, ${leader.per100k!.toFixed(1)} requests per 100k people`);
  });

  it("gives the next steps with the oldest request IDs of the pick", () => {
    const next = note.sections.find(s => s.heading === "What we'd do next")!;
    expect(next.lines[0]).toMatch(/^Read the oldest 10 requests with no closed date for Parks\. Oldest IDs: \d+/);
    expect(next.lines.length).toBeGreaterThanOrEqual(3);
  });

  it("works when no department stands out", () => {
    const quiet = buildHandoffNote({...summary, lookFirst: null}, requests);
    expect(noteToText(quiet)).toContain("No department stands out");
  });

  it("ends with a newline and the title first", () => {
    expect(text.startsWith(note.title)).toBe(true);
    expect(text.endsWith("\n")).toBe(true);
  });
});

describe("AI handoff draft", () => {
  const facts = buildFacts(summary);

  it("keeps safe lines and drops any line with a banned word or an unknown number", () => {
    const draft = verifyAiHandoff(
      {
        summary: "Parks has 94 requests with no closed date.",
        points: ["Parks has 94 requests with no closed date.", "These are ignored.", "Housing has 31 of 935 open.", "Taxi has 7777 open."],
        next: ["Read the oldest rows for Parks."],
      },
      facts,
    );
    expect(draft.summary).toBe("Parks has 94 requests with no closed date.");
    expect(draft.points).toEqual(["Parks has 94 requests with no closed date.", "Housing has 31 of 935 open."]);
    expect(draft.next).toEqual(["Read the oldest rows for Parks."]);
    expect(aiDraftToText(draft)).toContain("- Housing has 31 of 935 open.");
  });

  it("drops a summary that fails the check", () => {
    const draft = verifyAiHandoff({summary: "This is unresolved.", points: [], next: []}, facts);
    expect(draft.summary).toBeNull();
  });
});
