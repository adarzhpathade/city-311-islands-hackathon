// Pure data & placement helpers for the lot hover card (A-6.6).
// Kept DOM-free so tests can verify numbers, wording, edge flipping, and rail/dock avoidance.
import {AGENCY_NAMES, type Cell, type Request, type Summary} from "../contract";
import {fmt, titleCase} from "./morning";

export const CARD_WIDTH = 270;
export const CARD_EDGE_GAP = 12;
export const CARD_POINTER_GAP = 16;
export const RAIL_RESERVED_WIDTH = 412; // 400px story rail + 12px right inset
export const DOCK_RESERVED_HEIGHT = 96;

export interface LotCardView {
  agencyCode: string;
  agencyName: string;
  borough: string;
  title: string;
  open: number;
  total: number;
  openShare: number;
  typicalWaitDays: number | null;
  topProblem: string | null;
  topProblemCount: number;
  isClosedAll: boolean;
  summaryLine: string;
  waitLine: string | null;
  mostlyLine: string | null;
  clickHint: string | null;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export type CardSide = "left" | "right";

export interface CardPlacement {
  left: number;
  top: number;
  side: CardSide;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function findTopProblem(openIds: string[], requests: Request[]): {label: string; count: number} | null {
  if (openIds.length === 0) return null;
  const ids = new Set(openIds);
  const counts = new Map<string, number>();

  for (const row of requests) {
    if (!ids.has(row.id) || !row.problem) continue;
    counts.set(row.problem, (counts.get(row.problem) ?? 0) + 1);
  }

  let bestLabel: string | null = null;
  let bestCount = 0;
  for (const [label, count] of counts) {
    if (count > bestCount || (count === bestCount && bestLabel !== null && label.localeCompare(bestLabel) < 0)) {
      bestLabel = label;
      bestCount = count;
    }
  }
  return bestLabel ? {label: bestLabel, count: bestCount} : null;
}

/** Builds the view model for a hovered agency × borough cell from Summary + Request rows. */
export function buildLotCard(cell: Cell, summary: Summary, requests: Request[]): LotCardView {
  const agencyName =
    AGENCY_NAMES[cell.agency] ??
    summary.agencies.find(a => a.code === cell.agency)?.name ??
    cell.agency;
  const borough = titleCase(cell.borough);
  const title = `${agencyName} · ${borough}`;
  const openShare = cell.total > 0 ? clamp(cell.open / cell.total, 0, 1) : 0;

  if (cell.open === 0) {
    const noun = cell.total === 1 ? "request" : "requests";
    return {
      agencyCode: cell.agency,
      agencyName,
      borough,
      title,
      open: 0,
      total: cell.total,
      openShare: 0,
      typicalWaitDays: null,
      topProblem: null,
      topProblemCount: 0,
      isClosedAll: true,
      summaryLine: `Nothing waiting · ${fmt.format(cell.total)} ${noun}, all closed`,
      waitLine: null,
      mostlyLine: null,
      clickHint: null,
    };
  }

  const typicalWaitDays = cell.medianOpenAgeDays !== null ? Math.round(cell.medianOpenAgeDays) : null;
  const top = findTopProblem(cell.openIds, requests);
  const rowNoun = cell.open === 1 ? "row" : "rows";
  const dayNoun = typicalWaitDays === 1 ? "day" : "days";

  return {
    agencyCode: cell.agency,
    agencyName,
    borough,
    title,
    open: cell.open,
    total: cell.total,
    openShare,
    typicalWaitDays,
    topProblem: top?.label ?? null,
    topProblemCount: top?.count ?? 0,
    isClosedAll: false,
    summaryLine: `${fmt.format(cell.open)} of ${fmt.format(cell.total)} with no closed date`,
    waitLine: typicalWaitDays !== null ? `Typical wait ${fmt.format(typicalWaitDays)} ${dayNoun}` : null,
    mostlyLine: top ? `Mostly ${top.label}` : null,
    clickHint: `Click to see the ${fmt.format(cell.open)} ${rowNoun} →`,
  };
}

/**
 * Places the hover card next to (x, y), flipping left/right at edges and keeping clear of
 * the right-hand story rail (when open) and bottom dock.
 */
export function placeLotCard(
  x: number,
  y: number,
  w: number,
  h: number,
  viewport: ViewportSize,
  rail: boolean | number = false,
): CardPlacement {
  const railReserved = typeof rail === "number" ? Math.max(0, rail) : rail ? RAIL_RESERVED_WIDTH : 0;

  const viewportMaxLeft = Math.max(0, viewport.width - w);
  const safeMinLeft = Math.min(CARD_EDGE_GAP, viewportMaxLeft);
  const rightBoundary =
    railReserved > 0
      ? viewport.width - railReserved - CARD_EDGE_GAP
      : viewport.width - CARD_EDGE_GAP;
  const safeMaxLeft = Math.max(safeMinLeft, Math.min(rightBoundary - w, viewportMaxLeft));

  const rightX = x + CARD_POINTER_GAP;
  const leftX = x - CARD_POINTER_GAP - w;
  const rightFits = rightX >= safeMinLeft && rightX <= safeMaxLeft;
  const leftFits = leftX >= safeMinLeft && leftX <= safeMaxLeft;

  let side: CardSide;
  let left: number;
  if (rightFits) {
    side = "right";
    left = rightX;
  } else if (leftFits) {
    side = "left";
    left = leftX;
  } else {
    const rightOverflow = Math.max(0, rightX - safeMaxLeft) + Math.max(0, safeMinLeft - rightX);
    const leftOverflow = Math.max(0, leftX - safeMaxLeft) + Math.max(0, safeMinLeft - leftX);
    if (leftOverflow < rightOverflow) {
      side = "left";
      left = clamp(leftX, safeMinLeft, safeMaxLeft);
    } else {
      side = "right";
      left = clamp(rightX, safeMinLeft, safeMaxLeft);
    }
  }

  const viewportMaxTop = Math.max(0, viewport.height - h);
  const safeMinTop = Math.min(CARD_EDGE_GAP, viewportMaxTop);
  const dockBoundary = viewport.height - DOCK_RESERVED_HEIGHT;
  const safeMaxTop = Math.max(safeMinTop, Math.min(dockBoundary - h, viewportMaxTop));
  const top = clamp(Math.round(y - h / 2), safeMinTop, safeMaxTop);

  return {
    left: Math.round(left),
    top: Math.round(top),
    side,
  };
}
