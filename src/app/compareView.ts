// Pure helpers for the Compare page cards (A-5.6c). Everything is derived from the Summary, so the Data Check
// toggles (which recompute the Summary) keep every card in step. No raw request rows are read here.
import {MIN_TOTAL_FOR_SHARE, type Agency, type Summary} from "../contract";
import {compareBoroughViews} from "../data/compareCharts";
import {buildSlope} from "./compareSlope";
import {fmt, titleCase} from "./morning";

/* ── Header: the count leader and the share leader ─────────────────────────────────────────── */

export interface LeaderBar {
  code: string;
  name: string;
  open: number;
  total: number;
  /** open / total, 0..1: the width of the hatched bar. */
  share: number;
  role: "count" | "share";
}

export interface CompareHeader {
  /** One or two bars: the department with the most waiting, then (if different) the worst share. */
  bars: LeaderBar[];
  sentence: string;
}

function leaderBar(agency: Agency, role: LeaderBar["role"]): LeaderBar {
  return {code: agency.code, name: agency.name, open: agency.open, total: agency.total, share: agency.openShare, role};
}

/** Count leader = summary order (open desc, D-20). Share leader = highest open share among total >= minTotal. */
export function buildCompareHeader(agencies: Agency[], minTotal = MIN_TOTAL_FOR_SHARE): CompareHeader {
  const waiting = agencies.filter(a => a.open > 0);
  const byCount = [...waiting].sort((a, b) => b.open - a.open || b.openShare - a.openShare || a.code.localeCompare(b.code))[0];
  if (!byCount) return {bars: [], sentence: "No department has requests with no closed date in this file."};
  const byShare = waiting
    .filter(a => a.total >= minTotal)
    .sort((a, b) => b.openShare - a.openShare || b.open - a.open || a.code.localeCompare(b.code))[0];
  if (!byShare || byShare.code === byCount.code) {
    return {
      bars: [leaderBar(byCount, "count")],
      sentence: `${byCount.name} has the most waiting${byShare ? " and the biggest share still open" : ""}.`,
    };
  }
  return {
    bars: [leaderBar(byCount, "count"), leaderBar(byShare, "share")],
    sentence: `${byCount.name} has the most waiting. ${byShare.name} leaves the biggest share open.`,
  };
}

/* ── Heatmap: borough × department, requests with no closed date ──────────────────────────── */

export interface HeatCell {
  borough: string;
  /** null = this department has no requests at all in this borough. */
  open: number | null;
  total: number;
  /** open / max open of any cell, 0..1 (0 when open is 0 or null). */
  ratio: number;
}

export interface HeatRow {
  code: string;
  name: string;
  cells: HeatCell[];
  /** Sum of the borough cells (requests with no borough are not in the grid). */
  open: number;
}

export interface Heatmap {
  boroughs: Array<{name: string; open: number}>;
  rows: HeatRow[];
  /** Departments with something waiting that did not fit under `limit`. */
  hiddenRows: number;
  max: number;
  /** Requests with no closed date and no borough: counted in department totals, absent from the grid. */
  noBoroughOpen: number;
  /** The hottest cell, for the card's one-line reading. */
  top: {code: string; name: string; borough: string; open: number} | null;
}

export function buildHeatmap(summary: Summary, limit = 12): Heatmap {
  const boroughNames = summary.boroughs.map(b => b.name);
  const byPair = new Map(summary.cells.map(c => [`${c.agency}\u0000${c.borough}`, c]));
  const all: HeatRow[] = summary.agencies
    .filter(a => a.open > 0)
    .map(a => {
      const cells = boroughNames.map(borough => {
        const cell = byPair.get(`${a.code}\u0000${borough}`);
        return {borough, open: cell ? cell.open : null, total: cell ? cell.total : 0, ratio: 0};
      });
      return {code: a.code, name: a.name, cells, open: cells.reduce((sum, c) => sum + (c.open ?? 0), 0)};
    });
  const rows = all.slice(0, limit);
  let max = 0;
  let top: Heatmap["top"] = null;
  for (const row of rows) {
    for (const cell of row.cells) {
      if ((cell.open ?? 0) > max) {
        max = cell.open ?? 0;
        top = {code: row.code, name: row.name, borough: cell.borough, open: max};
      }
    }
  }
  for (const row of rows) for (const cell of row.cells) cell.ratio = max > 0 && cell.open ? cell.open / max : 0;

  const gridOpen = all.reduce((sum, row) => sum + row.open, 0);
  const agencyOpen = summary.agencies.reduce((sum, a) => sum + a.open, 0);
  return {
    boroughs: summary.boroughs.map(b => ({name: b.name, open: b.open})),
    rows,
    hiddenRows: all.length - rows.length,
    max,
    noBoroughOpen: Math.max(0, agencyOpen - gridOpen),
    top,
  };
}

/* ── Close speed: median hours from created to closed, per department ─────────────────────── */

/** Reference marks on the log axis. Hours. */
export const SPEED_TICKS: ReadonlyArray<{hours: number; label: string}> = [
  {hours: 1, label: "1 hour"},
  {hours: 24, label: "1 day"},
  {hours: 168, label: "1 week"},
  {hours: 720, label: "30 days"},
];

export interface SpeedRow {
  code: string;
  name: string;
  hours: number;
  /** Position on the log axis, 0..1. */
  pos: number;
  label: string;
  total: number;
  /** Fewer than minTotal requests: shown, but muted. */
  small: boolean;
}

export interface CloseSpeed {
  rows: SpeedRow[];
  /** Departments with no usable close time (nothing closed after it was created). */
  missing: number;
  /** Axis range in hours (log scale). */
  min: number;
  max: number;
  ticks: Array<{hours: number; label: string; pos: number}>;
  fastest: SpeedRow | null;
  slowest: SpeedRow | null;
}

export function formatHours(hours: number): string {
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`;
  const days = hours / 24;
  return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
}

/** Log scale, because medians span minutes to weeks (1.3 h to 742 h in the sample): a linear axis would
 *  squash most departments against zero. The axis is labelled with plain time marks. */
export function buildCloseSpeed(agencies: Agency[], minTotal = MIN_TOTAL_FOR_SHARE): CloseSpeed {
  const usable = agencies.filter(a => a.medianCloseHours !== null && Number.isFinite(a.medianCloseHours));
  const values = usable.map(a => Math.max(a.medianCloseHours as number, 0.1));
  const min = Math.min(0.5, ...values);
  const max = Math.max(720, ...values) * 1.15;
  const lmin = Math.log10(min);
  const span = Math.log10(max) - lmin || 1;
  const pos = (h: number) => Math.min(1, Math.max(0, (Math.log10(Math.max(h, min)) - lmin) / span));
  const rows: SpeedRow[] = usable
    .map(a => {
      const hours = a.medianCloseHours as number;
      return {code: a.code, name: a.name, hours, pos: pos(hours), label: formatHours(hours), total: a.total, small: a.total < minTotal};
    })
    .sort((a, b) => Number(a.small) - Number(b.small) || b.hours - a.hours || a.code.localeCompare(b.code));
  const ranked = rows.filter(r => !r.small);
  return {
    rows,
    missing: agencies.length - usable.length,
    min,
    max,
    ticks: SPEED_TICKS.filter(t => t.hours >= min && t.hours <= max).map(t => ({...t, pos: pos(t.hours)})),
    slowest: ranked[0] ?? null,
    fastest: ranked[ranked.length - 1] ?? null,
  };
}

/* ── View switch: the four Compare views, each with its headline finding ──────────────────── */

export type ViewId = "heat" | "boroughs" | "speed" | "slope";
export type BoroughMode = "raw" | "per100k" | "per100kExcludingNypd";

export const BOROUGH_MODES: ReadonlyArray<{
  mode: BoroughMode;
  label: string;
  unit: string;
  question: string;
  /** Under the three leaders line: "Who leads <lead>". */
  lead: string;
  /** In the tab headline: "<Borough> leads <short>". */
  short: string;
}> = [
  {mode: "raw", label: "Raw count", unit: "requests", question: "Who sends the most?", lead: "by raw count", short: "by count"},
  {
    mode: "per100k",
    label: "Per 100k",
    unit: "per 100k",
    question: "Who sends the most per resident?",
    lead: "per 100k residents",
    short: "per 100k",
  },
  {
    mode: "per100kExcludingNypd",
    label: "No police",
    unit: "per 100k, no NYPD",
    question: "And with police complaints set aside?",
    lead: "without police",
    short: "without police",
  },
];

export interface ViewTab {
  id: ViewId;
  name: string;
  /** The finding for this view, computed from the Summary. Never typed in. */
  headline: string;
}

/** The four tabs of the Compare page. Each headline reads the same builders the view itself draws from. */
export function buildViewTabs(summary: Summary, boroughMode: BoroughMode): ViewTab[] {
  const heat = buildHeatmap(summary);
  const leader = compareBoroughViews(summary.boroughs)[boroughMode].leader;
  const short = BOROUGH_MODES.find(m => m.mode === boroughMode)?.short ?? "";
  const speed = buildCloseSpeed(summary.agencies);
  const slope = buildSlope(summary.agencies);
  const countTop = slope.left[0];
  const shareTop = slope.right[0];

  let slopeHeadline = "Nothing waiting with no closed date";
  if (countTop && shareTop) {
    slopeHeadline =
      countTop.code === shareTop.code ? `${countTop.name} tops both` : `${countTop.name} by count, ${shareTop.name} by share`;
  } else if (countTop) {
    slopeHeadline = `${countTop.name} by count`;
  }

  return [
    {
      id: "heat",
      name: "Where it waits",
      headline: heat.top
        ? `${heat.top.name} in ${titleCase(heat.top.borough)} · ${fmt.format(heat.top.open)}`
        : "Nothing waiting with no closed date",
    },
    {
      id: "boroughs",
      name: "Boroughs, fairly",
      headline: leader ? `${leader.label} leads ${short}` : "No borough data",
    },
    {
      id: "speed",
      name: "Close speed",
      headline: speed.slowest ? `${speed.slowest.name} slowest · ${speed.slowest.label}` : "Not enough closed requests",
    },
    {id: "slope", name: "Backlog vs share", headline: slopeHeadline},
  ];
}
