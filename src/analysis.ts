// Owner: Adarsh. The critical logic: what counts as open, how old it is, the health score,
// the "look here first" ranking and the fair comparison.
//
// TEMPORARY: returns the mock summary so the screens can be built now.
// Replace with the real computation; it must return the same shape (see src/contract.ts).
import type {Request, Summary} from "./contract";
import mock from "../fixtures/summary.sample.json";

const DAY_MS = 86_400_000;

/**
 * Whole days a request has been open on the as-of date (A-4.1).
 * Both sides are UTC: counts.js builds createdStamp with Date.UTC, and an ISO date parses as UTC midnight.
 */
export function openAgeDays(createdStamp: number | null, asOf: string): number | null {
  const end = Date.parse(asOf);
  if (createdStamp === null || Number.isNaN(end)) return null;
  return Math.round((end - createdStamp) / DAY_MS);
}

export function analyze(requests: Request[], sourceName: string): Summary {
  const summary = structuredClone(mock) as unknown as Summary;
  summary.source = {...summary.source, name: sourceName + " (mock numbers)", rowsRead: requests.length};
  return summary;
}
