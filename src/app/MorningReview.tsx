import {useMemo, useRef, useState} from "react";
import type {Request, Summary} from "../contract";
import {IslandStage} from "./IslandStage";
import type {IslandHandle, LotHover, LotSizeMode} from "./islandTypes";
import {LotHoverCard} from "./LotHoverCard";
import {buildMorningView, fmt, formatDay, titleCase} from "./morning";

type SizeMode = LotSizeMode;

const SIZE_MODES: {mode: SizeMode; label: string}[] = [
  {mode: "count", label: "Count"},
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

interface Props {
  summary: Summary;
  requests: Request[];
  onNotReady: (message: string) => void;
}

export function MorningReview({summary, requests, onNotReady}: Props) {
  const view = useMemo(() => buildMorningView(summary, requests), [summary, requests]);
  const [borough, setBorough] = useState<string | null>(null);
  const [size, setSize] = useState<SizeMode>("per100k");
  const [railOpen, setRailOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState<LotHover | null>(null);
  const islands = useRef<IslandHandle>(null);
  const asOf = formatDay(summary.source.asOf);

  return (
    <main className={railOpen ? "morning" : "morning is-folded"}>
      <div className="masthead">
        <h1 className="display masthead-title">City 311 Islands</h1>
        <div className="masthead-meta">
          <span className="app-source">
            {fmt.format(summary.source.rowsRead)} rows · as of {asOf} · {summary.source.name}
          </span>
          <button type="button" className="pill pill-quiet" onClick={() => onNotReady("Opening your own CSV comes with the load screen (A-5.2).")}>
            Open CSV
          </button>
        </div>

        <nav className="borough-pills" aria-label="Borough">
          <button type="button" className="pill pill-chip" aria-pressed={borough === null} onClick={() => setBorough(null)}>
            All 5
          </button>
          {summary.boroughs.map(b => (
            <button
              key={b.name}
              type="button"
              className="pill pill-chip"
              aria-pressed={borough === b.name}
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
        paused={paused}
        railOpen={railOpen}
        onHoverLot={setHover}
        onSelectLot={cell => onNotReady(`The proof drawer for ${cell.agency} in ${titleCase(cell.borough)} comes next (A-5.4).`)}
        onSelectBorough={setBorough}
      />
      <LotHoverCard hover={hover} summary={summary} requests={requests} />

      {view && !railOpen && (
        <button type="button" className="soft-card rail-folded" aria-expanded="false" aria-controls="story-rail" onClick={() => setRailOpen(true)}>
          <span className="rail-kicker">Look here first</span>
          <span className="display rail-folded-title">
            {view.agencyName} · {fmt.format(view.open)} waiting
          </span>
          <span className="rail-folded-go" aria-hidden="true">←</span>
        </button>
      )}

      {view ? (
        <aside id="story-rail" className="soft-card story-rail" aria-label="Look here first" hidden={!railOpen}>
          <button type="button" className="ring-btn rail-fold" aria-label="Fold this panel to see the whole island" aria-expanded="true" onClick={() => setRailOpen(false)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
          </button>
          <div className="rail-head">
            <span className="rail-kicker">Look here first · {asOf}</span>
            <h2 className="display rail-title">{view.agencyName}</h2>
            <div className="rail-figure">
              <span className="display rail-number">{fmt.format(view.open)}</span>
              <span>
                requests with no closed date
                {view.minAgeDays !== null && view.maxAgeDays !== null && (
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
            <button type="button" className="pill pill-primary" onClick={() => onNotReady("The proof drawer with these rows is the next piece (A-5.4).")}>
              See the {fmt.format(view.open)} requests →
            </button>
            <button type="button" className="pill pill-outline" onClick={() => onNotReady("The handoff note comes with A-5.5.")}>
              Write handoff note
            </button>
          </div>
          {summary.limits.length > 0 && <p className="rail-limits">{summary.limits[0]} {summary.limits[summary.limits.length - 1]}</p>}
        </aside>
      ) : (
        <aside className="soft-card story-rail" aria-label="Look here first">
          <h2 className="display rail-h2">Nothing stands out</h2>
          <p>No department has requests waiting without a closed date in this file.</p>
        </aside>
      )}

      <div className="map-controls" role="group" aria-label="Island view">
        <button type="button" className="ring-btn" aria-label="Zoom in" onClick={() => islands.current?.zoomBy(1.35)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" /></svg>
        </button>
        <button type="button" className="ring-btn" aria-label="Zoom out" onClick={() => islands.current?.zoomBy(1 / 1.35)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12" /></svg>
        </button>
        <button type="button" className="ring-btn" aria-label="Fit all islands" onClick={() => islands.current?.fitAll()}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
        </button>
        <button type="button" className="ring-btn" aria-label={paused ? "Play motion" : "Pause motion"} aria-pressed={paused} onClick={() => setPaused(p => !p)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={paused ? "M5 3l8 5-8 5z" : "M5 3v10M11 3v10"} /></svg>
        </button>
      </div>

      <div className="soft-card legend-card">
        <div className="legend-top">
          <span className="legend-label">Lot size</span>
          <div className="seg-pill" role="group" aria-label="Lot size">
            {SIZE_MODES.map(m => (
              <button key={m.mode} type="button" aria-pressed={size === m.mode} onClick={() => setSize(m.mode)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="health-scale" aria-hidden="true">
          <span style={{background: "var(--health-5)"}} />
          <span style={{background: "var(--health-4)"}} />
          <span style={{background: "var(--health-3)"}} />
          <span style={{background: "var(--health-2)"}} />
          <span style={{background: "var(--health-1)"}} />
        </div>
        <div className="legend-ends">
          <span>Caught up</span>
          <span>Wilting lot = escalate first</span>
        </div>
      </div>
    </main>
  );
}
