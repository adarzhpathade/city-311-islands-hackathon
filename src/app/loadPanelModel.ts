// Pure helpers behind the Open CSV panel: the load job state, the stage timing, and the copy.
import type {Loaded, SkippedRow} from "../data/load";
import type {AiPhase, AiState, LoadEvent, LoadProblem} from "../data/loadRun";
import type {AiReport} from "../data/aiMatch";

export const LARGE_FILE_BYTES = 50 * 1024 * 1024;
export const STAGE_MIN_MS = 250;

/** The four visible stages, in order. */
export const STAGE_COUNT = 4;

/** Columns csv.js needs. Its aliases are matched without regard to case, spacing or underscores. */
export const EXPECTED_COLUMNS = ["Unique Key", "Created Date", "Closed Date", "Agency", "Problem", "Borough", "Status"];

/** The latest AI step shown in the Checking stage. */
export interface AiStep {
  phase: AiPhase;
  state: AiState;
  detail?: string;
}

export type LoadJob =
  | {status: "idle"}
  | {status: "running"; id: number; name: string; bytes: number; reached: number; rowsRead: number | null; skipped: number | null; ai: AiStep | null}
  | {status: "success"; id: number; name: string; bytes: number; loaded: Loaded}
  | {status: "error"; id: number; name: string; bytes: number; problem: LoadProblem};

export function startJob(id: number, name: string, bytes: number): LoadJob {
  return {status: "running", id, name, bytes, reached: 0, rowsRead: null, skipped: null, ai: null};
}

/** Folds one worker event into the job. Events for a finished or cancelled job are ignored. */
export function reduceLoadEvent(job: LoadJob, event: LoadEvent): LoadJob {
  if (job.status !== "running") return job;
  switch (event.type) {
    case "reading":
      return {...job, bytes: event.bytes};
    case "checking":
      return {...job, reached: Math.max(job.reached, 1)};
    case "parsed":
      return {...job, rowsRead: event.rowsRead, skipped: event.skipped};
    case "ai":
      return {...job, ai: {phase: event.phase, state: event.state, detail: event.detail}};
    case "counting":
      return {...job, reached: Math.max(job.reached, 2)};
    case "done":
      return {status: "success", id: job.id, name: job.name, bytes: job.bytes, loaded: event.loaded};
    case "error":
      return {status: "error", id: job.id, name: job.name, bytes: job.bytes, problem: event.problem};
  }
}
/**
 * Timing for the stage display. `shown` is the stage on screen and `reached` the furthest
 * stage the worker has entered. A stage stays up for at least `minMs`. Returns the delay
 * before the display may move on by one stage, or `null` when there is nothing to move to.
 */
export function stageStep(shown: number, reached: number, shownSinceMs: number, nowMs: number, minMs = STAGE_MIN_MS): number | null {
  if (shown >= reached) return null;
  return Math.max(0, minMs - (nowMs - shownSinceMs));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isLargeFile(bytes: number): boolean {
  return bytes > LARGE_FILE_BYTES;
}

const count = new Intl.NumberFormat("en-US");

function skipExample(skip: SkippedRow): string {
  return `line ${skip.line}: ${sentence(skip.reason)}`;
}

/** Ends a reason with a full stop, unless it already ends in punctuation. */
function sentence(text: string): string {
  return /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
}

/** The success line: real counts, plus the first real skip reason when there is one. */
export function successSummary(loaded: Loaded): string {
  const rows = count.format(loaded.requests.length);
  const skipped = loaded.skipped.length;
  if (skipped === 0) return `${rows} rows loaded · nothing skipped`;
  return `${rows} rows loaded · ${count.format(skipped)} skipped, e.g. ${skipExample(loaded.skipped[0])}`;
}

/** The stage line while loading, using the real counts once they exist. */
export function checkingDetail(rowsRead: number | null, skipped: number | null): string | null {
  if (rowsRead === null || skipped === null) return null;
  return `${count.format(rowsRead)} rows read · ${count.format(skipped)} skipped`;
}

export function formatCount(value: number): string {
  return count.format(value);
}

function expectedColumnsText(): string {
  return EXPECTED_COLUMNS.map(name => (name === "Problem" ? "Problem (or Complaint Type)" : name)).join(", ");
}

function displayColumn(column: string): string {
  const wanted = column.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  return EXPECTED_COLUMNS.find(name => name.toLowerCase() === wanted) ?? column;
}

export interface ProblemCopy {
  title: string;
  body: string;
  /** One extra line, e.g. what AI could or could not do. */
  note?: string;
}

const MISSING_NOTE: Record<"busy" | "no-match", string> = {
  busy: "AI is busy, so only the usual column names work.",
  "no-match": "AI couldn't match the columns.",
};


/** The Checking line for an AI step, in plain words. */
export function aiStepLine(step: AiStep): string {
  if (step.phase === "columns") {
    if (step.state === "working") return "Matching columns with AI…";
    if (step.state === "matched") return step.detail ?? "Columns matched with AI.";
    return step.detail ?? "AI couldn't match the columns.";
  }
  if (step.state === "working") return "Matching spellings with AI…";
  return step.detail ?? "AI found no spelling it could match.";
}

/** Plain wording for a failed load. Says what is wrong and which columns were expected. */
export function describeProblem(problem: LoadProblem): ProblemCopy {
  switch (problem.code) {
    case "empty":
      return {title: "This file is empty.", body: "Choose the CSV export of 311 requests. It needs a header row and request rows."};
    case "binary":
      return {title: "This does not look like a CSV file.", body: "It contains binary data. Export the requests as CSV and try again."};
    case "missing-column":
      return {
        title: `A column is missing: ${displayColumn(problem.column)}.`,
        body: `A 311 CSV needs these columns, in any order: ${expectedColumnsText()}.`,
        ...(problem.aiNote ? {note: MISSING_NOTE[problem.aiNote]} : {}),
      };
    case "no-rows":
      return {title: "This file has a header but no request rows.", body: "Add the request rows under the header and choose the file again."};
    case "no-usable-rows":
      return {
        title: "No row in this file could be read.",
        body: `${count.format(problem.skipped)} ${problem.skipped === 1 ? "row was" : "rows were"} skipped, e.g. ${skipExample(problem.firstSkip)} Your current data is still showing.`,
      };
    case "other":
      return {title: "This file could not be read.", body: `${problem.message} Your current data is still showing.`};
  }
}

export const STAGE_TITLES = ["Reading the file", "Checking rows", "Recounting every view", "Drawing the islands"] as const;

/**
 * What the Undo line offers for a file read with AI: "undo" when only spellings were matched
 * (the same file reloads with rules only), "keep" when columns were matched (the file cannot
 * load without AI, so the AI version stays), or null when there is nothing to undo.
 */
export function undoChoice(ai: AiReport | undefined): "undo" | "keep" | null {
  if (!ai) return null;
  if (ai.columns.length > 0) return "keep";
  return ai.values.length > 0 ? "undo" : null;
}
