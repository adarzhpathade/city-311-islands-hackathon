// "Proof": every number on a screen opens the exact rows behind it.
// Pure helpers only. Rules mirror src/analysis.ts analyze(): a request is open when its closed
// field is blank, and rows left out by the Data Check (status-date mismatch, no borough when
// excluded) are not counted anywhere.
import {AGENCY_NAMES, type Cell, type Request, type Summary} from "../contract";
import {NO_BOROUGH} from "../../counts.js";
import {titleCase} from "./morning";

/** A set of request rows and the words that say where they came from. */
export interface ProofFilter {
  /** Changes every time a proof is opened, so pages can reset their own state. */
  key: number;
  /** e.g. "Showing 94 requests with no closed date · Parks" */
  title: string;
  /** e.g. "from Look here first" */
  source: string;
  /** e.g. "Parks in Queens" */
  label: string;
  ids: string[];
}

let sequence = 0;

const INT_FMT = new Intl.NumberFormat("en-US");

export function proofTitle(count: number, label: string): string {
  const noun = count === 1 ? "request" : "requests";
  return `Showing ${INT_FMT.format(count)} ${noun} with no closed date · ${label}`;
}

export function buildProof(ids: string[], label: string, source: string): ProofFilter {
  sequence += 1;
  return {key: sequence, title: proofTitle(ids.length, label), source, label, ids: [...ids]};
}

function agencyLabel(summary: Summary, code: string): string {
  return summary.agencies.find(a => a.code === code)?.name ?? AGENCY_NAMES[code] ?? code;
}

/** Rows analyze() counts, given the Data Check choices in the summary. */
export function activeRequests(requests: Request[], summary: Summary): Request[] {
  const excludedIds = new Set<string>();
  for (const issue of summary.trust) {
    if (issue.excluded && issue.kind === "status-date-mismatch") {
      for (const id of issue.requestIds) excludedIds.add(id);
    }
  }
  const excludeNoBorough = summary.trust.some(issue => issue.kind === "no-borough" && issue.excluded);
  return requests.filter(row => {
    if (excludedIds.has(row.id)) return false;
    if (excludeNoBorough && row.borough === NO_BOROUGH) return false;
    return true;
  });
}

/** Open request ids for one agency (and optionally one borough), as analyze() would count them. */
export function openRequestIds(requests: Request[], summary: Summary, agency: string, borough?: string): string[] {
  return activeRequests(requests, summary)
    .filter(row => row.agency === agency && (borough === undefined || row.borough === borough) && row.closed.trim() === "")
    .map(row => row.id);
}

/** The rows behind "See the N requests" on Look here first. */
export function lookFirstProof(summary: Summary): ProofFilter | null {
  const look = summary.lookFirst;
  if (!look) return null;
  return buildProof(look.requestIds, agencyLabel(summary, look.agency), "from Look here first");
}

/** The rows behind one island lot (a borough x agency cell). */
export function lotProof(summary: Summary, cell: Cell): ProofFilter {
  const label = `${agencyLabel(summary, cell.agency)} in ${titleCase(cell.borough)}`;
  return buildProof(cell.openIds, label, "from the island lot");
}

/** The rows behind a Compare bar, heat cell or slope label: an agency, or one borough of it. */
export function compareProof(requests: Request[], summary: Summary, agency: string, borough?: string): ProofFilter {
  const agencyName = agencyLabel(summary, agency);
  const label = borough ? `${agencyName} in ${titleCase(borough)}` : agencyName;
  return buildProof(openRequestIds(requests, summary, agency, borough), label, "from Compare");
}
