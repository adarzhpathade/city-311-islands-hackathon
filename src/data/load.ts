// Turns CSV text into rows + a Summary. Parsing/cleaning are Khushi's (csv.js, counts.js);
// analyze() is Adarsh's (src/analysis.ts).
import {readRequestsWithSkipped} from "../../csv.js";
import {prepare} from "../../counts.js";
import sampleUrl from "../../data/requests.csv?url";
import type {Request, Summary} from "../contract";
import {analyze} from "../analysis";

export interface SkippedRow {
  line: number;
  reason: string;
}

export interface ParseResult {
  rows: Request[];
  skipped: SkippedRow[];
}

export interface Loaded {
  requests: Request[];
  skipped: SkippedRow[];
  summary: Summary;
}

export const SAMPLE_NAME = "NYC Open Data · August request sample";

export function parseRequests(text: string): ParseResult {
  const {rows: rawRows, skipped} = readRequestsWithSkipped(text);
  const rows = prepare(rawRows) as Request[];
  return {rows, skipped};
}

export function loadText(text: string, sourceName: string): Loaded {
  const {rows, skipped} = parseRequests(text);
  const summary = analyze(rows, sourceName);
  summary.source = {...summary.source, rowsSkipped: skipped.length};
  return {requests: rows, skipped, summary};
}

export async function loadSample(): Promise<Loaded> {
  const response = await fetch(sampleUrl);
  if (!response.ok) throw new Error("Could not open the sample CSV.");
  return loadText(await response.text(), SAMPLE_NAME);
}
