import {describe, expect, test} from "vitest";
import {readFileSync} from "node:fs";
import {readRequests} from "../csv.js";
import {prepare} from "../counts.js";
import mock from "../fixtures/summary.sample.json";
import type {Cell, Request, Summary} from "../src/contract";
import {buildLotCard, placeLotCard} from "../src/app/lotCard";

const requests = prepare(readRequests(readFileSync(new URL("../data/requests.csv", import.meta.url), "utf8"))) as Request[];
const summary = mock as unknown as Summary;

function findCell(agency: string, borough: string): Cell {
  const cell = summary.cells.find(c => c.agency === agency && c.borough === borough);
  if (!cell) throw new Error(`Missing fixture cell ${agency}/${borough}`);
  return cell;
}

describe("buildLotCard", () => {
  test("computes Parks in QUEENS from real summary + request rows", () => {
    const cell = findCell("DPR", "QUEENS");
    const card = buildLotCard(cell, summary, requests);

    expect(card.agencyName).toBe("Parks");
    expect(card.borough).toBe("Queens");
    expect(card.title).toBe("Parks · Queens");
    expect(card.open).toBe(48);
    expect(card.total).toBe(95);
    expect(card.openShare).toBeCloseTo(48 / 95, 5);
    expect(card.typicalWaitDays).toBe(122);
    expect(card.topProblem).toBe("Overgrown Tree/Branches");
    expect(card.topProblemCount).toBe(22);
    expect(card.isClosedAll).toBe(false);
    expect(card.summaryLine).toBe("48 of 95 with no closed date");
    expect(card.waitLine).toBe("Typical wait 122 days");
    expect(card.mostlyLine).toBe("Mostly Overgrown Tree/Branches");
    expect(card.clickHint).toBe("Click to see the 48 rows →");
  });

  test("handles fully closed cells with plain wording and no bar/click lines", () => {
    const dobQueens = findCell("DOB", "QUEENS");
    const card = buildLotCard(dobQueens, summary, requests);

    expect(card.agencyName).toBe("Buildings");
    expect(card.borough).toBe("Queens");
    expect(card.isClosedAll).toBe(true);
    expect(card.open).toBe(0);
    expect(card.total).toBe(88);
    expect(card.summaryLine).toBe("Nothing waiting · 88 requests, all closed");
    expect(card.waitLine).toBeNull();
    expect(card.mostlyLine).toBeNull();
    expect(card.clickHint).toBeNull();
  });

  test("formats singular nouns and Staten Island title case cleanly", () => {
    const oosQueens = findCell("OOS", "QUEENS");
    const card = buildLotCard(oosQueens, summary, requests);
    expect(card.title).toBe("OOS · Queens");
    expect(card.summaryLine).toBe("Nothing waiting · 1 request, all closed");

    const singleOpen: Cell = {
      borough: "STATEN ISLAND",
      agency: "DCWP",
      total: 10,
      open: 1,
      medianOpenAgeDays: 1.2,
      health: 0.75,
      openIds: [],
    };
    const singleCard = buildLotCard(singleOpen, summary, requests);
    expect(singleCard.title).toBe("Consumer & Worker Protection · Staten Island");
    expect(singleCard.waitLine).toBe("Typical wait 1 day");
    expect(singleCard.clickHint).toBe("Click to see the 1 row →");
  });
});

describe("placeLotCard", () => {
  const viewport = {width: 1440, height: 900};
  const w = 270;
  const h = 230;

  test("places card to the right of pointer when space is open", () => {
    const pos = placeLotCard(400, 420, w, h, viewport, false);
    expect(pos.side).toBe("right");
    expect(pos.left).toBe(416);
    expect(pos.top).toBe(305);
  });

  test("flips to the left near the right edge when rail is closed", () => {
    const pos = placeLotCard(1320, 420, w, h, viewport, false);
    expect(pos.side).toBe("left");
    expect(pos.left).toBe(1320 - 16 - w);
    expect(pos.left + w).toBeLessThanOrEqual(viewport.width - 12);
  });

  test("avoids covering the right rail (400px + 12px) when present", () => {
    const xNearRail = 850;
    const withoutRail = placeLotCard(xNearRail, 420, w, h, viewport, false);
    expect(withoutRail.side).toBe("right");

    const withRail = placeLotCard(xNearRail, 420, w, h, viewport, true);
    expect(withRail.side).toBe("left");
    expect(withRail.left + w).toBeLessThanOrEqual(viewport.width - 412 - 12);

    // Even if pointer is inside the rail zone, card stays clear of the rail
    const insideRail = placeLotCard(1200, 420, w, h, viewport, 412);
    expect(insideRail.side).toBe("left");
    expect(insideRail.left + w).toBeLessThanOrEqual(viewport.width - 412 - 12);
  });

  test("stays clear of the top edge and bottom dock (~96px)", () => {
    const nearTop = placeLotCard(400, 15, w, h, viewport, false);
    expect(nearTop.top).toBeGreaterThanOrEqual(12);

    const nearBottom = placeLotCard(400, 860, w, h, viewport, false);
    expect(nearBottom.top + h).toBeLessThanOrEqual(viewport.height - 96);
  });

  test("stays inside narrow viewports without clipping", () => {
    const narrow = {width: 640, height: 480};
    const pos = placeLotCard(20, 460, w, h, narrow, false);
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + w).toBeLessThanOrEqual(narrow.width - 12);
    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.top + h).toBeLessThanOrEqual(narrow.height - 96);
  });
});
