import {useMemo, useState, type CSSProperties} from "react";
import {compareAgencyViews, compareBoroughViews, type BoroughCompareChart} from "../data/compareCharts";
import {buildSlope, rankMove, type SlopeRow} from "./compareSlope";
import "./compare.css";
import {fmt, formatDay} from "./morning";
import type {PageProps} from "./pageTypes";

type BoroughMode = "raw" | "per100k" | "per100kExcludingNypd";

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

const BOROUGH_MODES: ReadonlyArray<{mode: BoroughMode; label: string; unit: string; question: string}> = [
  {mode: "raw", label: "Raw count", unit: "requests", question: "Who sends the most requests?"},
  {mode: "per100k", label: "Per 100k", unit: "per 100k residents", question: "Who sends the most per resident?"},
  {
    mode: "per100kExcludingNypd",
    label: "No police",
    unit: "per 100k, without NYPD",
    question: "And once police complaints are set aside?",
  },
];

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
            <span className="race-rank">{String(index + 1).padStart(2, "0")}</span>
            <span className="display race-name">{bar.label}</span>
            <span className="race-track" aria-hidden="true">
              <span className="race-fill" style={{transform: `scaleX(${bar.ratio})`}} />
            </span>
            <span className="race-value">
              <span className="display race-number">{bar.formattedValue}</span>
              <span className="race-unit">{unit}</span>
            </span>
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
  onSelect: (row: SlopeRow) => void;
}) {
  const slot = side === "left" ? row.countRank - 1 : row.rightSlot;
  const move = rankMove(row);
  const state = [
    row.code === lookFirst ? "is-look" : "",
    active && active !== row.code ? "is-dim" : "",
    active === row.code ? "is-active" : "",
    side === "right" && row.shareRank === null ? "is-unranked" : "",
  ].join(" ");
  const value = side === "left" ? fmt.format(row.open) : `${Math.round(row.openShare * 100)}%`;
  const detail =
    side === "left"
      ? `of ${fmt.format(row.total)}`
      : row.shareRank === null
        ? `${fmt.format(row.open)} of ${fmt.format(row.total)}`
        : move === 0
          ? "same place"
          : move !== null && move > 0
            ? `up ${move}`
            : `down ${Math.abs(move ?? 0)}`;
  return (
    <li className={`slope-label is-${side} ${state}`} style={{"--slot": slot} as CSSProperties}>
      <button
        type="button"
        onMouseEnter={() => onHover(row.code)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(row.code)}
        onBlur={() => onHover(null)}
        onClick={() => onSelect(row)}
        aria-label={
          side === "left"
            ? `${row.name}: ${row.open} of ${row.total} with no closed date, rank ${row.countRank} by count`
            : `${row.name}: ${Math.round(row.openShare * 100)}% with no closed date${row.shareRank ? `, rank ${row.shareRank} by share` : ", fewer requests than the share minimum"}`
        }
      >
        <span className="slope-rank">{side === "left" ? row.countRank : (row.shareRank ?? "–")}</span>
        <span className="slope-name">
          {row.name}
          {row.code === lookFirst && <span className="slope-flag">Look first</span>}
        </span>
        <span className="slope-value">
          <span className="display">{value}</span>
          <span className="slope-detail">{detail}</span>
        </span>
      </button>
    </li>
  );
}

export function ComparePage({summary, onNotReady}: PageProps) {
  const [boroughMode, setBoroughMode] = useState<BoroughMode>("per100k");
  const [active, setActive] = useState<string | null>(null);

  const boroughs = useMemo(() => compareBoroughViews(summary.boroughs), [summary]);
  const agencies = useMemo(() => compareAgencyViews(summary.agencies), [summary]);
  const slope = useMemo(() => buildSlope(summary.agencies), [summary]);
  const lookFirst = summary.lookFirst?.agency ?? null;

  const chart = boroughs[boroughMode];
  const modeInfo = BOROUGH_MODES.find(m => m.mode === boroughMode) ?? BOROUGH_MODES[0];
  const leaderColor = chart.leader ? (BOROUGH_COLOR[chart.leader.key] ?? "var(--ink)") : "var(--ink)";
  const selectDepartment = (row: SlopeRow) =>
    onNotReady(`The request list for ${row.name} comes with the proof drawer.`);

  return (
    <main className="compare-page" aria-labelledby="compare-title">
      <header className="cmp-top">
        <span className="cmp-brand">City 311 Islands</span>
        <span className="cmp-meta">
          {summary.source.name} · {fmt.format(summary.source.rowsRead)} rows · as of {formatDay(summary.source.asOf)}
        </span>
      </header>

      <section className="cmp-hero">
        <p className="cmp-kicker">Compare</p>
        <h1 id="compare-title" className="display cmp-headline">
          Who’s first depends on how you count.
        </h1>
        <div className="cmp-explain">
          <p>{boroughs.differenceSummary}</p>
          <p>{agencies.differenceSummary}</p>
        </div>
      </section>

      <section className="cmp-section" aria-labelledby="cmp-boroughs">
        <div className="cmp-section-head">
          <p className="cmp-index">01 · Boroughs</p>
          <h2 id="cmp-boroughs" className="display cmp-question" aria-live="polite">
            {modeInfo.question}
          </h2>
          <div className="cmp-switch" role="group" aria-label="Count boroughs by">
            {BOROUGH_MODES.map(m => (
              <button
                key={m.mode}
                type="button"
                aria-pressed={boroughMode === m.mode}
                onClick={() => setBoroughMode(m.mode)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="race-stage">
          <span
            key={chart.leader?.key}
            className="display race-ghost"
            style={{"--c": leaderColor} as CSSProperties}
            aria-hidden="true"
          >
            {chart.leader?.label}
          </span>
          <BoroughRace chart={chart} mode={boroughMode} />
        </div>
        <p className="cmp-foot">
          Bars start at zero. Population: U.S. Census Bureau, 2020 Decennial Census (NYC DCP). Requests with no
          borough given are left out of the borough views.
        </p>
      </section>

      <section className="cmp-section" aria-labelledby="cmp-departments">
        <div className="cmp-section-head">
          <p className="cmp-index">02 · Departments</p>
          <h2 id="cmp-departments" className="display cmp-question">
            The biggest backlog, or the worst share?
          </h2>
        </div>
        <div className="slope-heads" aria-hidden="true">
          <span>By requests with no closed date</span>
          <span>By share still open</span>
        </div>
        <div className={`slope${active ? " has-active" : ""}`} style={{"--slots": slope.slots} as CSSProperties}>
          <ol className="slope-col is-left" aria-label="Departments by number of requests with no closed date">
            {slope.left.map(row => (
              <SlopeLabel
                key={row.code}
                row={row}
                side="left"
                active={active}
                lookFirst={lookFirst}
                onHover={setActive}
                onSelect={selectDepartment}
              />
            ))}
          </ol>
          <svg
            className="slope-lines"
            viewBox={`0 0 100 ${Math.max(slope.slots, 1)}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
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
              <SlopeLabel
                key={row.code}
                row={row}
                side="right"
                active={active}
                lookFirst={lookFirst}
                onHover={setActive}
                onSelect={selectDepartment}
              />
            ))}
            {slope.unranked.length > 0 && (
              <li className="slope-gap" style={{"--slot": slope.right.length} as CSSProperties}>
                Fewer than {slope.minTotal} requests, so share isn’t ranked
              </li>
            )}
          </ol>
        </div>
        <p className="cmp-foot">
          Ranked by count, a large department with a long queue comes first. Ranked by share, a small department can
          top the list with a few requests, so share only counts from {slope.minTotal} requests up.
        </p>
      </section>
    </main>
  );
}
