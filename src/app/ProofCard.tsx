// The proof card on Morning Review: lists the exact rows behind a number.
// A new proof slides the old card up and out while the new one comes in from the bottom.
import {useEffect, useMemo, useRef, useState} from "react";
import type {Request} from "../contract";
import {fmt} from "./morning";
import {daysOpen, shortDay} from "./requestsView";
import type {ProofFilter} from "./proof";
import "./proofCard.css";

/** Matches the CSS transition length in proofCard.css. */
export const PROOF_MOTION_MS = 450;

interface Props {
  proof: ProofFilter;
  requests: Request[];
  asOf: string;
  onClose: () => void;
  onOpenAll: (proof: ProofFilter) => void;
  onNotReady: (message: string) => void;
}

interface Card {
  key: number;
  proof: ProofFilter;
  leaving: boolean;
}

export function ProofSlot({proof, requests, asOf, onClose, onOpenAll, onNotReady}: Props) {
  const [cards, setCards] = useState<Card[]>(() => [{key: 0, proof, leaving: false}]);
  const shownRef = useRef(proof);
  const nextKey = useRef(1);
  const timer = useRef<number | undefined>(undefined);

  // Each new proof: the card on screen starts leaving, any card already leaving is dropped at once
  // (so rapid clicks never stack), and the new card enters.
  useEffect(() => {
    if (proof === shownRef.current) return;
    shownRef.current = proof;
    const key = nextKey.current++;
    setCards(prev => [...prev.filter(c => !c.leaving).map(c => ({...c, leaving: true})), {key, proof, leaving: false}]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCards(prev => prev.filter(c => !c.leaving));
    }, PROOF_MOTION_MS + 30);
  }, [proof]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const byId = useMemo(() => new Map(requests.map(row => [row.id, row])), [requests]);

  return (
    <div className="proof-slot">
      {cards.map(card => (
        <ProofCardView
          key={card.key}
          proof={card.proof}
          leaving={card.leaving}
          rows={rowsFor(card.proof.ids, byId)}
          asOf={asOf}
          onClose={onClose}
          onOpenAll={onOpenAll}
          onNotReady={onNotReady}
        />
      ))}
    </div>
  );
}

/** Rows in the order of the proof's ids, oldest request first. */
function rowsFor(ids: string[], byId: Map<string, Request>): Request[] {
  const rows: Request[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (row) rows.push(row);
  }
  return rows.sort((a, b) => (a.createdStamp ?? Infinity) - (b.createdStamp ?? Infinity));
}

interface ViewProps {
  proof: ProofFilter;
  leaving: boolean;
  rows: Request[];
  asOf: string;
  onClose: () => void;
  onOpenAll: (proof: ProofFilter) => void;
  onNotReady: (message: string) => void;
}

function ProofCardView({proof, leaving, rows, asOf, onClose, onOpenAll, onNotReady}: ViewProps) {
  // Days waiting, longest first (rows are oldest first).
  const ages = rows.map(row => daysOpen(row, asOf)).filter((age): age is number => age !== null);

  async function copyIds() {
    try {
      await navigator.clipboard.writeText(proof.ids.join("\n"));
      onNotReady(`Copied ${fmt.format(proof.ids.length)} request IDs`);
    } catch {
      onNotReady("Copy did not work in this browser. Select the IDs and copy them by hand.");
    }
  }

  return (
    <section
      className={`soft-card proof-card ${leaving ? "is-leaving" : "is-entering"}`}
      aria-label={proof.title}
      aria-hidden={leaving || undefined}
      inert={leaving}
    >
      <div className="proof-top">
        <span className="rail-kicker">Proof · {proof.source}</span>
        <button
          type="button"
          className="ring-btn proof-close"
          aria-label="Close proof and show Look here first"
          onClick={onClose}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" /></svg>
        </button>
      </div>
      <h2 className="display proof-title">{proof.label}</h2>
      <p className="proof-figure">
        <span className="proof-number">{fmt.format(proof.ids.length)}</span>
        <span>{proof.ids.length === 1 ? "request" : "requests"} with no closed date</span>
      </p>
      {ages.length > 0 && (
        <p className="proof-stats">
          Waiting {ages[0] !== ages[ages.length - 1] ? `${fmt.format(ages[ages.length - 1]!)}–${fmt.format(ages[0]!)} days` : `${fmt.format(ages[0]!)} days`}
          {ages.length > 2 ? ` · median ${fmt.format(median(ages))}` : ""}
        </p>
      )}
      <div className="proof-actions">
        <button type="button" className="pill pill-primary" onClick={() => onOpenAll(proof)}>
          Open in All Requests →
        </button>
        <button type="button" className="pill pill-outline" onClick={copyIds} disabled={proof.ids.length === 0}>
          Copy IDs
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="proof-empty">No requests match this.</p>
      ) : (
        <>
          <p className="proof-list-head">
            <span>Longest waiting first</span>
            <span>Days</span>
          </p>
          <ol className="proof-list">
            {rows.map(row => {
              const age = daysOpen(row, asOf);
              return (
                <li key={row.id} className="proof-row">
                  <span className="proof-problem">{row.problem || "Complaint type not given"}</span>
                  <span className="proof-days">{age === null ? "–" : fmt.format(age)}</span>
                  <span className="proof-meta">
                    <span className="proof-id">#{row.id}</span>
                    {` · opened ${shortDay(row.created) || "date not given"}`}
                    {row.borough ? ` · ${titleCase(row.borough)}` : ""}
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function titleCase(value: string): string {
  return value.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
}
