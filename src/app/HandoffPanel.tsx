import {useEffect, useMemo, useRef, useState} from "react";
import type {Request, Summary} from "../contract";
import {askAi} from "../ai/client";
import type {FactsPack} from "../ai/facts";
import {aiDraftToText, buildHandoffNote, noteToText, verifyAiHandoff, type AiHandoffDraft} from "./handoffNote";
import "./askPanel.css";

interface HandoffReply {
  summary: string;
  points: string[];
  next: string[];
}

type AiState =
  | {status: "idle"}
  | {status: "loading"}
  | {status: "busy"}
  | {status: "empty"}
  | {status: "ready"; draft: AiHandoffDraft};

type CopyState = "rule" | "ai" | "failed" | null;

interface Props {
  open: boolean;
  summary: Summary;
  requests: Request[];
  facts: FactsPack;
  aiKey: string;
  onClose: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function HandoffPanel({open, summary, requests, facts, aiKey, onClose}: Props) {
  const note = useMemo(() => buildHandoffNote(summary, requests), [summary, requests]);
  const [ai, setAi] = useState<AiState>({status: "idle"});
  const [copied, setCopied] = useState<CopyState>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  // Escape closes while the panel is open, even when focus has moved off it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // A different file means a different note: forget the old AI draft.
  useEffect(() => {
    setAi({status: "idle"});
    setCopied(null);
  }, [aiKey]);

  async function draftWithAi() {
    setAi({status: "loading"});
    const outcome = await askAi<HandoffReply>("handoff", {facts}, {cacheKey: aiKey});
    if (!outcome.ok) {
      setAi({status: "busy"});
      return;
    }
    const draft = verifyAiHandoff(outcome.result, facts);
    const survived = draft.summary !== null || draft.points.length > 0 || draft.next.length > 0;
    setAi(survived ? {status: "ready", draft} : {status: "empty"});
  }

  async function copy(kind: "rule" | "ai", text: string) {
    setCopied((await copyText(text)) ? kind : "failed");
  }

  const copiedNote =
    copied === "rule" ? "Rule note copied." : copied === "ai" ? "AI draft copied." : copied === "failed" ? "Copy did not work in this browser. Select the text and copy it by hand." : null;

  return (
    <aside
      ref={panelRef}
      id="handoff-panel"
      className={`side-panel handoff-panel${open ? " is-open" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="handoff-title"
      tabIndex={-1}
      inert={!open}
    >
      <div className="side-head">
        <h2 id="handoff-title" className="display side-title">Handoff note</h2>
        <button type="button" className="pill pill-quiet" onClick={onClose}>
          Close
        </button>
      </div>

      <section className="handoff-block" aria-labelledby="handoff-rule-title">
        <div className="handoff-block-head">
          <h3 id="handoff-rule-title" className="handoff-kicker">Rule note</h3>
          <button type="button" className="pill pill-outline" onClick={() => copy("rule", noteToText(note))}>
            Copy
          </button>
        </div>
        <p className="handoff-title-line">{note.title}</p>
        {note.sections.map(section => (
          <div key={section.heading} className="handoff-section">
            <h4 className="handoff-h">{section.heading}</h4>
            <ul className="handoff-list">
              {section.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="handoff-block" aria-labelledby="handoff-ai-title">
        <div className="handoff-block-head">
          <h3 id="handoff-ai-title" className="handoff-kicker">
            <span className="ai-mark">AI</span> draft wording
          </h3>
          {ai.status === "ready" && (
            <button type="button" className="pill pill-outline" onClick={() => copy("ai", aiDraftToText(ai.draft))}>
              Copy AI draft
            </button>
          )}
        </div>

        {ai.status === "idle" && (
          <button type="button" className="pill pill-outline handoff-ai-go" onClick={() => void draftWithAi()}>
            Draft wording with AI
          </button>
        )}
        {ai.status === "loading" && <p className="ask-muted">AI is reading the numbers…</p>}
        {ai.status === "busy" && (
          <p className="ask-muted">
            AI is busy right now — try again in a moment.{" "}
            <button type="button" className="handoff-link" onClick={() => void draftWithAi()}>Try again</button>
          </p>
        )}
        {ai.status === "empty" && (
          <p className="ask-muted">The AI draft did not pass the checks on this file, so it isn&apos;t shown. The rule note above is complete.</p>
        )}
        {ai.status === "ready" && (
          <div className="handoff-ai">
            {ai.draft.summary && <p className="handoff-ai-summary">{ai.draft.summary}</p>}
            {ai.draft.points.length > 0 && (
              <ul className="handoff-list">
                {ai.draft.points.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
            {ai.draft.next.length > 0 && (
              <>
                <h4 className="handoff-h">Next</h4>
                <ul className="handoff-list">
                  {ai.draft.next.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>

      <p className="side-note" role="status" aria-live="polite">
        {copiedNote}
      </p>
    </aside>
  );
}
