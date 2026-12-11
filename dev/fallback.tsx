// Dev-only harness for verifying IslandFallback + hasWebGL() inside the Morning Review shell.
// Not included in vite.config.ts build inputs.
import {StrictMode, useCallback, useEffect, useMemo, useState} from "react";
import {createRoot} from "react-dom/client";
import "../src/design/tokens.css";
import "../src/app/app.css";
import {loadSample, type Loaded} from "../src/data/load";
import {Dock} from "../src/app/Dock";
import {IslandFallback} from "../src/app/IslandFallback";
import {buildMorningView, fmt, formatDay, titleCase, trustIssueCount} from "../src/app/morning";
import {Toast} from "../src/app/Toast";
import {hasWebGL} from "../src/app/webgl";
import type {LotSizeMode} from "../src/app/islandTypes";

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

const SIZE_MODES: {mode: LotSizeMode; label: string}[] = [
  {mode: "count", label: "Count"},
  {mode: "per100k", label: "Per 100k"},
  {mode: "noPolice", label: "No police"},
];

function FallbackHarness() {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borough, setBorough] = useState<string | null>(null);
  const [size, setSize] = useState<LotSizeMode>("per100k");
  const [railOpen, setRailOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const webglActive = useMemo(() => hasWebGL(), []);

  useEffect(() => {
    loadSample().then(setData).catch((err: unknown) => setError(String(err)));
  }, []);

  if (error) return <main className="app-status" role="alert">{error}</main>;
  if (!data) return <main className="app-status" role="status">Reading the request sample…</main>;

  const {summary, requests} = data;
  const view = buildMorningView(summary, requests);
  const asOf = formatDay(summary.source.asOf);

  return (
    <div className="app" data-webgl={String(webglActive)}>
      <main className={railOpen ? "morning" : "morning is-folded"}>
        <div className="masthead">
          <h1 className="display masthead-title">City 311 Islands</h1>
          <div className="masthead-meta">
            <span className="app-source">
              {fmt.format(summary.source.rowsRead)} rows · as of {asOf} · {summary.source.name}
            </span>
            <button type="button" className="pill pill-quiet" onClick={() => setToast("Dev harness: hasWebGL() = " + webglActive)}>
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

        <IslandFallback
          summary={summary}
          borough={borough}
          onSelectLot={cell => setToast(`Selected ${cell.agency} in ${titleCase(cell.borough)} (${cell.open} open / ${cell.total} total)`)}
        />

        {view && !railOpen && (
          <button type="button" className="soft-card rail-folded" aria-expanded="false" aria-controls="story-rail" onClick={() => setRailOpen(true)}>
            <span className="rail-kicker">Look here first</span>
            <span className="display rail-folded-title">
              {view.agencyName} · {fmt.format(view.open)} waiting
            </span>
            <span className="rail-folded-go" aria-hidden="true">←</span>
          </button>
        )}

        {view && (
          <aside id="story-rail" className="soft-card story-rail" aria-label="Look here first" hidden={!railOpen}>
            <button type="button" className="ring-btn rail-fold" aria-label="Fold this panel" aria-expanded="true" onClick={() => setRailOpen(false)}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
            </button>
            <div className="rail-head">
              <span className="rail-kicker">Look here first · {asOf}</span>
              <h2 className="display rail-title">{view.agencyName}</h2>
              <div className="rail-figure">
                <span className="display rail-number">{fmt.format(view.open)}</span>
                <span>requests with no closed date</span>
              </div>
            </div>
            <div className="share">
              <div className="hatch-track" role="img" aria-label={`${Math.round(view.openShare * 100)}% still open`}>
                <div className="hatch-fill" style={{width: `${view.openShare * 100}%`}} />
              </div>
              <div className="share-legend">
                <span>{Math.round(view.openShare * 100)}% of {view.agencyName} requests</span>
                <span>{fmt.format(view.total)} in total</span>
              </div>
            </div>
            <div className="rail-actions">
              <button type="button" className="pill pill-primary" onClick={() => setToast("Proof drawer check")}>
                See the {fmt.format(view.open)} requests →
              </button>
              <button type="button" className="pill pill-outline" onClick={() => setToast("Handoff check")}>
                Write handoff note
              </button>
            </div>
            {summary.limits.length > 0 && <p className="rail-limits">{summary.limits[0]} {summary.limits[summary.limits.length - 1]}</p>}
          </aside>
        )}

        <div className="map-controls" role="group" aria-label="Island view">
          <button type="button" className="ring-btn" aria-label="Zoom in" onClick={() => {}}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" /></svg></button>
          <button type="button" className="ring-btn" aria-label="Zoom out" onClick={() => {}}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12" /></svg></button>
          <button type="button" className="ring-btn" aria-label="Fit all islands" onClick={() => {}}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg></button>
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
      <Dock view="morning" onChange={() => {}} dataCheckCount={trustIssueCount(summary)} />
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FallbackHarness />
  </StrictMode>,
);
