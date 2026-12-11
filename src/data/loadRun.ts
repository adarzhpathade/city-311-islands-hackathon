// The load pipeline for a user-chosen CSV. It runs inside the Web Worker (load.worker.ts)
// and, when a Worker cannot start, on the main thread (loadClient.ts). It reports stage
// boundaries and real numbers only; nothing here is estimated.
//
// AI is optional. When the usual column names are missing, or spellings are unknown, it asks
// /api/ai once per step and checks the answer here before using it. When AI is busy or its
// answer fails the checks, the load falls back to the rules exactly as before.
import {readRequestsWithSkipped} from "../../csv.js";
import {prepare} from "../../counts.js";
import {analyze} from "../analysis";
import type {Loaded, SkippedRow} from "./load";
import {
  askWithAi,
  applyValueMatches,
  columnDetail,
  columnsInput,
  hasUnknownValues,
  unknownValues,
  valueDetail,
  verifyColumnReply,
  verifyValueReply,
  type AiReport,
  type AskFn,
  type ColumnMatch,
  type ColumnMap,
  type RawRow,
  type ValueMatch,
} from "./aiMatch";

export type AiPhase = "columns" | "values";
export type AiState = "working" | "matched" | "unavailable";

export type LoadProblem =
  | {code: "empty"}
  | {code: "binary"}
  | {code: "missing-column"; column: string; aiNote?: "busy" | "no-match"}
  | {code: "no-rows"}
  | {code: "no-usable-rows"; skipped: number; firstSkip: SkippedRow}
  | {code: "other"; message: string};

/**
 * Stage entries, in order: reading (0), checking (1), counting (2), done (all stages).
 * `parsed` carries the real counts once the rows have been read. `ai` is a side note
 * inside a stage and does not move the stage.
 */
export type LoadEvent =
  | {type: "reading"; bytes: number}
  | {type: "checking"}
  | {type: "parsed"; rowsRead: number; skipped: number}
  | {type: "ai"; phase: AiPhase; state: AiState; detail?: string}
  | {type: "counting"}
  | {type: "done"; loaded: Loaded}
  | {type: "error"; problem: LoadProblem};

export interface LoadOptions {
  /** Asks the AI helper. Defaults to /api/ai through the app's client. */
  ask?: AskFn;
  /** Set on Undo: read with the usual names and rules only. */
  rulesOnly?: boolean;
}

const NUL = "\u0000";
const MISSING_COLUMN = /^Missing column: (.+)$/;

type Emit = (event: LoadEvent) => void;

export async function runLoad(file: Blob, sourceName: string, emit: Emit, options: LoadOptions = {}): Promise<void> {
  try {
    emit({type: "reading", bytes: file.size});
    const text = await file.text();
    if (text.trim() === "") return emit({type: "error", problem: {code: "empty"}});
    if (text.includes(NUL)) return emit({type: "error", problem: {code: "binary"}});

    emit({type: "checking"});
    const ask = options.ask ?? askWithAi;
    const aiUsed: {columns: ColumnMatch[]; values: ValueMatch[]; note: string | null} = {columns: [], values: [], note: null};
    let columnMap: ColumnMap | undefined;
    let parsed;
    try {
      parsed = readRequestsWithSkipped(text);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const missing = MISSING_COLUMN.exec(message);
      if (!missing) return emit({type: "error", problem: {code: "other", message}});
      if (options.rulesOnly) return emit({type: "error", problem: {code: "missing-column", column: missing[1]}});

      const matched = await matchColumns(text, ask, emit);
      if (!matched.ok) {
        return emit({type: "error", problem: {code: "missing-column", column: missing[1], aiNote: matched.note}});
      }
      columnMap = matched.map;
      aiUsed.columns = matched.matches;
      parsed = readRequestsWithSkipped(text, columnMap);
    }

    const {rows, skipped} = parsed;
    emit({type: "parsed", rowsRead: rows.length + skipped.length, skipped: skipped.length});
    if (rows.length === 0) {
      if (skipped.length === 0) return emit({type: "error", problem: {code: "no-rows"}});
      return emit({type: "error", problem: {code: "no-usable-rows", skipped: skipped.length, firstSkip: skipped[0]}});
    }

    if (!options.rulesOnly) {
      const sets = unknownValues(rows as RawRow[]);
      if (hasUnknownValues(sets)) {
        emit({type: "ai", phase: "values", state: "working"});
        const outcome = await ask("values", sets);
        if (!outcome.ok) {
          aiUsed.note = "AI is busy, so the spellings were not matched.";
          emit({type: "ai", phase: "values", state: "unavailable", detail: aiUsed.note});
        } else {
          const matches = applyValueMatches(rows as RawRow[], verifyValueReply(sets, outcome.result));
          aiUsed.values = matches;
          emit({type: "ai", phase: "values", state: "matched", detail: valueDetail(matches)});
        }
      }
    }

    emit({type: "counting"});
    const prepared = prepare(rows) as Loaded["requests"];
    const summary = analyze(prepared, sourceName, {skipped});
    const ai: AiReport | undefined = columnMap || aiUsed.values.length > 0 || aiUsed.note
      ? {columns: aiUsed.columns, values: aiUsed.values, note: aiUsed.note}
      : undefined;
    emit({type: "done", loaded: {requests: prepared, skipped, summary, ...(ai ? {ai} : {})}});
  } catch (error) {
    emit({type: "error", problem: {code: "other", message: error instanceof Error ? error.message : String(error)}});
  }
}

/** Asks AI for the missing columns and checks the answer. Reports what happened in the stage line. */
async function matchColumns(
  text: string,
  ask: AskFn,
  emit: Emit,
): Promise<{ok: true; map: ColumnMap; matches: ColumnMatch[]} | {ok: false; note: "busy" | "no-match"}> {
  const {inspection, input, claimed} = columnsInput(text);
  if (input.missing.length === 0) return {ok: false, note: "no-match"};
  emit({type: "ai", phase: "columns", state: "working"});
  const outcome = await ask("columns", input);
  if (!outcome.ok) {
    emit({type: "ai", phase: "columns", state: "unavailable", detail: "AI is busy, so only the usual column names work."});
    return {ok: false, note: "busy"};
  }
  const checked = verifyColumnReply(input.headers, inspection.samples, input.missing, outcome.result, claimed);
  if (!checked.ok) {
    emit({type: "ai", phase: "columns", state: "unavailable", detail: "AI couldn't match the columns."});
    return {ok: false, note: "no-match"};
  }
  emit({type: "ai", phase: "columns", state: "matched", detail: columnDetail(checked.matches)});
  return {ok: true, map: checked.map, matches: checked.matches};
}
