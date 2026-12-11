import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {loadText} from "../src/data/load";
import {compareProof, lookFirstProof, lotProof, openRequestIds, buildProof} from "../src/app/proof";

const sampleText = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");
const bigText = readFileSync(new URL("../fixtures/nyc-dec-2026-22k.csv", import.meta.url), "utf8");

describe("proof: the rows behind each number", () => {
  const sample = loadText(sampleText, "sample");

  test("Parks on the sample is 94 requests with no closed date", () => {
    const proof = compareProof(sample.requests, sample.summary, "DPR");
    expect(proof.ids.length).toBe(94);
    expect(proof.title).toBe("Showing 94 requests with no closed date · Parks");
    expect(proof.source).toBe("from Compare");
    const parks = sample.summary.agencies.find(a => a.code === "DPR");
    expect(proof.ids.length).toBe(parks?.open);
  });

  test("Parks in Queens on the sample is 48 requests", () => {
    const proof = compareProof(sample.requests, sample.summary, "DPR", "QUEENS");
    expect(proof.ids.length).toBe(48);
    expect(proof.title).toBe("Showing 48 requests with no closed date · Parks in Queens");
  });

  test("Look here first lists exactly summary.lookFirst.requestIds", () => {
    const proof = lookFirstProof(sample.summary);
    expect(proof).not.toBeNull();
    expect(proof!.ids).toEqual(sample.summary.lookFirst!.requestIds);
    expect(proof!.source).toBe("from Look here first");
    expect(proof!.ids.length).toBe(sample.summary.agencies.find(a => a.code === sample.summary.lookFirst!.agency)?.open);
  });

  test("a lot lists exactly cell.openIds", () => {
    const cell = sample.summary.cells.find(c => c.agency === "DPR" && c.borough === "QUEENS");
    expect(cell).toBeDefined();
    const proof = lotProof(sample.summary, cell!);
    expect(proof.ids).toEqual(cell!.openIds);
    expect(proof.ids.length).toBe(cell!.open);
  });

  test("the 22k fixture: every agency, lot and Look here first count matches its summary", () => {
    const big = loadText(bigText, "dec");
    for (const agency of big.summary.agencies) {
      expect(openRequestIds(big.requests, big.summary, agency.code).length).toBe(agency.open);
    }
    for (const cell of big.summary.cells) {
      expect(lotProof(big.summary, cell).ids.length).toBe(cell.open);
    }
    const look = lookFirstProof(big.summary);
    if (look) {
      expect(look.ids.length).toBe(big.summary.agencies.find(a => a.code === big.summary.lookFirst!.agency)?.open);
    }
  });

  test("keys are unique per opened proof and ids are copied", () => {
    const ids = ["1", "2"];
    const a = buildProof(ids, "X", "s");
    const b = buildProof(ids, "X", "s");
    expect(a.key).not.toBe(b.key);
    ids.push("3");
    expect(a.ids).toEqual(["1", "2"]);
    expect(a.title).toBe("Showing 2 requests with no closed date · X");
    expect(buildProof(["1"], "X", "s").title).toBe("Showing 1 request with no closed date · X");
  });
});
