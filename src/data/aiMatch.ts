// AI as a helper for a file the rules cannot read as it is. AI suggests; the code here checks
// every suggestion against the real rows before it is used, and the report says what changed.
// Nothing here is shown as a rule result: every match is labelled AI on screen.
import {NO_BOROUGH, normalizeBorough, parseTimestamp} from "../../counts.js";
import {inspectColumns} from "../../csv.js";
import {AGENCY_NAMES, POPULATION_2020} from "../contract";
import {askAi, type AiOutcome} from "../ai/client";

export const REQUIRED_FIELDS = ["id", "created", "closed", "agency", "problem", "borough", "status"] as const;
export type Field = (typeof REQUIRED_FIELDS)[number];
export type ColumnMap = Partial<Record<Field, string>>;

export interface ColumnMatch {
  field: Field;
  column: string;
}

export interface ValueMatch {
  field: "borough" | "agency" | "status";
  from: string;
  to: string;
  rows: number;
}

export interface AiReport {
  /** Columns the usual names could not find, which AI matched. Empty when no column needed AI. */
  columns: ColumnMatch[];
  /** Spellings AI matched, each with the number of rows it changed. Only pairs that changed rows. */
  values: ValueMatch[];
  /** A plain line for the analyst when AI could not help with something, e.g. spellings while busy. */
  note: string | null;
}

export type AskFn = (task: "columns" | "values", input: unknown) => Promise<AiOutcome<unknown>>;

export const askWithAi: AskFn = (task, input) => askAi(task, input);

export interface RawRow {
  id: string;
  created: string;
  closed: string;
  agency: string;
  problem: string;
  borough: string;
  status: string;
}

const BOROUGH_NAMES = Object.keys(POPULATION_2020);
const MISSING_WORDS = new Set(["", "unspecified", "unknown", "n/a", "na", "none"]);
// Open-ish words the rules can already read. Changing them would change no number.
const OPEN_WORDS = new Set(["open", "in progress", "assigned", "pending", "started"]);
// Caps and length limits the /api/ai server accepts.
const CAPS = {borough: [60, 60], agency: [80, 60], status: [60, 40]} as const;

export const FIELD_LABELS: Record<Field, string> = {
  id: "request ID",
  created: "created date",
  closed: "closed date",
  agency: "agency",
  problem: "problem",
  borough: "borough",
  status: "status",
};

export function isKnownBorough(value: string): boolean {
  const key = normalizeBorough(value);
  return key === NO_BOROUGH || BOROUGH_NAMES.includes(key);
}

export function isKnownStatus(value: string): boolean {
  const lower = value.trim().toLowerCase();
  return MISSING_WORDS.has(lower) || OPEN_WORDS.has(lower) || lower === "closed";
}

export interface ValueSets {
  borough: string[];
  agency: string[];
  status: string[];
}

/** Distinct values the rules do not know, capped and length-limited the way /api/ai accepts them. */
export function unknownValues(rows: RawRow[]): ValueSets {
  const pick = (values: Set<string>, field: keyof typeof CAPS, known: (value: string) => boolean) => {
    const [maxLength, cap] = CAPS[field];
    return [...values]
      .filter(value => !known(value) && value.length <= maxLength)
      .slice(0, cap);
  };
  const borough = new Set<string>();
  const agency = new Set<string>();
  const status = new Set<string>();
  for (const row of rows) {
    if (row.borough) borough.add(row.borough);
    if (row.agency) agency.add(row.agency);
    if (row.status) status.add(row.status);
  }
  return {
    borough: pick(borough, "borough", isKnownBorough),
    // A short upper-case code (e.g. "OOS") is a real department code we just have no name for: AI can't
    // improve it, and asking would delay every load. Only longer names ("Dept of Parks") are sent.
    agency: pick(agency, "agency", value => Object.hasOwn(AGENCY_NAMES, value) || /^[A-Z&]{2,6}$/.test(value)),
    status: pick(status, "status", isKnownStatus),
  };
}

export function hasUnknownValues(sets: ValueSets): boolean {
  return sets.borough.length + sets.agency.length + sets.status.length > 0;
}

export function columnsInput(text: string) {
  const inspection = inspectColumns(text) as {
    headers: string[];
    samples: string[][];
    missing: Field[];
    found: Partial<Record<Field, number>>;
  };
  const headers = inspection.headers.map(header => (header || "(blank)").slice(0, 80));
  // Headers the usual names already use for other fields: AI may not reuse them.
  const claimed = Object.values(inspection.found).map(index => headers[index as number]);
  return {inspection, claimed, input: {headers, samples: inspection.samples, missing: inspection.missing}};
}

/**
 * Checks the AI's column answer in code. Every missing field must get a column that exists in
 * the header and is not already used by a field the usual names found, no column may be used
 * twice, and the created column must read as dates on most of its sample values.
 */
export function verifyColumnReply(
  headers: string[],
  samples: string[][],
  missing: readonly Field[],
  reply: unknown,
  claimed: readonly string[] = [],
): {ok: true; map: ColumnMap; matches: ColumnMatch[]} | {ok: false; reason: string} {
  const list = (reply as {mapping?: unknown} | null)?.mapping;
  if (!Array.isArray(list)) return {ok: false, reason: "no mapping"};
  const wanted = new Set<string>(missing);
  const map: ColumnMap = {};
  const usedColumns = new Set<string>(claimed);
  for (const pair of list) {
    const field = (pair as {field?: unknown})?.field;
    const column = (pair as {column?: unknown})?.column;
    if (typeof field !== "string" || typeof column !== "string") continue;
    if (!wanted.has(field) || map[field as Field] !== undefined) continue;
    if (!headers.includes(column) || usedColumns.has(column)) continue;
    map[field as Field] = column;
    usedColumns.add(column);
  }
  const unmapped = missing.filter(field => map[field] === undefined);
  if (unmapped.length > 0) return {ok: false, reason: `not mapped: ${unmapped.join(", ")}`};

  const createdColumn = map.created;
  if (createdColumn !== undefined) {
    const values = samples[headers.indexOf(createdColumn)] ?? [];
    const parsed = values.filter(value => parseTimestamp(value) !== null).length;
    if (values.length === 0 || parsed * 2 <= values.length) {
      return {ok: false, reason: "created column does not read as dates"};
    }
  }

  const matches = missing.map(field => ({field, column: map[field] as string}));
  return {ok: true, map: Object.fromEntries(matches.map(({field, column}) => [field, column])) as ColumnMap, matches};
}

/** Keeps only the spellings AI answered for, in the allowed target sets. */
export function verifyValueReply(sets: ValueSets, reply: unknown): Record<"borough" | "agency" | "status", Map<string, string>> {
  const asked = {borough: new Set(sets.borough), agency: new Set(sets.agency), status: new Set(sets.status)};
  const allowed = {
    borough: new Set(BOROUGH_NAMES),
    agency: new Set(Object.keys(AGENCY_NAMES)),
    status: new Set(["Closed", "Open"]),
  };
  const out = {borough: new Map<string, string>(), agency: new Map<string, string>(), status: new Map<string, string>()};
  const source = (reply ?? {}) as Record<string, unknown>;
  for (const field of ["borough", "agency", "status"] as const) {
    const pairs = Array.isArray(source[field]) ? source[field] as unknown[] : [];
    for (const pair of pairs) {
      const from = (pair as {from?: unknown})?.from;
      const to = (pair as {to?: unknown})?.to;
      if (typeof from !== "string" || typeof to !== "string") continue;
      if (!asked[field].has(from) || !allowed[field].has(to)) continue;
      if (from === to) continue;
      out[field].set(from, to);
    }
  }
  return out;
}

/**
 * Rewrites the matched spellings on the rows, in place, and counts the rows each pair changed.
 * Rows are only the parsed copies made for this load, never the file itself.
 */
export function applyValueMatches(rows: RawRow[], matches: Record<"borough" | "agency" | "status", Map<string, string>>): ValueMatch[] {
  const counts = new Map<string, ValueMatch>();
  for (const row of rows) {
    for (const field of ["borough", "agency", "status"] as const) {
      const to = matches[field].get(row[field]);
      if (to === undefined) continue;
      const key = `${field}\u0000${row[field]}`;
      const entry = counts.get(key) ?? {field, from: row[field], to, rows: 0};
      entry.rows++;
      counts.set(key, entry);
      row[field] = to;
    }
  }
  return [...counts.values()];
}

export function boroughLabel(value: string): string {
  return value.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
}

export function columnDetail(matches: ColumnMatch[]): string {
  const parts = matches.map(match => `${match.column} → ${FIELD_LABELS[match.field]}`);
  return `${matches.length} ${matches.length === 1 ? "column" : "columns"} matched: ${parts.join(", ")}`;
}

export function valueDetail(matches: ValueMatch[]): string {
  if (matches.length === 0) return "AI found no spelling it could match.";
  const count = `${matches.length} ${matches.length === 1 ? "spelling" : "spellings"} matched`;
  const examples = matches.slice(0, 3).map(match => `${match.from.trim()} → ${targetLabel(match)}`).join(", ");
  return `${count}: ${examples}`;
}

export function targetLabel(match: ValueMatch): string {
  return match.field === "borough" ? boroughLabel(match.to) : match.to;
}

/** One line for "Now showing", e.g. "AI matched 4 columns, 3 spellings". Null when AI changed nothing. */
export function aiSummaryLine(ai: AiReport | undefined): string | null {
  if (!ai) return null;
  const parts: string[] = [];
  if (ai.columns.length > 0) parts.push(`${ai.columns.length} ${ai.columns.length === 1 ? "column" : "columns"}`);
  if (ai.values.length > 0) parts.push(`${ai.values.length} ${ai.values.length === 1 ? "spelling" : "spellings"}`);
  return parts.length === 0 ? null : `AI matched ${parts.join(", ")}`;
}
