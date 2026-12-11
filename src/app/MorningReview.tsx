import {useCallback, useEffect, useMemo, useRef, useState, type DragEvent} from "react";
import type {Request, Summary} from "../contract";
import {buildFacts, factsKey} from "../ai/facts";
import {useAiReview, type ReviewState} from "../ai/useAiReview";
import {verifySecondOpinion, type SecondOpinionView} from "../ai/review";
import {AskPanel} from "./AskPanel";
import {HandoffPanel} from "./HandoffPanel";
import "./askPanel.css";
import {IslandStage} from "./IslandStage";
import type {IslandHandle, LotHover, LotSizeMode} from "./islandTypes";
import {LotHoverCard} from "./LotHoverCard";
import {ProofSlot} from "./ProofCard";
import {lotProof, lookFirstProof, type ProofFilter} from "./proof";
import {
  buildMorningView,
  computeRightInset,
  fmt,
  formatDay,
  INTRO_FALLBACK_MS,
  INTRO_READY_DELAY_MS,
  type IntroPhase,
  type PanelMode,
  primaryWhyLine,
  titleCase,
} from "./morning";

type SizeMode = LotSizeMode;

const SIZE_MODES: {mode: SizeMode; label: string}[] = [
  {mode: "count", label: "Requests"},
  {mode: "per100k", label: "Per 100k"},
  {mode: "noPolice", label: "No police"},
];

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

/** Run the staged island-first opening once per page load, not when returning from another dock tab. */
let introPlayedOnLoad = false;

/** The AI second opinion under the rule's pick. The rule's pick stays the headline. */
function SecondOpinion({review, opinion}: {review: ReviewState; opinion: SecondOpinionView | null}) {
  if (review.status === "loading") return <p className="ai-line">AI is reading the numbers…</p>;
  if (review.status === "unavailable") return <p className="ai-line">AI unavailable · rules only</p>;
  if (!opinion) return null;
  return (
    <div className="ai-opinion">
      <p className="ai-line">
        <span className="ai-mark">AI</span>{" "}
        second opinion · {opinion.agrees ? "agrees" : `would look at ${opinion.pickName} first`}
      </p>
      {opinion.reasons.length > 0 && (
        <ul className="ai-reasons">
          {opinion.reasons.map(reason => (
            <li key={reason} className="ai-reason">{reason}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function readReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

interface Props {
  summary: Summary;
  requests: Request[];
  onNotReady: (message: string) => void;
  loadOpen: boolean;
  onOpenLoad: () => void;
  /** A file is being read: pause the island render loop so the parser gets the CPU. */
  busy?: boolean;
  onDropFile: (file: File) => void;
  /** Opens All Requests filtered to these rows (the card's "Open all" link). */
  onOpenProof: (proof: ProofFilter) => void;
}

function carriesFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

export function MorningReview({summary, requests, onNotReady, loadOpen, onOpenLoad, onDropFile, onOpenProof, busy = false}: Props) {
  const view = useMemo(() => buildMorningView(summary, requests), [summary, requests]);
  const [proof, setProof] = useState<ProofFilter | null>(null);
  const [borough, setBorough] = useState<string | null>(null);
  const [size, setSize] = useState<SizeMode>("per100k");
  const [panel, setPanel] = useState<PanelMode>("card");
  /** Shows a proof card in the right-hand spot; a new one slides in over the old one. */
  const showProof = useCallback((next: ProofFilter) => {
    setPanel("card");
    setProof(next);
  }, []);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState<LotHover | null>(null);
  const [legendHover, setLegendHover] = useState(false);
  const [legendFocus, setLegendFocus] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [askOpen, setAskOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  // AI helpers: one cached review per file and Data Check setting; the facts are built from the summary only.
  const facts = useMemo(() => buildFacts(summary), [summary]);
  // The Ask chat is per file (source), not per Data Check switch.
  const sourceKey = `${summary.source.name}|${summary.source.rowsRead}|${summary.source.asOf}`;
  const aiKey = factsKey(summary);
  const review = useAiReview(aiKey, facts);
  const opinion = review.status === "ready" ? verifySecondOpinion(review.reply, summary, facts) : null;

  // One side panel at a time; the Load panel (owned by App) takes over the right side, so close ours when it opens.
  function openSide(which: "ask" | "handoff") {
    opener.current = document.activeElement as HTMLElement | null;
    setAskOpen(which === "ask");
    setHandoffOpen(which === "handoff");
  }

  function closeSide(which: "ask" | "handoff") {
    if (which === "ask") setAskOpen(false);
    else setHandoffOpen(false);
    opener.current?.focus();
  }

  useEffect(() => {
    if (loadOpen) {
      setAskOpen(false);
      setHandoffOpen(false);
    }
  }, [loadOpen]);

  const [phase, setPhase] = useState<IntroPhase>(() => {
    if (readReducedMotion() || introPlayedOnLoad) {
      introPlayedOnLoad = true;
      return "ready";
    }
    return "islands";
  });

  const islands = useRef<IslandHandle>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        introPlayedOnLoad = true;
        setPhase("ready");
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleIntroDone = useCallback(() => {
    if (phaseRef.current !== "islands") return;
    introPlayedOnLoad = true;
    setPhase(readReducedMotion() ? "ready" : "story");
  }, []);

  useEffect(() => {
    if (reducedMotion || phase === "ready") {
      introPlayedOnLoad = true;
      if (phase !== "ready") setPhase("ready");
      return;
    }

    if (phase === "islands") {
      const fallback = window.setTimeout(() => {
        introPlayedOnLoad = true;
        setPhase("story");
      }, INTRO_FALLBACK_MS);
      return () => window.clearTimeout(fallback);
    }

    if (phase === "story") {
      introPlayedOnLoad = true;
      const readyTimer = window.setTimeout(() => {
        setPhase("ready");
      }, INTRO_READY_DELAY_MS);
      return () => window.clearTimeout(readyTimer);
    }
  }, [phase, reducedMotion]);

  // Once the page is ready, the camera settles on the Look here first lot (each time the page opens).
  const focusedOnOpen = useRef(false);
  useEffect(() => {
    if (phase !== "ready" || focusedOnOpen.current) return;
    const timer = window.setTimeout(() => {
      focusedOnOpen.current = true;
      islands.current?.focusLookFirst();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const asOf = formatDay(summary.source.asOf);
  const rightInset = computeRightInset(phase, panel);
  const railOpen = phase !== "islands" && panel !== "folded";
  const panelHidden = phase === "islands" || panel === "folded";
  const legendOpen = legendHover || legendFocus;
  const chromeHidden = phase !== "ready";

  const rootClasses = [
    "morning",
    `phase-${phase}`,
    panel === "folded" ? "is-folded" : panel === "rail" ? "is-rail-open" : "is-card-open",
  ].join(" ");

  return (
    <main
      className={rootClasses}
      onDragEnter={event => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        onOpenLoad();
      }}
      onDragOver={event => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
      }}
      onDrop={event => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) onDropFile(file);
      }}
    >
      <div className="masthead">
        <h1 className="display masthead-title">Lookout</h1>
        <div className="masthead-meta" aria-hidden={chromeHidden || undefined}>
          <span className="app-source">
            {fmt.format(summary.source.rowsRead)} rows · as of {asOf} · {summary.source.name}
          </span>
        </div>

        <nav className="borough-pills" aria-label="Borough" aria-hidden={chromeHidden || undefined}>
          <button
            type="button"
            className="pill pill-chip"
            aria-pressed={borough === null}
            tabIndex={chromeHidden ? -1 : undefined}
            onClick={() => setBorough(null)}
          >
            All 5
          </button>
          {summary.boroughs.map(b => (
            <button
              key={b.name}
              type="button"
              className="pill pill-chip"
              aria-pressed={borough === b.name}
              tabIndex={chromeHidden ? -1 : undefined}
              onClick={() => setBorough(b.name)}
            >
              <span className="dot" style={{background: BOROUGH_COLOR[b.name] ?? "var(--field)"}} aria-hidden="true" />
              {titleCase(b.name)}
            </button>
          ))}
        </nav>
      </div>

      <IslandStage
        ref={islands}
        summary={summary}
        sizeMode={size}
        borough={borough}
        paused={paused || busy}
        railOpen={railOpen}
        rightInset={rightInset}
        onIntroDone={handleIntroDone}
        onHoverLot={setHover}
        onSelectLot={cell => showProof(lotProof(summary, cell))}
        onSelectBorough={setBorough}
      />
      <LotHoverCard hover={hover} summary={summary} requests={requests} />

      {view && phase !== "islands" && panel === "folded" && (
        <button
          type="button"
          className="soft-card rail-folded"
          aria-expanded="false"
          aria-controls="story-rail"
          onClick={() => setPanel("card")}
        >
          <span className="rail-folded-text">
            <span className="rail-kicker">Look here first · {asOf}</span>
            <span className="rail-folded-line">
              <span className="display rail-folded-title">{view.agencyName}</span>
              <span className="rail-folded-num">{fmt.format(view.open)}</span>
              <span className="rail-folded-unit">waiting</span>
            </span>
            <span className="hatch-track rail-folded-bar" aria-hidden="true">
              <span className="hatch-fill" style={{width: `${view.openShare * 100}%`}} />
            </span>
          </span>
          <span className="ring-btn rail-folded-go" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" /></svg>
          </span>
        </button>
      )}

      {proof && (
        <ProofSlot
          proof={proof}
          requests={requests}
          asOf={summary.source.asOf}
          onClose={() => setProof(null)}
          onOpenAll={onOpenProof}
          onNotReady={onNotReady}
        />
      )}

      {view ? (
        <aside
          id="story-rail"
          className={`soft-card story-rail ${panel === "rail" ? "is-rail" : "is-card"}`}
          aria-label="Look here first"
          hidden={panelHidden || proof !== null}
        >
          <div className="rail-top-bar">
            <span className="rail-kicker">Look here first · {asOf}</span>
            <div className="rail-top-actions">
              {panel === "rail" && (
                <button
                  type="button"
                  className="pill pill-quiet rail-less"
                  aria-expanded="true"
                  aria-controls="story-rail"
                  aria-label="Collapse to compact summary card"
                  onClick={() => setPanel("card")}
                >
                  Less
                </button>
              )}
              <button
                type="button"
                className="ring-btn rail-fold"
                aria-label="Fold this panel to see the whole island"
                aria-expanded="true"
                aria-controls="story-rail"
                onClick={() => setPanel("folded")}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
              </button>
            </div>
          </div>

          <div className="rail-head">
            <h2 className="display rail-title">{view.agencyName}</h2>
            <div className="rail-figure">
              <span className="display rail-number">{fmt.format(view.open)}</span>
              <span>
                requests with no closed date
                {panel === "rail" && view.minAgeDays !== null && view.maxAgeDays !== null && (
                  <>, open <span className="nowrap">{view.minAgeDays}–{view.maxAgeDays} days</span></>
                )}
              </span>
            </div>
          </div>

          <div className="share">
            <div className="hatch-track" role="img" aria-label={`${Math.round(view.openShare * 100)}% of ${view.agencyName} requests still open`}>
              <div className="hatch-fill" style={{width: `${view.openShare * 100}%`}} />
            </div>
            <div className="share-legend">
              <span>{Math.round(view.openShare * 100)}% of {view.agencyName} requests</span>
              <span>{fmt.format(view.total)} in total</span>
            </div>
          </div>

          <div className={`ai-slot${review.status === "loading" ? "" : " is-settled"}`}>
            <SecondOpinion review={review} opinion={opinion} />
          </div>

          {panel === "card" ? (
            <>
              <p className="card-why">{primaryWhyLine(view)}</p>
              <div className="rail-actions">
                <button
                  type="button"
                  className="pill pill-primary"
                  onClick={() => { const next = lookFirstProof(summary); if (next) showProof(next); }}
                >
                  See the {fmt.format(view.open)} requests →
                </button>
                <button
                  type="button"
                  className="pill pill-quiet rail-more"
                  aria-expanded="false"
                  aria-controls="story-rail"
                  onClick={() => setPanel("rail")}
                >
                  More
                </button>
              </div>
            </>
          ) : (
            <>
              <section className="rail-section">
                <h3 className="display rail-h2">Why {view.agencyName} first</h3>
                <ol className="reasons">
                  {view.runnerUp && (
                    <li>
                      <span className="ring-num" aria-hidden="true">1</span>
                      <span>Most waiting in the file. Next is {view.runnerUp.name} with {fmt.format(view.runnerUp.open)}.</span>
                    </li>
                  )}
                  {view.topProblems.length > 0 && (
                    <li>
                      <span className="ring-num" aria-hidden="true">2</span>
                      <span>
                        Most common: {view.topProblems.map(p => `${p.label} (${fmt.format(p.count)})`).join(", ")}.
                        {view.topBorough && <> {fmt.format(view.topBorough.count)} of the {fmt.format(view.open)} are in {titleCase(view.topBorough.label)}.</>}
                      </span>
                    </li>
                  )}
                  {view.highestShare && (
                    <li>
                      <span className="ring-num" aria-hidden="true">3</span>
                      <span>
                        {view.highestShare.name} leaves more open ({Math.round(view.highestShare.openShare * 100)}%) but has only{" "}
                        {fmt.format(view.highestShare.total)} requests.
                      </span>
                    </li>
                  )}
                </ol>
              </section>

              {view.nextInLine.length > 0 && (
                <section className="rail-section">
                  <h3 className="display rail-h2">Next in line</h3>
                  <div className="next-list">
                    {view.nextInLine.map(a => (
                      <div className="next-row" key={a.code}>
                        <span>{a.name}</span>
                        <span className="mini-track" aria-hidden="true">
                          <span className="mini-fill" style={{width: `${(a.open / view.open) * 100}%`}} />
                        </span>
                        <b className="num">{fmt.format(a.open)}</b>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="rail-actions">
                <button
                  type="button"
                  className="pill pill-primary"
                  onClick={() => { const next = lookFirstProof(summary); if (next) showProof(next); }}
                >
                  See the {fmt.format(view.open)} requests →
                </button>
                <button
                  type="button"
                  className="pill pill-outline"
                  aria-haspopup="dialog"
                  aria-controls="handoff-panel"
                  aria-expanded={handoffOpen}
                  onClick={() => openSide("handoff")}
                >
                  Write handoff note
                </button>
              </div>
              {summary.limits.length > 0 && (
                <p className="rail-limits">{summary.limits[0]} {summary.limits[summary.limits.length - 1]}</p>
              )}
            </>
          )}
        </aside>
      ) : (
        <aside id="story-rail" className="soft-card story-rail is-card" aria-label="Look here first" hidden={phase === "islands"}>
          <h2 className="display rail-h2">Nothing stands out</h2>
          <p className="card-why">No department has requests waiting without a closed date in this file.</p>
        </aside>
      )}

      <div className="map-controls" role="group" aria-label="Island view" aria-hidden={chromeHidden || undefined}>
        <button
          type="button"
          className="ring-btn"
          aria-label="Zoom in"
          tabIndex={chromeHidden ? -1 : undefined}
          onClick={() => islands.current?.zoomBy(1.35)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" /></svg>
        </button>
        <button
          type="button"
          className="ring-btn"
          aria-label="Zoom out"
          tabIndex={chromeHidden ? -1 : undefined}
          onClick={() => islands.current?.zoomBy(1 / 1.35)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12" /></svg>
        </button>
        <button
          type="button"
          className="ring-btn"
          aria-label="Fit all islands"
          tabIndex={chromeHidden ? -1 : undefined}
          onClick={() => islands.current?.fitAll()}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
        </button>
        <button
          type="button"
          className="ring-btn"
          aria-label={paused ? "Play motion" : "Pause motion"}
          aria-pressed={paused}
          tabIndex={chromeHidden ? -1 : undefined}
          onClick={() => setPaused(p => !p)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={paused ? "M5 3l8 5-8 5z" : "M5 3v10M11 3v10"} /></svg>
        </button>
      </div>

      <div
        className={`legend-wrap${legendOpen ? " is-open" : ""}`}
        aria-hidden={chromeHidden || undefined}
        onMouseEnter={() => setLegendHover(true)}
        onMouseLeave={() => setLegendHover(false)}
        onFocus={() => setLegendFocus(true)}
        onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setLegendFocus(false);
          }
        }}
        onKeyDown={e => {
          if (e.key === "Escape") {
            setLegendHover(false);
            setLegendFocus(false);
            (document.activeElement as HTMLElement | null)?.blur();
          }
        }}
      >
        <button
          type="button"
          className="soft-card legend-pill"
          aria-expanded={legendOpen}
          aria-controls="legend-size-tray"
          tabIndex={chromeHidden ? -1 : undefined}
          aria-label={`Backlog health scale from Caught up to Escalate first. Island size: ${SIZE_MODES.find(m => m.mode === size)?.label}`}
          onClick={() => setLegendFocus(true)}
        >
          <span>Caught up</span>
          <span className="health-scale" aria-hidden="true">
            <span style={{background: "var(--health-5)"}} />
            <span style={{background: "var(--health-4)"}} />
            <span style={{background: "var(--health-3)"}} />
            <span style={{background: "var(--health-2)"}} />
            <span style={{background: "var(--health-1)"}} />
          </span>
          <span>Escalate first</span>
        </button>

        <div id="legend-size-tray" className="legend-tray-wrap">
          <div className="soft-card legend-tray" role="group" aria-label="Island size">
            <span className="legend-label">Island size</span>
            <div className="seg-pill">
              {SIZE_MODES.map(m => (
                <button
                  key={m.mode}
                  type="button"
                  aria-pressed={size === m.mode}
                  tabIndex={chromeHidden ? -1 : undefined}
                  onClick={() => setSize(m.mode)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="tool-dock" aria-hidden={chromeHidden || undefined}>
        <button
          type="button"
          className="dock-item tool-item ask-btn"
          aria-haspopup="dialog"
          aria-controls="ask-panel"
          aria-expanded={askOpen}
          tabIndex={chromeHidden || askOpen ? -1 : undefined}
          onClick={() => openSide("ask")}
        >
          <svg className="tool-spark" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z" />
            <path d="M19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
          </svg>
          Ask AI
        </button>
        <button
          type="button"
          className="dock-item tool-item open-csv-btn"
          aria-haspopup="dialog"
          aria-controls="load-panel"
          aria-expanded={loadOpen}
          tabIndex={chromeHidden || loadOpen ? -1 : undefined}
          onClick={onOpenLoad}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
            <path d="M14 3v6h6M12 18v-7M9 14l3-3 3 3" />
          </svg>
          Open CSV
        </button>
      </div>

      <AskPanel
        key={sourceKey}
        sourceKey={sourceKey}
        open={askOpen}
        facts={facts}
        pickName={view ? view.agencyName : null}
        onClose={() => closeSide("ask")}
      />
      <HandoffPanel
        open={handoffOpen}
        summary={summary}
        requests={requests}
        facts={facts}
        aiKey={aiKey}
        onClose={() => closeSide("handoff")}
      />
    </main>
  );
}
