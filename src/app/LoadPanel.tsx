import {useEffect, useRef, useState, type DragEvent, type KeyboardEvent} from "react";
import {STAGE_COUNT, STAGE_TITLES, aiStepLine, checkingDetail, describeProblem, formatBytes, formatCount, isLargeFile, stageStep, successSummary, undoChoice, type LoadJob} from "./loadPanelModel";
import {FIELD_LABELS, aiSummaryLine, targetLabel, type AiReport} from "../data/aiMatch";
import "./loadPanel.css";

interface Props {
  open: boolean;
  job: LoadJob;
  /** The file on screen now, or null for the bundled sample. */
  customName: string | null;
  currentName: string;
  currentRows: number;
  /** AI matches in the data on screen, if any. */
  currentAi?: AiReport;
  onClose: () => void;
  onPick: (file: File) => void;
  onBackToSample: () => void;
  onUndoAi: () => void;
  onDone: () => void;
}

const FOCUSABLE = "button:not([disabled]), input:not([disabled]):not([hidden]), [tabindex]:not([tabindex='-1'])";

export function LoadPanel({open, job, customName, currentName, currentRows, currentAi, onClose, onPick, onBackToSample, onUndoAi, onDone}: Props) {
  const dialogRef = useRef<HTMLElement>(null);
  const returnRef = useRef<HTMLElement | null>(null);
  const titleId = "load-panel-title";

  // Focus moves into the panel on open and returns to whatever opened it on close.
  useEffect(() => {
    if (open) {
      returnRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialogRef.current?.focus();
      return;
    }
    const back = returnRef.current;
    returnRef.current = null;
    if (back && back.isConnected) back.focus();
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Node && dialogRef.current.contains(active);
    if (event.shiftKey && (!inside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <aside
      ref={dialogRef}
      id="load-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={`load-panel${open ? " is-open" : ""}`}
      aria-hidden={open ? undefined : true}
      onKeyDown={onKeyDown}
    >
      <div className="load-head">
        <span className="rail-kicker">Open a file</span>
        <button type="button" className="ring-btn load-close" aria-label="Close" onClick={onClose} tabIndex={open ? undefined : -1}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </div>

      <h2 id={titleId} className="display load-title">Drop a 311 CSV anywhere</h2>

      {job.status === "running" || job.status === "success" ? (
        <Progress key={job.id} job={job} onDone={onDone} onUndoAi={onUndoAi} />
      ) : (
        <Intake job={job} onPick={onPick} />
      )}

      <div className="load-foot">
        <p className="load-now">
          <span className="load-now-label">Now showing:</span> {currentName} · {formatCount(currentRows)} rows
        </p>
        {aiSummaryLine(currentAi) && <p className="load-now-ai">{aiSummaryLine(currentAi)}</p>}
        {customName !== null && job.status !== "running" && (
          <button type="button" className="pill pill-outline load-back" onClick={onBackToSample} tabIndex={open ? undefined : -1}>
            Back to the sample
          </button>
        )}
      </div>
    </aside>
  );
}

function Intake({job, onPick}: {job: LoadJob; onPick: (file: File) => void}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function take(file: File | undefined) {
    if (file) onPick(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragOver(true);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragOver(false);
    take(event.dataTransfer.files[0]);
  }

  return (
    <>
      <p className="load-lede">
        It is read in your browser and never uploaded. Columns can be in any order. Dates can be US (MM/DD/YYYY) or ISO (YYYY-MM-DD).
      </p>
      <p className="load-privacy">
        If the columns or spellings are unfamiliar, the header names, 3 sample values per column and the unknown spellings are sent to Google Gemini. Rows are never sent.
      </p>

      <div
        className={`load-drop${dragOver ? " is-over" : ""}`}
        onDragEnter={onDragOver}
        onDragOver={onDragOver}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDrop={onDrop}
      >
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" className="load-drop-icon">
          <path d="M12 16V4M7 9l5-5 5 5M4 16v3h16v-3" />
        </svg>
        <p className="load-drop-text">Drop a file here</p>
        <button type="button" className="pill pill-primary" onClick={() => inputRef.current?.click()}>
          Choose file
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={event => take(event.currentTarget.files?.[0])}
        />
      </div>

      {job.status === "error" && (
        <div className="load-problem" role="alert">
          <p className="load-problem-title">{describeProblem(job.problem).title}</p>
          <p>{describeProblem(job.problem).body}</p>
          {describeProblem(job.problem).note && <p className="load-problem-note">{describeProblem(job.problem).note}</p>}
        </div>
      )}
    </>
  );
}

const STAGE_SEGMENTS = Array.from({length: STAGE_COUNT}, (_, index) => index);

function Progress({job, onDone, onUndoAi}: {job: Extract<LoadJob, {status: "running" | "success"}>; onDone: () => void; onUndoAi: () => void}) {
  const reached = job.status === "success" ? STAGE_COUNT : job.status === "running" ? job.reached : 0;
  const [shown, setShown] = useState(0);
  const shownSince = useRef(performance.now());

  useEffect(() => {
    const delay = stageStep(shown, reached, shownSince.current, performance.now());
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      shownSince.current = performance.now();
      setShown(value => value + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [shown, reached]);

  const complete = job.status === "success" && shown >= STAGE_COUNT;

  // Done takes focus without scrolling, so the stage list stays in view above a long AI block.
  const doneRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (complete) doneRef.current?.focus({preventScroll: true});
  }, [complete]);
  const rowsRead = job.status === "running" ? job.rowsRead : job.loaded.requests.length + job.loaded.skipped.length;
  const skipped = job.status === "running" ? job.skipped : job.loaded.skipped.length;
  const detail: (string | null)[] = [`${job.name} · ${formatBytes(job.bytes)}`, checkingDetail(rowsRead, skipped), null, null];

  return (
    <div className="load-progress">
      <ol className="load-stages" role="status" aria-live="polite">
        {STAGE_TITLES.map((title, index) => {
          const state = index < shown ? "done" : index === shown && !complete ? "active" : "pending";
          return (
            <li key={title} className={`load-stage is-${state}`}>
              <span className="load-stage-mark" aria-hidden="true">{state === "done" ? "✓" : ""}</span>
              <span className="load-stage-text">
                <span className="load-stage-title">{title}</span>
                {state !== "pending" && detail[index] && <span className="load-stage-detail">{detail[index]}</span>}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="load-segments" aria-hidden="true">
        {STAGE_SEGMENTS.map(index => (
          <span key={index} className={`load-segment${index < shown ? " is-done" : ""}${index === shown && !complete ? " is-active" : ""}`} />
        ))}
      </div>

      {job.status === "running" && job.ai && (
        <p className={`load-ai-step is-${job.ai.state}`} role="status">
          <span className="ai-tag">AI</span>
          <span>{aiStepLine(job.ai)}</span>
        </p>
      )}

      {job.status === "running" && isLargeFile(job.bytes) && (
        <p className="load-warning">This file is over 50 MB. It will open, but it can take a while.</p>
      )}

      {complete && job.status === "success" && (
        <div className="load-done">
          <p className="load-status">{successSummary(job.loaded)}</p>
          {job.loaded.ai && (job.loaded.ai.columns.length + job.loaded.ai.values.length > 0 ? (
            <AiBlock ai={job.loaded.ai} onUndo={onUndoAi} />
          ) : (
            job.loaded.ai.note && <p className="load-ai-note">{job.loaded.ai.note}</p>
          ))}
          <button ref={doneRef} type="button" className="pill pill-primary" onClick={onDone}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

/** Spellings listed in the AI block; the rest are counted, not listed, to keep the block short. */
const VALUE_ROWS_SHOWN = 6;

/** What AI changed in this file, labelled AI, with Undo where the file can load without it. */
function AiBlock({ai, onUndo}: {ai: AiReport; onUndo: () => void}) {
  const choice = undoChoice(ai);
  return (
    <section className="load-ai" aria-label="AI helped read this file">
      <p className="load-ai-head">
        <span className="ai-tag">AI</span>
        <span>AI helped read this file</span>
      </p>

      {ai.columns.length > 0 && (
        <div className="load-ai-group">
          <p className="load-ai-sub">{ai.columns.length} {ai.columns.length === 1 ? "column" : "columns"} matched</p>
          <ul className="load-ai-list">
            {ai.columns.map(match => (
              <li key={match.field}>
                <span>{match.column}</span>
                <span className="load-ai-arrow" aria-hidden="true">→</span>
                <span>{FIELD_LABELS[match.field]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ai.values.length > 0 && (
        <div className="load-ai-group">
          <p className="load-ai-sub">{ai.values.length} {ai.values.length === 1 ? "spelling" : "spellings"} matched</p>
          <ul className="load-ai-list">
            {ai.values.slice(0, VALUE_ROWS_SHOWN).map(match => (
              <li key={`${match.field}:${match.from}`}>
                <span>{match.from.trim()}</span>
                <span className="load-ai-arrow" aria-hidden="true">→</span>
                <span>{targetLabel(match)}</span>
                <span className="load-ai-rows">· {formatCount(match.rows)} {match.rows === 1 ? "row" : "rows"}</span>
              </li>
            ))}
          </ul>
          {ai.values.length > VALUE_ROWS_SHOWN && (
            <p className="load-ai-note">and {ai.values.length - VALUE_ROWS_SHOWN} more, in the same way</p>
          )}
        </div>
      )}

      {ai.note && <p className="load-ai-note">{ai.note}</p>}

      {choice === "undo" && (
        <button type="button" className="pill pill-outline load-ai-undo" onClick={onUndo}>
          Undo AI matches
        </button>
      )}
      {choice === "keep" && (
        <p className="load-ai-note">Without AI this file&apos;s columns can&apos;t be matched, so it can&apos;t load. The AI version stays.</p>
      )}
    </section>
  );
}

function hasFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}
