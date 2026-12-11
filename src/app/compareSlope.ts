// Rank-swap ("slope") model for the Compare page: departments ranked by open count on the left,
// by open share on the right, so the reader sees who moves when the question changes.
// Sorting comes from Khushi's chart helpers (src/data/compareCharts.ts) so both views agree.
import {MIN_TOTAL_FOR_SHARE, type Agency} from "../contract";
import {buildAgencyCompareChart} from "../data/compareCharts";

export interface SlopeRow {
  code: string;
  name: string;
  open: number;
  total: number;
  openShare: number;
  /** 1-based rank by open count (left column). */
  countRank: number;
  /** 1-based rank by open share, or null when total < minTotal (not ranked by share). */
  shareRank: number | null;
  /** Row index on the right column (ranked rows first, then one gap row, then unranked). */
  rightSlot: number;
}

export interface SlopeModel {
  left: SlopeRow[];
  /** Ranked by share, in order. */
  right: SlopeRow[];
  /** Have requests with no closed date but fewer than minTotal requests, so no share rank. */
  unranked: SlopeRow[];
  /** Number of row slots the taller column needs. */
  slots: number;
  minTotal: number;
}

/** Only departments with at least one request with no closed date take part. */
export function buildSlope(agencies: Agency[], minTotal = MIN_TOTAL_FOR_SHARE): SlopeModel {
  const byCount = buildAgencyCompareChart(agencies, "open").bars.filter(bar => bar.open > 0);
  const byShare = buildAgencyCompareChart(agencies, "openShare", {minTotal}).bars.filter(bar => bar.open > 0);

  const shareRank = new Map(byShare.map((bar, index) => [bar.code, index + 1]));
  const rows = byCount.map((bar, index) => ({
    code: bar.code,
    name: bar.label,
    open: bar.open,
    total: bar.total,
    openShare: bar.openShare,
    countRank: index + 1,
    shareRank: shareRank.get(bar.code) ?? null,
    rightSlot: 0,
  }));

  const right = rows
    .filter(row => row.shareRank !== null)
    .sort((a, b) => (a.shareRank as number) - (b.shareRank as number));
  const unranked = rows.filter(row => row.shareRank === null);
  right.forEach((row, index) => (row.rightSlot = index));
  unranked.forEach((row, index) => (row.rightSlot = right.length + 1 + index));

  const rightSlots = unranked.length > 0 ? right.length + 1 + unranked.length : right.length;
  return {left: rows, right, unranked, slots: Math.max(rows.length, rightSlots), minTotal};
}

/** How a department moves from the count column to the share column (positive = climbs). */
export function rankMove(row: SlopeRow): number | null {
  return row.shareRank === null ? null : row.countRank - row.shareRank;
}
