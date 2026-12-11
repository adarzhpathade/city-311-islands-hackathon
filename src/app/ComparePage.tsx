import {useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode} from "react";
import {compareBoroughViews, type BoroughCompareChart} from "../data/compareCharts";
import {buildSlope, rankMove, type SlopeRow} from "./compareSlope";
import {
  BOROUGH_MODES,
  buildCloseSpeed,
  buildCompareHeader,
  buildHeatmap,
  buildViewTabs,
  type BoroughMode,
  type ViewId,
} from "./compareView";
import "./compare.css";
import {fmt, formatDay, titleCase} from "./morning";
import type {PageProps} from "./pageTypes";
import {compareProof} from "./proof";
import type {Summary} from "../contract";

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

const BOROUGH_SHORT: Record<string, string> = {"STATEN ISLAND": "Staten Is."};
const boroughLabel = (name: string) => BOROUGH_SHORT[name] ?? titleCase(name);

const VIEW_ORDER: ViewId[] = ["heat", "boroughs", "speed", "slope"];

const pct = (share: number) => `${Math.round(share * 100)}%`;

/** Bezier from a left row to a right row, in a 0..100 × slots box (stretched to fit). */
function slopePath(leftSlot: number, rightSlot: number): string {
  const y1 = leftSlot + 0.5;
  const y2 = rightSlot + 0.5;
  return `M0 ${y1} C 50 ${y1}, 50 ${y2}, 100 ${y2}`;
}

function BoroughRace({chart, mode}: {chart: BoroughCompareChart; mode: BoroughMode}) {
  // Rows keep a stable DOM order (A→Z) and move with a transform, so a mode switch reads as a re-sort.
  const order = new Map(chart.bars.map((bar, index) => [bar.key, index]));
  const stable = [...chart.bars].sort((a, b) => a.key.localeCompare(b.key));
  const unit = BOROUGH_MODES.find(m => m.mode === mode)?.unit ?? "";
  return (
    <ol className="race" style={{"--rows": chart.bars.length} as CSSProperties} aria-label="Boroughs ranked">
      {stable.map(bar => {
        const index = order.get(bar.key) ?? 0;
        const color = BOROUGH_COLOR[bar.key] ?? "var(--ink-2)";
        return (
          <li
            key={bar.key}
            className={`race-row${index === 0 ? " is-leader" : ""}`}
            style={{"--i": index, "--c": color} as CSSProperties}
            aria-label={`${index + 1}. ${bar.label}: ${bar.formattedValue} ${unit}`}
          >
            <span className="race-rank">{index + 1}</span>
            <span className="race-name">{bar.label}</span>
            <span className="race-track" aria-hidden="true">
              <span className="race-fill" style={{transform: `scaleX(${bar.ratio})`}} />
            </span>
            <span className="display race-number">{bar.formattedValue}</span>
          </li>
        );
      })}
    </ol>
  );
}

function SlopeLabel({
  row,
  side,
  active,
  lookFirst,
  onHover,
  onSelect,
}: {
  row: SlopeRow;
  side: "left" | "right";
  active: string | null;
  lookFirst: string | null;
  onHover: (code: string | null) => void;
  onSelect: (code: string) => void;
}) {
  const slot = side === "left" ? row.countRank - 1 : row.rightSlot;
  const move = rankMove(row);
  const state = [
    row.code === lookFirst ? "is-look" : "",
    active && active !== row.code ? "is-dim" : "",
    active === row.code ? "is-active" : "",
    side === "right" && row.shareRank === null ? "is-unranked" : "",
  ].join(" ");
  const value = side === "left" ? fmt.format(row.open) : pct(row.openShare);
  const detail =
    side === "left"
      ? `of ${fmt.format(row.total)}`
      : row.shareRank === null
        ? `${fmt.format(row.open)} of ${fmt.format(row.total)}`
        : move === 0
          ? "same"
          : move !== null && move > 0
            ? `▲${move}`
            : `▼${Math.abs(move ?? 0)}`;
  return (
    <li className={`slope-label is-${side} ${state}`} style={{"--slot": slot} as CSSProperties}>
      <button
        type="button"
        onMouseEnter={() => onHover(row.code)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(row.code)}
        onBlur={() => onHover(null)}
        onClick={() => onSelect(row.code)}
        aria-label={
          side === "left"
            ? `${row.name}: ${row.open} of ${row.total} with no closed date, rank ${row.countRank} by count`
            : `${row.name}: ${pct(row.openShare)} with no closed date${row.shareRank ? `, rank ${row.shareRank} by share` : ", fewer requests than the share minimum"}`
        }
      >
        <span className="slope-rank">{side === "left" ? row.countRank : (row.shareRank ?? "–")}</span>
        <span className="slope-name">{row.name}</span>
        <span className="slope-value">
          <span className="display">{value}</span>
          <span className="slope-detail">{detail}</span>
        </span>
      </button>
    </li>
  );
}

function PanelHead({index, title, children}: {index: string; title: string; children?: ReactNode}) {
  return (
    <div className="panel-head">
      <div>
        <p className="card-index">{index}</p>
        <h2 className="display panel-title">{title}</h2>
      </div>
      {children && <div className="panel-tools">{children}</div>}
    </div>
  );
}

interface ViewProps {
  summary: Summary;
  lookFirst: string | null;
  openRows: (code: string, borough?: string) => void;
}

function HeatView({summary, lookFirst, openRows}: ViewProps) {
  const heat = useMemo(() => buildHeatmap(summary), [summary]);
  const everyOpen = summary.agencies.reduce((sum, a) => sum + a.open, 0);
  return (
    <>
      <PanelHead index="B · Where it waits" title="Which desk, in which borough?">
        <span className="heat-legend" aria-hidden="true">
          fewer <span className="heat-ramp"><i /><i /><i /></span> more waiting
        </span>
      </PanelHead>
      <div className="panel-body heat-body">
        <table className="heat" style={{"--rows": heat.rows.length + 1} as CSSProperties}>
          <caption className="sr-only">Requests with no closed date, by department and borough</caption>
          <thead>
            <tr>
              <th scope="col" className="heat-corner">
                Department
              </th>
              {heat.boroughs.map(b => (
                <th key={b.name} scope="col">
                  <span className="dot" style={{background: BOROUGH_COLOR[b.name] ?? "var(--field)"}} aria-hidden="true" />
                  {boroughLabel(b.name)}
                </th>
              ))}
              <th scope="col" className="heat-total">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {heat.rows.map(row => (
              <tr key={row.code} className={row.code === lookFirst ? "is-look" : ""}>
                <th scope="row">
                  <button type="button" className="heat-name" onClick={() => openRows(row.code)}>
                    {row.name}
                  </button>
                </th>
                {row.cells.map(cell => (
                  <td key={cell.borough}>
                    {cell.open === null ? (
                      <span className="heat-none" title="No requests from this department here">
                        ·
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`heat-cell${cell.open === 0 ? " is-zero" : ""}${cell.ratio > 0.5 ? " is-hot" : ""}`}
                        style={{"--r": cell.ratio} as CSSProperties}
                        disabled={cell.open === 0}
                        onClick={() => openRows(row.code, cell.borough)}
                        aria-label={`${row.name} in ${titleCase(cell.borough)}: ${cell.open} of ${cell.total} with no closed date`}
                      >
                        <span>{cell.open}</span>
                      </button>
                    )}
                  </td>
                ))}
                <td className="heat-total">{fmt.format(row.open)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="heat-sum">
                All departments
              </th>
              {heat.boroughs.map(b => (
                <td key={b.name} className="heat-sum">
                  {fmt.format(b.open)}
                </td>
              ))}
              <td className="heat-total heat-sum">{fmt.format(everyOpen)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="panel-foot">
        Each number is requests with no closed date; a bigger circle means more. A dot means no requests from that
        department there. Click a name or number to see its rows.
        {heat.hiddenRows > 0 && ` ${heat.hiddenRows} smaller departments are not shown.`}
        {heat.noBoroughOpen > 0 && ` ${fmt.format(heat.noBoroughOpen)} with no borough are not in the grid.`}
      </p>
    </>
  );
}

function BoroughsView({summary, boroughMode, onMode}: {summary: Summary; boroughMode: BoroughMode; onMode: (m: BoroughMode) => void}) {
  const boroughs = useMemo(() => compareBoroughViews(summary.boroughs), [summary]);
  const chart = boroughs[boroughMode];
  const modeInfo = BOROUGH_MODES.find(m => m.mode === boroughMode) ?? BOROUGH_MODES[0];
  return (
    <>
      <PanelHead index="A · Boroughs, fairly" title={modeInfo.question}>
        <div className="cmp-switch" role="group" aria-label="Count boroughs by">
          {BOROUGH_MODES.map(m => (
            <button key={m.mode} type="button" aria-pressed={boroughMode === m.mode} onClick={() => onMode(m.mode)}>
              {m.label}
            </button>
          ))}
        </div>
      </PanelHead>
      <div className="panel-body race-body">
        <BoroughRace chart={chart} mode={boroughMode} />
      </div>
      <ul className="lead-list" aria-label="Who leads under each count">
        {BOROUGH_MODES.map(m => {
          const leader = boroughs[m.mode].leader;
          return (
            <li key={m.mode} className={m.mode === boroughMode ? "is-on" : ""}>
              <span>{m.lead}</span>
              <b>{leader ? leader.label : "—"}</b>
            </li>
          );
        })}
      </ul>
      <p className="panel-foot">
        Bars start at zero. Unit: {modeInfo.unit}. Population from the 2020 Census. Requests with no borough are left out.
      </p>
    </>
  );
}

function SpeedView({summary, lookFirst, openRows}: ViewProps) {
  const speed = useMemo(() => buildCloseSpeed(summary.agencies), [summary]);
  const slope = useMemo(() => buildSlope(summary.agencies), [summary]);
  return (
    <>
      <PanelHead index="C · Close speed" title="How long until it’s closed?" />
      <div className="panel-body speed-body" style={{"--rows": Math.max(speed.rows.length, 1)} as CSSProperties}>
        <ol className="speed" aria-label="Median close time by department, slowest first">
          {speed.rows.map(row => (
            <li key={row.code} className={`speed-row${row.small ? " is-small" : ""}${row.code === lookFirst ? " is-look" : ""}`}>
              <button
                type="button"
                onClick={() => openRows(row.code)}
                aria-label={`${row.name}: median ${row.label} to close${row.small ? `, only ${row.total} requests` : ""}`}
              >
                <span className="speed-name">{row.name}</span>
                <span className="speed-track" aria-hidden="true">
                  {speed.ticks.map(t => (
                    <span key={t.hours} className="speed-grid" style={{left: `${t.pos * 100}%`}} />
                  ))}
                  <span className="speed-stem" style={{width: `${row.pos * 100}%`}} />
                  <span className="speed-dot" style={{left: `${row.pos * 100}%`}} />
                </span>
                <span className="speed-value">{row.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="speed-axis" aria-hidden="true">
          <span />
          <span className="speed-axis-track">
            {speed.ticks.map(t => (
              <span key={t.hours} style={{left: `${t.pos * 100}%`}}>
                {t.label}
              </span>
            ))}
          </span>
          <span />
        </div>
      </div>
      <p className="panel-foot">
        Median time from created to closed, closed requests only. The scale is logarithmic so short and long times both
        read. Grey: fewer than {slope.minTotal} requests.
        {speed.missing > 0 && ` ${speed.missing} with no closed requests are not shown.`}
      </p>
    </>
  );
}

function SlopeView({summary, lookFirst, openRows}: ViewProps) {
  const slope = useMemo(() => buildSlope(summary.agencies), [summary]);
  const [active, setActive] = useState<string | null>(null);
  return (
    <>
      <PanelHead index="D · Departments" title="Biggest backlog, or worst share?" />
      <div className="panel-body slope-body" style={{"--slots": Math.max(slope.slots, 1)} as CSSProperties}>
        <div className="slope-heads" aria-hidden="true">
          <span>By requests with no closed date</span>
          <span>By share still open</span>
        </div>
        <div className={`slope${active ? " has-active" : ""}`}>
          <ol className="slope-col is-left" aria-label="Departments by number of requests with no closed date">
            {slope.left.map(row => (
              <SlopeLabel key={row.code} row={row} side="left" active={active} lookFirst={lookFirst} onHover={setActive} onSelect={openRows} />
            ))}
          </ol>
          <svg className="slope-lines" viewBox={`0 0 100 ${Math.max(slope.slots, 1)}`} preserveAspectRatio="none" aria-hidden="true">
            {slope.left.map(row => (
              <path
                key={row.code}
                d={slopePath(row.countRank - 1, row.rightSlot)}
                className={[
                  "slope-line",
                  row.code === lookFirst ? "is-look" : "",
                  row.shareRank === null ? "is-unranked" : "",
                  active === row.code ? "is-active" : "",
                  active && active !== row.code ? "is-dim" : "",
                ].join(" ")}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <ol className="slope-col is-right" aria-label="Departments by share of requests with no closed date">
            {[...slope.right, ...slope.unranked].map(row => (
              <SlopeLabel key={row.code} row={row} side="right" active={active} lookFirst={lookFirst} onHover={setActive} onSelect={openRows} />
            ))}
            {slope.unranked.length > 0 && (
              <li className="slope-gap" style={{"--slot": slope.right.length} as CSSProperties}>
                Under {slope.minTotal} requests: share not ranked
              </li>
            )}
          </ol>
        </div>
      </div>
      <p className="panel-foot">
        By count, a big department with a long queue comes first. By share, a small one can top the list with a few
        requests, so share only ranks from {slope.minTotal} requests up.
      </p>
    </>
  );
}

export function ComparePage({summary, requests, onOpenProof, onNotReady}: PageProps) {
  const [view, setView] = useState<ViewId>("heat");
  const [boroughMode, setBoroughMode] = useState<BoroughMode>("per100k");
  const tabRefs = useRef<Partial<Record<ViewId, HTMLButtonElement | null>>>({});

  const header = useMemo(() => buildCompareHeader(summary.agencies), [summary]);
  const tabs = useMemo(() => buildViewTabs(summary, boroughMode), [summary, boroughMode]);
  const lookFirst = summary.lookFirst?.agency ?? null;
  const nameOf = (code: string) => summary.agencies.find(a => a.code === code)?.name ?? code;

  // One entry point for "show me the rows behind this": opens All Requests filtered to them.
  const openRows = (code: string, borough?: string) => {
    if (onOpenProof) onOpenProof(compareProof(requests, summary, code, borough));
    else onNotReady(`Opening the ${nameOf(code)} rows is not available yet.`);
  };

  // Arrow keys move between tabs (roving tabindex): focus and select together.
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = VIEW_ORDER.length - 1;
    const next =
      event.key === "ArrowRight" ? (index + 1) % VIEW_ORDER.length
      : event.key === "ArrowLeft" ? (index + last) % VIEW_ORDER.length
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : -1;
    if (next < 0) return;
    event.preventDefault();
    const id = VIEW_ORDER[next];
    setView(id);
    tabRefs.current[id]?.focus();
  };

  return (
    <main className="compare-page" aria-labelledby="compare-title">
      <header className="cmp-top">
        <span className="cmp-brand">Lookout</span>
        <span className="cmp-meta">
          {summary.source.name} · {fmt.format(summary.source.rowsRead)} rows · as of {formatDay(summary.source.asOf)}
        </span>
      </header>

      <section className="cmp-band" style={{"--bars": header.bars.length} as CSSProperties}>
        <div className="cmp-head-text">
          <h1 id="compare-title" className="display cmp-title">
            Compare
          </h1>
          <p className="cmp-sentence">{header.sentence}</p>
        </div>
        {header.bars.map(bar => (
          <button
            key={bar.code}
            type="button"
            className={`lead-bar${bar.code === lookFirst ? " is-look" : ""}`}
            onClick={() => openRows(bar.code)}
            aria-label={`${bar.name}: ${bar.open} of ${bar.total} with no closed date (${pct(bar.share)})`}
          >
            <span className="lead-top">
              <span className="lead-name">
                {bar.name}
                <span className="lead-role">{bar.role === "count" ? "most waiting" : "biggest share"}</span>
              </span>
              <span className="display lead-figure">
                {fmt.format(bar.open)} <small>of {fmt.format(bar.total)}</small>
              </span>
            </span>
            <span className="lead-track" aria-hidden="true">
              <span className="lead-fill" style={{width: `${Math.max(bar.share * 100, 1.5)}%`}} />
              <span className="lead-tick" style={{left: `${bar.share * 100}%`}} />
            </span>
            <span className="lead-foot">
              <span>
                <b>{pct(bar.share)}</b> no closed date
              </span>
              <span>{fmt.format(bar.total - bar.open)} closed</span>
            </span>
          </button>
        ))}
      </section>

      <div className="view-tabs" role="tablist" aria-label="Compare views">
        {tabs.map((tab, index) => {
          const on = tab.id === view;
          return (
            <button
              key={tab.id}
              ref={el => {
                tabRefs.current[tab.id] = el;
              }}
              id={`cmp-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="cmp-panel"
              tabIndex={on ? 0 : -1}
              className={`view-tab${on ? " is-on" : ""}`}
              onClick={() => setView(tab.id)}
              onKeyDown={event => onTabKey(event, index)}
            >
              <span className="view-tab-name">{tab.name}</span>
              <span className="view-tab-line">{tab.headline}</span>
            </button>
          );
        })}
      </div>

      {/* Keyed by view: each switch remounts the panel, so its fade plays once. */}
      <div key={view} id="cmp-panel" role="tabpanel" aria-labelledby={`cmp-tab-${view}`} className={`cmp-panel is-${view}`}>
        {view === "heat" && <HeatView summary={summary} lookFirst={lookFirst} openRows={openRows} />}
        {view === "boroughs" && <BoroughsView summary={summary} boroughMode={boroughMode} onMode={setBoroughMode} />}
        {view === "speed" && <SpeedView summary={summary} lookFirst={lookFirst} openRows={openRows} />}
        {view === "slope" && <SlopeView summary={summary} lookFirst={lookFirst} openRows={openRows} />}
      </div>
    </main>
  );
}
