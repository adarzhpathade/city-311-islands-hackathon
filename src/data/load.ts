// Turns CSV text into rows + a Summary. Parsing/cleaning are Khushi's (csv.js, counts.js);
// analyze() is Adarsh's (src/analysis.ts).
import {readRequests} from "../../csv.js";
import {prepare} from "../../counts.js";
import sampleUrl from "../../data/requests.csv?url";
import type {Request, Summary} from "../contract";
import {analyze} from "../analysis";

export interface Loaded {
  requests: Request[];
  summary: Summary;
}

export const SAMPLE_NAME = "NYC Open Data · August request sample";

export function loadText(text: string, sourceName: string): Loaded {
  const requests = prepare(readRequests(text)) as Request[];
  return {requests, summary: analyze(requests, sourceName)};
}

export async function loadSample(): Promise<Loaded> {
  const response = await fetch(sampleUrl);
  if (!response.ok) throw new Error("Could not open the sample CSV.");
  return loadText(await response.text(), SAMPLE_NAME);
}
