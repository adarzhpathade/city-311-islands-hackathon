// Pure chart helpers for the Compare screen (owner: Khushi, K-5.7).
// Converts Borough[] and Agency[] into chart-ready bars with a strict zero-based scale.
import {MIN_TOTAL_FOR_SHARE, type Agency, type Borough} from "../contract";

export interface ScaleTick {
  ratio: number;
  value: number;
}

export interface ZeroScale {
  min: 0;
  max: number;
  ticks: ScaleTick[];
}

export type BoroughMetric = "total" | "per100k" | "per100kExcludingNypd";

export interface BoroughCompareBar {
  key: string;
  label: string;
  value: number | null;
  ratio: number;
  formattedValue: string;
  open: number;
  total: number;
}

export interface BoroughCompareChart {
  metric: BoroughMetric;
  min: 0;
  max: number;
  ticks: ScaleTick[];
  bars: BoroughCompareBar[];
  leader: BoroughCompareBar | null;
}

export interface BoroughCompareViews {
  raw: BoroughCompareChart;
  per100k: BoroughCompareChart;
  per100kExcludingNypd: BoroughCompareChart;
  differenceSummary: string;
}

export type AgencyMetric = "open" | "openShare" | "medianCloseHours";

export interface AgencyCompareOptions {
  minTotal?: number;
  limit?: number;
}

export interface AgencyCompareBar {
  key: string;
  code: string;
  label: string;
  value: number;
  ratio: number;
  formattedValue: string;
  total: number;
  open: number;
  openShare: number;
}

export interface AgencyCompareChart {
  metric: AgencyMetric;
  min: 0;
  max: number;
  ticks: ScaleTick[];
  bars: AgencyCompareBar[];
  leader: AgencyCompareBar | null;
  excludedSmallCount: number;
  omittedCodes: string[];
}

export interface AgencyCompareViews {
  byCount: AgencyCompareChart;
  byShare: AgencyCompareChart;
  differenceSummary: string;
}

function formatTitle(name: string): string {
  return name.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
}

/** Build a zero-based axis scale from numeric values. Never crops the minimum above zero. */
export function zeroScale(values: number[], tickCount = 4, floorMax = 0): ZeroScale {
  const positiveMax = values.reduce(
    (best, value) => (Number.isFinite(value) && value > best ? value : best),
    floorMax > 0 ? floorMax : 0,
  );
  const max = positiveMax > 0 ? positiveMax : 1;
  const steps = Math.max(1, tickCount);
  const ticks: ScaleTick[] = [];
  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    ticks.push({ratio, value: max * ratio});
  }
  return {min: 0, max, ticks};
}

function formatBoroughValue(value: number | null, metric: BoroughMetric): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return metric === "total" ? Math.round(value).toLocaleString("en-US") : value.toFixed(1);
}

/** Prepare sorted, zero-scaled chart data for a borough comparison view. */
export function buildBoroughCompareChart(
  boroughs: Borough[],
  metric: BoroughMetric,
): BoroughCompareChart {
  const sorted = [...boroughs].sort((left, right) => {
    const a = left[metric];
    const b = right[metric];
    if (a === null && b === null) return left.name.localeCompare(right.name);
    if (a === null) return 1;
    if (b === null) return -1;
    return b - a || left.name.localeCompare(right.name);
  });

  const numericValues = sorted
    .map(b => b[metric])
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const scale = zeroScale(numericValues);

  const bars: BoroughCompareBar[] = sorted.map(borough => {
    const value = borough[metric];
    const ratio = value !== null && Number.isFinite(value) && value > 0 ? value / scale.max : 0;
    return {
      key: borough.name,
      label: formatTitle(borough.name),
      value,
      ratio,
      formattedValue: formatBoroughValue(value, metric),
      open: borough.open,
      total: borough.total,
    };
  });

  return {
    metric,
    min: scale.min,
    max: scale.max,
    ticks: scale.ticks,
    bars,
    leader: bars[0] ?? null,
  };
}

/** Build all three D-16 borough comparison charts plus a data-driven summary sentence. */
export function compareBoroughViews(boroughs: Borough[]): BoroughCompareViews {
  const raw = buildBoroughCompareChart(boroughs, "total");
  const per100k = buildBoroughCompareChart(boroughs, "per100k");
  const per100kExcludingNypd = buildBoroughCompareChart(boroughs, "per100kExcludingNypd");

  let differenceSummary = "No borough data to compare.";
  if (raw.leader && per100k.leader && per100kExcludingNypd.leader) {
    const a = raw.leader.label;
    const b = per100k.leader.label;
    const c = per100kExcludingNypd.leader.label;
    if (a === b && b === c) {
      differenceSummary = `${a} leads across raw counts, per 100k residents, and per 100k without NYPD.`;
    } else {
      differenceSummary =
        `Raw counts put ${a} first (${raw.leader.formattedValue}), ` +
        `per 100k residents puts ${b} first (${per100k.leader.formattedValue}), ` +
        `and without NYPD ${c} leads (${per100kExcludingNypd.leader.formattedValue} per 100k).`;
    }
  }

  return {raw, per100k, per100kExcludingNypd, differenceSummary};
}

function formatAgencyValue(value: number, metric: AgencyMetric): string {
  if (metric === "open") return Math.round(value).toLocaleString("en-US");
  if (metric === "openShare") return `${Math.round(value * 100)}%`;
  return `${value.toFixed(1)} h`;
}

/** Prepare sorted, zero-scaled chart data for agency comparisons (count, share, or median close time). */
export function buildAgencyCompareChart(
  agencies: Agency[],
  metric: AgencyMetric,
  options: AgencyCompareOptions = {},
): AgencyCompareChart {
  const minTotal = options.minTotal ?? 0;
  const eligible = agencies.filter(agency => agency.total >= minTotal);
  const excludedSmallCount = agencies.length - eligible.length;

  const omittedCodes: string[] = [];
  const valid: Array<{agency: Agency; value: number}> = [];
  for (const agency of eligible) {
    const value = agency[metric];
    if (value === null || !Number.isFinite(value)) {
      omittedCodes.push(agency.code);
    } else {
      valid.push({agency, value});
    }
  }

  valid.sort(
    (left, right) =>
      right.value - left.value ||
      right.agency.open - left.agency.open ||
      left.agency.code.localeCompare(right.agency.code),
  );

  const limited = options.limit !== undefined ? valid.slice(0, options.limit) : valid;
  const scale = zeroScale(limited.map(entry => entry.value));

  const bars: AgencyCompareBar[] = limited.map(({agency, value}) => ({
    key: agency.code,
    code: agency.code,
    label: agency.name,
    value,
    ratio: value > 0 ? value / scale.max : 0,
    formattedValue: formatAgencyValue(value, metric),
    total: agency.total,
    open: agency.open,
    openShare: agency.openShare,
  }));

  return {
    metric,
    min: scale.min,
    max: scale.max,
    ticks: scale.ticks,
    bars,
    leader: bars[0] ?? null,
    excludedSmallCount,
    omittedCodes,
  };
}

/** Build agency count vs. share comparison charts plus a data-driven trade-off sentence. */
export function compareAgencyViews(
  agencies: Agency[],
  minTotalForShare = MIN_TOTAL_FOR_SHARE,
): AgencyCompareViews {
  const byCount = buildAgencyCompareChart(agencies, "open");
  const byShare = buildAgencyCompareChart(agencies, "openShare", {minTotal: minTotalForShare});

  let differenceSummary = "No agency data to compare.";
  if (byCount.leader && byShare.leader) {
    if (byCount.leader.code === byShare.leader.code) {
      differenceSummary =
        `${byCount.leader.label} leads by both open count (${byCount.leader.formattedValue}) ` +
        `and open share (${byShare.leader.formattedValue}).`;
    } else {
      differenceSummary =
        `${byCount.leader.label} has the most requests with no closed date (${byCount.leader.formattedValue}), ` +
        `while ${byShare.leader.label} has the highest share (${byShare.leader.formattedValue} ` +
        `among agencies with at least ${minTotalForShare} requests).`;
    }
  } else if (byCount.leader) {
    differenceSummary = `${byCount.leader.label} leads by open count (${byCount.leader.formattedValue}).`;
  }

  return {byCount, byShare, differenceSummary};
}
