import {describe, expect, it} from "vitest";
import {
  boroughToSlug,
  buildCitizenHash,
  parseCitizenHash,
  slugToBorough,
} from "../src/citizen/router";

describe("citizen hash router", () => {
  it("parses all 6 citizen routes and query parameters", () => {
    expect(parseCitizenHash("")).toEqual({kind: "home"});
    expect(parseCitizenHash("#/")).toEqual({kind: "home"});
    expect(parseCitizenHash("#/report")).toEqual({kind: "report", prefillBorough: undefined});
    expect(parseCitizenHash("#/report?borough=staten-island")).toEqual({
      kind: "report",
      prefillBorough: "STATEN ISLAND",
    });
    expect(parseCitizenHash("#/done/c-2026-0001")).toEqual({
      kind: "done",
      ref: "C-2026-0001",
    });
    expect(parseCitizenHash("#/track")).toEqual({kind: "track", initialQuery: undefined});
    expect(parseCitizenHash("#/track?q=69945050")).toEqual({
      kind: "track",
      initialQuery: "69945050",
    });
    expect(parseCitizenHash("#/mine")).toEqual({kind: "mine"});
    expect(parseCitizenHash("#/borough/queens")).toEqual({
      kind: "borough",
      borough: "QUEENS",
    });
    expect(parseCitizenHash("#/borough/staten-island")).toEqual({
      kind: "borough",
      borough: "STATEN ISLAND",
    });
  });

  it("round-trips route objects and borough slugs cleanly", () => {
    expect(boroughToSlug("STATEN ISLAND")).toBe("staten-island");
    expect(slugToBorough("staten-island")).toBe("STATEN ISLAND");
    expect(buildCitizenHash({kind: "home"})).toBe("#/");
    expect(buildCitizenHash({kind: "report", prefillBorough: "QUEENS"})).toBe(
      "#/report?borough=queens",
    );
    expect(buildCitizenHash({kind: "done", ref: "C-2026-0007"})).toBe("#/done/C-2026-0007");
    expect(buildCitizenHash({kind: "track", initialQuery: "69945050"})).toBe(
      "#/track?q=69945050",
    );
    expect(buildCitizenHash({kind: "mine"})).toBe("#/mine");
    expect(buildCitizenHash({kind: "borough", borough: "STATEN ISLAND"})).toBe(
      "#/borough/staten-island",
    );
  });
});
