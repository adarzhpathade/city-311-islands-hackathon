import {useEffect, useRef, useState, type FormEvent} from "react";
import {askAi} from "../ai/client";
import {answerView, QUESTION_MAX, starterQuestions} from "../ai/ask";
import type {FactsPack} from "../ai/facts";
import "./askPanel.css";

interface AskReply {
  answer: string;
  notInFile: boolean;
}

type Message =
  | {role: "user"; text: string}
  | {role: "model"; status: "ok" | "warn" | "notInFile"; text: string}
  | {role: "model"; status: "hidden" | "busy"; text: ""};

const HISTORY_TURNS = 6;

/** Chat per file, kept across dock tab switches (MorningReview unmounts when another tab opens). */
const chatByFile = new Map<string, Message[]>();

interface Props {
  open: boolean;
  /** Identifies the file; a new file starts a new chat. */
  sourceKey: string;
  facts: FactsPack;
  pickName: string | null;
  onClose: () => void;
}

/**
 * Ask this file. Mounted with a key per file, so the chat history starts over when the file changes.
 * Every answer comes from the computed facts; AI explains, it does not change the ranking.
 */
export function AskPanel({open, sourceKey, facts, pickName, onClose}: Props) {
  const [messages, setMessages] = useState<Message[]>(() => chatByFile.get(sourceKey) ?? []);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatByFile.set(sourceKey, messages);
  }, [messages, sourceKey]);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  // Escape closes while the panel is open, even when focus has moved off it (e.g. Send was disabled).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    // Keep the newest answer in view by scrolling the conversation box itself (never the panel or page).
    const log = logEnd.current?.parentElement;
    if (log) log.scrollTo?.({top: log.scrollHeight, behavior: "smooth"});
  }, [messages, pending]);

  async function send(question: string) {
    const text = question.trim();
    if (!text || pending || text.length > QUESTION_MAX) return;
    // Only text the analyst or a shown answer actually saw; hidden and busy turns carry no text.
    const history = messages
      .flatMap(m => (m.text ? [{role: m.role, text: m.text}] : []))
      .slice(-HISTORY_TURNS);
    setMessages(prev => [...prev, {role: "user", text}]);
    setDraft("");
    setPending(true);
    const outcome = await askAi<AskReply>("ask", {facts, question: text, history});
    setPending(false);
    if (!outcome.ok) {
      setMessages(prev => [...prev, {role: "model", status: "busy", text: ""}]);
      return;
    }
    const view = answerView(outcome.result.answer, outcome.result.notInFile, facts);
    if (view.state === "hidden") {
      setMessages(prev => [...prev, {role: "model", status: "hidden", text: ""}]);
      return;
    }
    const status = view.numbersWarning ? "warn" : view.notInFile ? "notInFile" : "ok";
    setMessages(prev => [...prev, {role: "model", status, text: view.text}]);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(draft);
  }

  const starters = starterQuestions(pickName);
  const trimmed = draft.trim();

  return (
    <aside
      ref={panelRef}
      id="ask-panel"
      className={`side-panel ask-panel${open ? " is-open" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="ask-title"
      tabIndex={-1}
      inert={!open}
    >
      <div className="side-head">
        <h2 id="ask-title" className="display side-title">Ask this file</h2>
        <button type="button" className="pill pill-quiet" onClick={onClose}>
          Close
        </button>
      </div>

      <p className="side-note">
        Answers come from the computed numbers for this file (a short summary is sent to Google Gemini, never the rows).
        AI explains; it doesn&apos;t change the ranking.
      </p>

      <div className="ask-log" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && (
          <div className="ask-starters">
            {starters.map(q => (
              <button key={q} type="button" className="ask-starter" onClick={() => void send(q)} disabled={pending}>
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className="ask-q">
              <span className="ask-who">You</span>
              {m.text}
            </p>
          ) : m.status === "busy" ? (
            <p key={i} className="ask-muted">AI is busy right now — try again in a moment.</p>
          ) : m.status === "hidden" ? (
            <p key={i} className="ask-muted">This answer used wording we don&apos;t use here, so it isn&apos;t shown. Try asking another way.</p>
          ) : (
            <div key={i} className="ask-a">
              <AnswerText text={m.text} />
              {m.status === "warn" && (
                <p className="ask-warn">Some numbers here aren&apos;t in the computed facts — check them.</p>
              )}
            </div>
          ),
        )}

        {pending && <p className="ask-muted">AI is reading the numbers…</p>}
        <div ref={logEnd} />
      </div>

      <form className="ask-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="ask-input">Your question</label>
        <input
          id="ask-input"
          className="ask-input"
          type="text"
          maxLength={QUESTION_MAX}
          placeholder="Ask about this file"
          value={draft}
          onChange={e => setDraft(e.target.value)}
        />
        <button type="submit" className="pill pill-primary" disabled={!trimmed || pending}>
          Send
        </button>
      </form>
      {draft.length > QUESTION_MAX - 80 && <p className="ask-count">{draft.length}/{QUESTION_MAX}</p>}
    </aside>
  );
}

/** Splits an answer into a lead sentence and a numbered list, when the AI answered with one
 * ("1. Parks: 94 2. Taxi & Limousine: 50", on one line or several). */
export function splitAnswer(text: string): {lead: string; items: string[]} {
  const hasList = /(^|\s)1\.\s/.test(text) && /\s2\.\s/.test(text);
  if (!hasList) return {lead: text.trim(), items: []};
  const lines = text.replace(/\s+(?=\d{1,2}\.\s)/g, "\n").split("\n").map(line => line.trim()).filter(Boolean);
  const lead: string[] = [];
  const items: string[] = [];
  for (const line of lines) {
    const match = line.match(/^\d{1,2}\.\s+(.*)$/);
    if (match) items.push(match[1]!);
    else if (items.length === 0) lead.push(line);
    else items[items.length - 1] += ` ${line}`;
  }
  return {lead: lead.join(" "), items};
}

function AnswerText({text}: {text: string}) {
  const {lead, items} = splitAnswer(text);
  return (
    <>
      <p className="ask-text">
        <span className="ai-mark">AI</span>
        {lead}
      </p>
      {items.length > 0 && (
        <ol className="ask-list">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      )}
    </>
  );
}
