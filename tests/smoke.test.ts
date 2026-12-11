import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {readRequests} from "../csv.js";
import mock from "../fixtures/summary.sample.json";

const sample = readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8");

describe("starting point", () => {
  test("bundled sample loads all 8,000 requests", () => {
    expect(readRequests(sample)).toHaveLength(8000);
  });

  test("mock summary has every field the screens use", () => {
    for (const key of ["source", "boroughs", "agencies", "cells", "lookFirst", "trust", "limits"]) {
      expect(mock).toHaveProperty(key);
    }
  });
});
