import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {verifySecondOpinion, type ReviewReply} from "../src/ai/review";
import {buildFacts} from "../src/ai/facts";
import {answerView, starterQuestions} from "../src/ai/ask";
import {checkText, textIsSafe} from "../src/ai/verify";
import {loadText} from "../src/data/load";

const {summary} = loadText(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"), "sample");
const facts = buildFacts(summary);
const rulePick = summary.lookFirst!.agency;
const other = summary.agencies.find(a => a.code !== rulePick)!.code;

function reply(over: Partial<ReviewReply["secondOpinion"]>): ReviewReply {
  return {secondOpinion: {agrees: true, pick: rulePick, reasons: [], ...over}, checks: []};
}

describe("second opinion verification", () => {
  it("shows agreement with the rule's pick", () => {
    const view = verifySecondOpinion(reply({reasons: ["Parks has 94 requests with no closed date."]}), summary, facts);
    expect(view?.agrees).toBe(true);
    expect(view?.reasons).toHaveLength(1);
  });

  it("shows a different pick only when a reason survives", () => {
    const view = verifySecondOpinion(
      reply({agrees: false, pick: other, reasons: ["Shows 935 requests in total, not the largest backlog."]}),
      summary,
      facts,
    );
    expect(view?.agrees).toBe(false);
    expect(view?.pickCode).toBe(other);
    expect(view?.pickName.length).toBeGreaterThan(0);
  });

  it("drops a reason with a banned word or an unknown number", () => {
    const view = verifySecondOpinion(
      reply({agrees: false, pick: other, reasons: ["This is unresolved.", "There are 123456789 of them.", "Parks has 94 requests with no closed date."]}),
      summary,
      facts,
    );
    expect(view?.reasons).toEqual(["Parks has 94 requests with no closed date."]);
  });

  it("shows nothing when the pick differs and no reason survives", () => {
    expect(verifySecondOpinion(reply({agrees: false, pick: other, reasons: ["This is ignored."]}), summary, facts)).toBeNull();
  });

  it("shows nothing when the pick is not a department in this file", () => {
    expect(verifySecondOpinion(reply({pick: "NOPE", reasons: ["Parks has 94 requests."]}), summary, facts)).toBeNull();
  });

  it("shows nothing when agrees contradicts the pick", () => {
    expect(verifySecondOpinion(reply({agrees: false, pick: rulePick, reasons: ["Parks has 94 requests."]}), summary, facts)).toBeNull();
  });
});

describe("wording and number check", () => {
  it("flags banned words and numbers that are not in the facts", () => {
    expect(checkText("Parks is neglected.", facts).bannedWord).toBe("neglected");
    expect(checkText("Parks has 94 open.", facts).unknownNumbers).toEqual([]);
    expect(checkText("Parks has 4242424 open.", facts).unknownNumbers).toEqual(["4242424"]);
    expect(textIsSafe("Parks has 94 requests with no closed date.", facts)).toBe(true);
  });
});

describe("ask answers", () => {
  it("hides an answer with banned wording", () => {
    expect(answerView("These requests are ignored.", false, facts)).toEqual({state: "hidden"});
  });

  it("shows an answer with a number that is not in the facts, with a warning", () => {
    const view = answerView("Parks has 4242424 requests.", false, facts);
    expect(view).toMatchObject({state: "shown", numbersWarning: true});
  });

  it("shows a not-in-file answer plainly", () => {
    const view = answerView("The file has no addresses.", true, facts);
    expect(view).toMatchObject({state: "shown", notInFile: true, numbersWarning: false});
  });

  it("offers starter questions with the rule's pick", () => {
    expect(starterQuestions("Parks")).toEqual([
      "Why is Parks first?",
      "Compare the boroughs fairly",
      "What should I check before escalating?",
    ]);
    expect(starterQuestions(null)[0]).toBe("Why is this department first?");
  });
});

describe("second opinion reason cap", () => {
  it("shows at most two reasons even when the reply has three", () => {
    const view = verifySecondOpinion(
      reply({reasons: ["Parks has 94 requests with no closed date.", "34% of its requests are still open.", "Parks has 278 requests in total."]}),
      summary,
      facts,
    );
    expect(view?.reasons).toHaveLength(2);
  });
});

describe("Ask answers with a numbered list", () => {
  it("splits an inline list into lead + items", async () => {
    const {splitAnswer} = await import("../src/app/AskPanel");
    expect(splitAnswer("Next after Parks: 1. Taxi & Limousine: 50 2. Housing: 31 3. Transportation: 23")).toEqual({
      lead: "Next after Parks:",
      items: ["Taxi & Limousine: 50", "Housing: 31", "Transportation: 23"],
    });
    expect(splitAnswer("1. Taxi: 50\n2. Housing: 31").items).toEqual(["Taxi: 50", "Housing: 31"]);
    expect(splitAnswer("Parks has 94 requests with no closed date.")).toEqual({lead: "Parks has 94 requests with no closed date.", items: []});
  });
});
