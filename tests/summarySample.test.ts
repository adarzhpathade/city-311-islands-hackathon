import {describe, expect, test} from "vitest";
import {readFileSync, writeFileSync} from "node:fs";
import {loadText, SAMPLE_NAME} from "../src/data/load";

const sampleCsvPath = new URL("../data/requests.csv", import.meta.url);
const sampleSummaryPath = new URL("../fixtures/summary.sample.json", import.meta.url);

describe("A-4.9: fixtures/summary.sample.json stays in sync with real analyze()", () => {
  test("matches loadText(data/requests.csv, SAMPLE_NAME).summary", () => {
    const csvText = readFileSync(sampleCsvPath, "utf8");
    const {summary} = loadText(csvText, SAMPLE_NAME);
    const serialized = `${JSON.stringify(summary, null, 2)}\n`;

    if (process.env.REGEN_SUMMARY === "1") {
      writeFileSync(sampleSummaryPath, serialized, "utf8");
    }

    const onDisk = readFileSync(sampleSummaryPath, "utf8");
    expect(JSON.parse(onDisk)).toEqual(JSON.parse(serialized));
  });
});
