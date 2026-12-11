// Owner: Adarsh. The critical logic: what counts as open, how old it is, the health score,
// the "look here first" ranking and the fair comparison.
//
// TEMPORARY: returns the mock summary so the screens can be built now.
// Replace with the real computation; it must return the same shape (see src/contract.ts).
import type {Request, Summary} from "./contract";
import mock from "../fixtures/summary.sample.json";

export function analyze(requests: Request[], sourceName: string): Summary {
  const summary = structuredClone(mock) as unknown as Summary;
  summary.source = {...summary.source, name: sourceName + " (mock numbers)", rowsRead: requests.length};
  return summary;
}
