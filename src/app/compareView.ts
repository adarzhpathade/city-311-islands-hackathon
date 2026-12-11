// Pure view-model builders for the Compare page (A-5.6 / K-5.7).
// All values are derived from Summary so every bar and sentence traces to request rows.
import type {Agency, Borough, Summary} from "../contract";
import {fmt, MIN_TOTAL_FOR_SHARE, titleCase} from "./morning";

export type BoroughCompareMode = "raw" | "per100k" | "noPolice";
export type AgencyCompareMode = "count" | "share";

export interface ScaleTick {
  ratio: number;
  value: number;
}

export interface ScaledValue {
  id: string;
  value: number;
  /** 0..1 proportion on a zero-based scale. */
  ratio: number;
}

export interface ZeroBasedScale {
  min: 0;
  max: number;
  ticks: ScaleTick[];
  bars: ScaledValue[];
}

export interface ScaleOptions {
  /** Optional fixed upper bound (e.g. 1 for 100% shares) when larger than data max. */
  maxDomain?: number;
  /** Number of intervals between 0 and max (defaults to 4 -> 5 ticks). */
  intervals?: number;
}

/**
 * Builds a zero-based proportional scale for bar charts.
 * Every bar starts at 0 and has ratio = value / max (0 when all values are 0).
 */
export function zeroBasedScale(
  entries: ReadonlyArray<{id: string; value: number}>,
  options?: ScaleOptions,
): ZeroBasedScale {
  const intervals = Math.max(1, options?.intervals ?? 4);
  const clamped = entries.map(e => ({
    id: e.id,
    value: Number.isFinite(e.value) ? Math.max(0, e.value) : 0,
  }));
  const dataMax = clamped.reduce((hi, entry) => Math.max(hi, entry.value), 0);
  const domainFloor = options?.maxDomain && options.maxDomain > 0 ? options.maxDomain : 0;
  const max = Math.max(domainFloor, dataMax);
  const safeMax = max > 0 ? max : 1;

  const ticks: ScaleTick[] = Array.from({length: intervals + 1}, (_, i) => {
    const ratio = i / intervals;
    return {
      ratio,
      value: max * ratio,
    };
  });

  const bars: ScaledValue[] = clamped.map(entry => ({
    id: entry.id,
    value: entry.value,
    ratio: max > 0 ? entry.value / safeMax : 0,
  }));

  return {min: 0, max, ticks, bars};
}

export interface BoroughBarRow {
  key: string;
  label: string;
  value: number;
  ratio: number;
  rank: number;
  total: number;
  open: number;
  population: number | null;
  per100k: number | null;
  per100kExcludingNypd: number | null;
  isMissingPopulation: boolean;
}

export interface BoroughComparison {
  mode: BoroughCompareMode;
  rows: BoroughBarRow[];
  scale: ZeroBasedScale;
  /** Number of requests with no borough (excluded in per-100k modes). */
  noBoroughCount: number;
  rawLeader: BoroughBarRow | null;
  per100kLeader: Borough | null;
  noPoliceLeader: Borough | null;
}

function boroughValueForMode(borough: Borough, mode: BoroughCompareMode): number | null {
  if (mode === "raw") return borough.total;
  if (borough.population === null) return null;
  return mode === "per100k" ? borough.per100k : borough.per100kExcludingNypd;
}

function findNoBoroughTrustCount(summary: Summary): number {
  const issue = summary.trust.find(t => t.kind === "no-borough");
  return issue && !issue.excluded ? issue.count : 0;
}

/**
 * Prepares zero-based borough bars for Raw, Per 100k, or Per 100k excluding NYPD.
 * Boroughs with population === null (or "No borough given") appear in raw mode only.
 */
export function buildBoroughComparison(
  summary: Summary,
  mode: BoroughCompareMode,
): BoroughComparison {
  const trustNoBorough = findNoBoroughTrustCount(summary);
  const hasNullPopInBoroughs = summary.boroughs.some(b => b.population === null);

  const combined: Borough[] = [...summary.boroughs];
  if (!hasNullPopInBoroughs && trustNoBorough > 0) {
    const issue = summary.trust.find(t => t.kind === "no-borough");
    combined.push({
      name: issue?.label || "No borough given",
      population: null,
      total: trustNoBorough,
      per100k: null,
      per100kExcludingNypd: null,
      open: 0,
    });
  }

  const noBoroughCount = combined
    .filter(b => b.population === null)
    .reduce((sum, b) => sum + b.total, 0);

  const eligible = combined
    .map(b => ({borough: b, value: boroughValueForMode(b, mode)}))
    .filter((item): item is {borough: Borough; value: number} => item.value !== null)
    .sort((a, b) => b.value - a.value || b.borough.total - a.borough.total || a.borough.name.localeCompare(b.borough.name));

  const scale = zeroBasedScale(
    eligible.map(item => ({id: item.borough.name, value: item.value})),
  );
  const ratioById = new Map(scale.bars.map(b => [b.id, b.ratio]));

  const rows: BoroughBarRow[] = eligible.map(({borough, value}, index) => ({
    key: borough.name,
    label: borough.population === null ? borough.name : titleCase(borough.name),
    value,
    ratio: ratioById.get(borough.name) ?? 0,
    rank: index + 1,
    total: borough.total,
    open: borough.open,
    population: borough.population,
    per100k: borough.per100k,
    per100kExcludingNypd: borough.per100kExcludingNypd,
    isMissingPopulation: borough.population === null,
  }));

  const rawLeader =
    [...rows].sort((a, b) => b.total - a.total)[0] ?? null;

  const knownBoroughs = summary.boroughs.filter(b => b.population !== null);
  const per100kLeader =
    [...knownBoroughs]
      .filter(b => b.per100k !== null)
      .sort((a, b) => (b.per100k ?? 0) - (a.per100k ?? 0))[0] ?? null;
  const noPoliceLeader =
    [...knownBoroughs]
      .filter(b => b.per100kExcludingNypd !== null)
      .sort((a, b) => (b.per100kExcludingNypd ?? 0) - (a.per100kExcludingNypd ?? 0))[0] ?? null;

  return {
    mode,
    rows,
    scale,
    noBoroughCount,
    rawLeader,
    per100kLeader,
    noPoliceLeader,
  };
}

export interface AgencyRankRow {
  code: string;
  name: string;
  total: number;
  open: number;
  closed: number;
  openShare: number;
  value: number;
  ratio: number;
  /** 1-based rank among agencies with open > 0 by open count. */
  countRank: number;
  /** 1-based rank among agencies with total >= MIN_TOTAL_FOR_SHARE and open > 0, else null. */
  shareRank: number | null;
  /** countRank - shareRank (positive means higher rank in share view than in count view). */
  rankShift: number | null;
  qualifiesForShare: boolean;
  isLookFirst: boolean;
}

export interface AgencyComparison {
  mode: AgencyCompareMode;
  rows: AgencyRankRow[];
  scale: ZeroBasedScale;
  countLeader: AgencyRankRow | null;
  shareLeader: AgencyRankRow | null;
  /** Agencies with open > 0 but total < MIN_TOTAL_FOR_SHARE, omitted from share ranking. */
  belowThreshold: AgencyRankRow[];
  /** Count of agencies with 0 open requests. */
  zeroOpenCount: number;
}

/**
 * Ranks agencies with open requests by count and by open share (total >= MIN_TOTAL_FOR_SHARE),
 * recording each agency's rank shift between the two views.
 */
export function buildAgencyComparison(
  summary: Summary,
  mode: AgencyCompareMode,
): AgencyComparison {
  const lookFirstCode = summary.lookFirst?.agency ?? null;
  const withOpen = summary.agencies.filter(a => a.open > 0);
  const zeroOpenCount = summary.agencies.length - withOpen.length;

  const byCount = [...withOpen].sort(
    (a, b) => b.open - a.open || b.openShare - a.openShare || a.name.localeCompare(b.name),
  );
  const countRankMap = new Map(byCount.map((a, idx) => [a.code, idx + 1]));

  const byShare = withOpen
    .filter(a => a.total >= MIN_TOTAL_FOR_SHARE)
    .sort((a, b) => b.openShare - a.openShare || b.open - a.open || a.name.localeCompare(b.name));
  const shareRankMap = new Map(byShare.map((a, idx) => [a.code, idx + 1]));

  const enriched = (list: Agency[]): Omit<AgencyRankRow, "value" | "ratio">[] =>
    list.map(a => {
      const countRank = countRankMap.get(a.code)!;
      const shareRank = shareRankMap.get(a.code) ?? null;
      return {
        code: a.code,
        name: a.name,
        total: a.total,
        open: a.open,
        closed: Math.max(0, a.total - a.open),
        openShare: a.openShare,
        countRank,
        shareRank,
        rankShift: shareRank !== null ? countRank - shareRank : null,
        qualifiesForShare: a.total >= MIN_TOTAL_FOR_SHARE,
        isLookFirst: a.code === lookFirstCode,
      };
    });

  const allCountRows = enriched(byCount);
  const activeSource = mode === "count" ? byCount : byShare;
  const activeEnriched = enriched(activeSource);

  const scale = zeroBasedScale(
    activeEnriched.map(row => ({
      id: row.code,
      value: mode === "count" ? row.open : row.openShare,
    })),
    mode === "share" ? {maxDomain: 1} : undefined,
  );
  const ratioByCode = new Map(scale.bars.map(b => [b.id, b.ratio]));

  const rows: AgencyRankRow[] = activeEnriched.map(row => ({
    ...row,
    value: mode === "count" ? row.open : row.openShare,
    ratio: ratioByCode.get(row.code) ?? 0,
  }));

  const countLeaderBase = allCountRows[0] ?? null;
  const countLeader: AgencyRankRow | null = countLeaderBase
    ? {
        ...countLeaderBase,
        value: countLeaderBase.open,
        ratio: 1,
      }
    : null;

  const shareLeaderBase = byShare[0] ? enriched([byShare[0]])[0] : null;
  const shareLeader: AgencyRankRow | null = shareLeaderBase
    ? {
        ...shareLeaderBase,
        value: shareLeaderBase.openShare,
        ratio: shareLeaderBase.openShare,
      }
    : null;

  const belowThreshold: AgencyRankRow[] = allCountRows
    .filter(row => !row.qualifiesForShare)
    .map(row => ({
      ...row,
      value: row.open,
      ratio: 0,
    }));

  return {
    mode,
    rows,
    scale,
    countLeader,
    shareLeader,
    belowThreshold,
    zeroOpenCount,
  };
}

/**
 * Generates one plain-English sentence explaining why the borough and department
 * answers change depending on population adjustment, police calls, and count vs. share.
 */
export function buildCompareExplainSentence(summary: Summary): string {
  const boroughs = buildBoroughComparison(summary, "raw");
  const agencies = buildAgencyComparison(summary, "count");

  const rawTop = boroughs.rows.find(r => !r.isMissingPopulation) ?? null;
  const fairTop = boroughs.per100kLeader;
  const noPoliceTop = boroughs.noPoliceLeader;
  const countTop = agencies.countLeader;
  const shareTop = agencies.shareLeader;

  const boroughParts: string[] = [];
  if (rawTop && fairTop && fairTop.per100k !== null) {
    if (rawTop.key === fairTop.name) {
      boroughParts.push(
        `${rawTop.label} leads both in raw requests (${fmt.format(rawTop.total)}) and per 100k (${fairTop.per100k.toFixed(1)})`,
      );
    } else {
      boroughParts.push(
        `${rawTop.label} sends the most requests (${fmt.format(rawTop.total)}), while ${titleCase(fairTop.name)} leads per 100k (${fairTop.per100k.toFixed(1)})`,
      );
    }
    if (noPoliceTop && noPoliceTop.per100kExcludingNypd !== null) {
      if (noPoliceTop.name === fairTop.name) {
        boroughParts[0] += ` and stays first without police (${noPoliceTop.per100kExcludingNypd.toFixed(1)})`;
      } else {
        boroughParts[0] += ` and ${titleCase(noPoliceTop.name)} leads once police are dropped (${noPoliceTop.per100kExcludingNypd.toFixed(1)})`;
      }
    }
  }

  let agencyPart = "";
  if (countTop && shareTop) {
    if (countTop.code === shareTop.code) {
      agencyPart = `${countTop.name} leads departments both in requests with no closed date (${fmt.format(countTop.open)}) and in open share (${Math.round(shareTop.openShare * 100)}%)`;
    } else {
      agencyPart = `${countTop.name} has the most with no closed date (${fmt.format(countTop.open)}), while ${shareTop.name} leaves the largest share open (${Math.round(shareTop.openShare * 100)}%)`;
    }
  } else if (countTop) {
    agencyPart = `${countTop.name} has the most requests with no closed date (${fmt.format(countTop.open)})`;
  }

  if (boroughParts.length && agencyPart) {
    return `${boroughParts[0]}; ${agencyPart}.`;
  }
  if (boroughParts.length) return `${boroughParts[0]}.`;
  if (agencyPart) return `${agencyPart}.`;
  return "Not enough borough or department data in this file to compare rankings.";
}

/** One-line caption below the borough chart describing the active metric. */
export function buildBoroughCaption(comparison: BoroughComparison): string {
  const top = comparison.rows[0];
  if (!top) return "No boroughs in this view.";
  if (comparison.mode === "raw") {
    return `${top.label} leads in raw volume (${fmt.format(top.value)} requests). Population size is not adjusted here.`;
  }
  if (comparison.mode === "per100k") {
    return `${top.label} leads per 100k residents (${top.value.toFixed(1)}). Based on U.S. Census Bureau, 2020 Decennial Census (NYC DCP).`;
  }
  return `${top.label} leads per 100k once police (NYPD) requests are removed (${top.value.toFixed(1)}).`;
}

/** One-line caption describing the active agency ranking. */
export function buildAgencyCaption(comparison: AgencyComparison): string {
  if (!comparison.rows.length) {
    return "No department has requests with no closed date in this file.";
  }
  if (comparison.mode === "count") {
    const top = comparison.countLeader!;
    return `${top.name} leads by count (${fmt.format(top.open)} with no closed date). Numbers show how each department shifts in share rank.`;
  }
  const top = comparison.shareLeader!;
  return `${top.name} leads by open share (${Math.round(top.openShare * 100)}% of ${fmt.format(top.total)}). Only departments with at least ${MIN_TOTAL_FOR_SHARE} requests qualify.`;
}
