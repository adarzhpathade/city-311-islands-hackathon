import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe, expect, test} from "vitest";
import mock from "../fixtures/summary.sample.json";
import {AGENCY_NAMES, type Summary} from "../src/contract";
import {healthTier} from "../src/design/palette";
import {buildFallbackBoroughs, IslandFallback} from "../src/app/IslandFallback";

const summary = mock as unknown as Summary;

describe("IslandFallback", () => {
  test("renders the quiet note and all five borough cards when borough is null", () => {
    const html = renderToStaticMarkup(
      createElement(IslandFallback, {summary, borough: null, onSelectLot: () => {}}),
    );
    expect(html).toContain("3D view isn&#x27;t available in this browser; showing the same numbers as a list.");
    for (const name of ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"]) {
      expect(html).toContain(name);
    }
    expect(html).toContain("98 open · 2,129 total");
    expect(html).toContain("Look first");
  });

  test("renders only the chosen borough when filtered", () => {
    const html = renderToStaticMarkup(
      createElement(IslandFallback, {summary, borough: "QUEENS", onSelectLot: () => {}}),
    );
    expect(html).toContain("Queens");
    expect(html).not.toContain("Brooklyn");
    expect(html).not.toContain("Staten Island");
    expect(html).toContain(AGENCY_NAMES.DPR);
    expect(html).toContain("48 open");
    expect(html).toContain("95 total");
  });

  test("uses healthTier swatches, AGENCY_NAMES, and marks lookFirst only when open > 0", () => {
    const groups = buildFallbackBoroughs(summary, "QUEENS");
    expect(groups).toHaveLength(1);
    const queens = groups[0];
    expect(queens.lots[0].cell.agency).toBe("DPR");
    expect(queens.lots[0].isLookFirst).toBe(true);
    expect(queens.lots[0].tier).toEqual(healthTier(queens.lots[0].cell.health));
    expect(queens.lots.every(lot => lot.agencyName === (AGENCY_NAMES[lot.cell.agency] ?? lot.cell.agency))).toBe(true);

    const zeroOpenLookFirst: Summary = {
      ...summary,
      cells: summary.cells.map(c =>
        c.borough === "BRONX" && c.agency === "DPR" ? {...c, open: 0, health: 1} : c,
      ),
    };
    const bronx = buildFallbackBoroughs(zeroOpenLookFirst, "BRONX")[0];
    const dpr = bronx.lots.find(l => l.cell.agency === "DPR");
    expect(dpr?.isLookFirst).toBe(false);
  });

  test("renders an empty state cleanly when no boroughs match", () => {
    const html = renderToStaticMarkup(
      createElement(IslandFallback, {summary, borough: "UNKNOWN", onSelectLot: () => {}}),
    );
    expect(html).toContain("No borough data is available in this file.");
  });
});
