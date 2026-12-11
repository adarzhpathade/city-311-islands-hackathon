// THE SHARED CONTRACT between the data side and the visual side.
//
//   analyze(requests, sourceName) -> Summary   (src/analysis.ts, owner: Adarsh)
//   the screens draw a Summary                 (src/screens, src/islands, owner: Adarsh)
//   parsing, cleaning, trust checks            (csv.js, counts.js, src/trust.ts, owner: Khushi)
//
// Change this file only when Adarsh and Khushi agree, and update fixtures/summary.sample.json
// in the same commit.

/** One parsed request row, as produced by readRequests() + prepare(). */
export interface Request {
  id: string;
  created: string;
  closed: string;
  agency: string;
  problem: string;
  borough: string;
  status: string;
  createdStamp: number | null;
  day: string;
  /** Hours from created to closed. null when still open or invalid. */
  elapsed: number | null;
}

export interface Summary {
  source: SourceInfo;
  /** One per known borough. Rows with no borough are reported in `trust`, not here. */
  boroughs: Borough[];
  /** Sorted by open count, largest first. */
  agencies: Agency[];
  /** One per borough × agency pair with at least one request. */
  cells: Cell[];
  /** The one decision the tool recommends. */
  lookFirst: LookFirst | null;
  trust: TrustIssue[];
  /** Plain-English sentences about what this data cannot show. */
  limits: string[];
}

export interface SourceInfo {
  name: string;
  rowsRead: number;
  rowsSkipped: number;
  /** ISO date used as "today" for aging open requests. */
  asOf: string;
  asOfReason: string;
  /** ISO dates covered. */
  days: string[];
}

export interface Borough {
  name: string;
  population: number | null;
  total: number;
  per100k: number | null;
  per100kExcludingNypd: number | null;
  open: number;
}

export interface Agency {
  code: string;
  name: string;
  total: number;
  open: number;
  /** open / total, 0..1 */
  openShare: number;
  medianCloseHours: number | null;
  oldestOpenDays: number | null;
}

export interface Cell {
  borough: string;
  agency: string;
  total: number;
  open: number;
  medianOpenAgeDays: number | null;
  /** 0..1. 1 = nothing open; lower = more and older open requests. Drives the wilting. */
  health: number;
  openIds: string[];
}

export interface LookFirst {
  agency: string;
  headline: string;
  detail: string;
  requestIds: string[];
}

export type TrustKind =
  | "closed-before-created"
  | "closed-same-second"
  | "status-date-mismatch"
  | "no-borough"
  | "skipped-row";

export interface TrustIssue {
  kind: TrustKind | string;
  label: string;
  count: number;
  requestIds: string[];
  /** Whether these rows are left out of the numbers. */
  excluded: boolean;
}

export const AGENCY_NAMES: Record<string, string> = {
  DCWP: "Consumer & Worker Protection",
  DEP: "Environmental Protection",
  DHS: "Homeless Services",
  DOB: "Buildings",
  DOE: "Education",
  DOHMH: "Health",
  DOT: "Transportation",
  DPR: "Parks",
  DSNY: "Sanitation",
  EDC: "Economic Development",
  HPD: "Housing",
  NYPD: "Police",
  OTI: "Technology & Innovation",
  TLC: "Taxi & Limousine",
};

// NYC 2020 Census borough populations (total: 8,804,190).
// Verified against U.S. Census Bureau, 2020 Decennial Census (PL 94-171) via NYC Department of City Planning
// ("2020 Census Results for New York City", https://www.nyc.gov/assets/planning/download/pdf/planning-level/nyc-population/census2020/dcp_2020-census-briefing-booklet-1.pdf).
// Note for Compare screen (A-5.6): cite "U.S. Census Bureau, 2020 Decennial Census (NYC DCP)".
export const POPULATION_2020: Record<string, number> = {
  BRONX: 1472654,
  BROOKLYN: 2736074,
  MANHATTAN: 1694251,
  QUEENS: 2405464,
  "STATEN ISLAND": 495747,
};

/** Minimum total requests required before an agency can lead on open share (D-20). */
export const MIN_TOTAL_FOR_SHARE = 30;
