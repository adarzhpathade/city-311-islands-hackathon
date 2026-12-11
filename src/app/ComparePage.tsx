import {useMemo, useState} from "react";
import {
  buildAgencyCaption,
  buildAgencyComparison,
  buildBoroughCaption,
  buildBoroughComparison,
  buildCompareExplainSentence,
  type AgencyCompareMode,
  type AgencyRankRow,
  type BoroughCompareMode,
} from "./compareView";
import "./compare.css";
import {fmt, formatDay, MIN_TOTAL_FOR_SHARE} from "./morning";
import type {PageProps} from "./pageTypes";

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

const BOROUGH_MODES: ReadonlyArray<{mode: BoroughCompareMode; label: string; ariaLabel?: string}> = [
  {mode: "raw", label: "Raw count"},
  {mode: "per100k", label: "Per 100k"},
  {mode: "noPolice", label: "No police", ariaLabel: "Per 100k excluding police (NYPD)"},
];

const AGENCY_MODES: ReadonlyArray<{mode: AgencyCompareMode; label: string}> = [
  {mode: "count", label: "By count"},
  {mode: "share", label: "By share"},
];

function formatBoroughValue(value: number, mode: BoroughCompareMode): string {
  return mode === "raw" ? fmt.format(Math.round(value)) : value.toFixed(1);
}

function formatAxisTick(value: number, mode: BoroughCompareMode): string {
  if (value === 0) return "0";
  return mode === "raw" ? fmt.format(Math.round(value)) : value.toFixed(1);
}

function renderRankDelta(row: AgencyRankRow, mode: AgencyCompareMode) {
  if (!row.qualifiesForShare || row.shareRank === null || row.rankShift === null) {
    return (
      <span className="compare-shift is-excluded">
        &lt; {MIN_TOTAL_FOR_SHARE} total · unranked in share
      </span>
    );
  }
  if (row.rankShift > 0) {
    const label =
      mode === "share"
        ? `↑ ${row.rankShift} vs count (#${row.countRank})`
        : `Share #${row.shareRank} (↑${row.rankShift})`;
    return <span className="compare-shift is-up">{label}</span>;
  }
  if (row.rankShift < 0) {
    const drop = Math.abs(row.rankShift);
    const label =
      mode === "share"
        ? `↓ ${drop} vs count (#${row.countRank})`
        : `Share #${row.shareRank} (↓${drop})`;
    return <span className="compare-shift is-down">{label}</span>;
  }
  return (
    <span className="compare-shift is-same">
      {mode === "share" ? `Same as count (#${row.countRank})` : `Share #${row.shareRank}`}
    </span>
  );
}

function AgencySpotlight({
  row,
  variant,
  onSelect,
}: {
  row: AgencyRankRow;
  variant: "count" | "share";
  onSelect: (name: string) => void;
}) {
  const pct = Math.round(row.openShare * 100);
  const clampedPct = Math.min(100, Math.max(0, row.openShare * 100));
  return (
    <button
      type="button"
      className={`compare-spotlight${row.isLookFirst ? " is-look-first" : ""}`}
      onClick={() => onSelect(row.name)}
    >
      <div className="compare-spotlight-head">
        <span className="compare-spotlight-label">
          <span>{row.name} · no closed date</span>
          {row.isLookFirst && <span className="compare-look-badge">Look first</span>}
        </span>
        <span className="display compare-spotlight-ratio">
          {fmt.format(row.open)} of {fmt.format(row.total)}
        </span>
      </div>
      <div
        className="compare-spotlight-track"
        role="img"
        aria-label={`${pct}% of ${row.name} requests have no closed date (${fmt.format(row.open)} of ${fmt.format(row.total)})`}
      >
        <div
          className={`compare-spotlight-fill${variant === "share" ? " is-share" : ""}`}
          style={{width: `${clampedPct}%`}}
        />
        <span
          className="compare-spotlight-marker"
          style={{left: `${clampedPct}%`}}
          aria-hidden="true"
        />
      </div>
      <div className="compare-spotlight-foot">
        <span>
          <strong>{fmt.format(row.open)}</strong> waiting ({pct}%)
        </span>
        <span>
          <strong>{fmt.format(row.closed)}</strong> closed
        </span>
      </div>
    </button>
  );
}

export function ComparePage({summary, onNotReady}: PageProps) {
  const [boroughMode, setBoroughMode] = useState<BoroughCompareMode>("per100k");
  const [agencyMode, setAgencyMode] = useState<AgencyCompareMode>("count");

  const explainSentence = useMemo(() => buildCompareExplainSentence(summary), [summary]);
  const boroughComparison = useMemo(
    () => buildBoroughComparison(summary, boroughMode),
    [summary, boroughMode],
  );
  const agencyComparison = useMemo(
    () => buildAgencyComparison(summary, agencyMode),
    [summary, agencyMode],
  );

  const countSpotlight = agencyComparison.countLeader;
  const shareSpotlight =
    agencyComparison.shareLeader &&
    (!countSpotlight || agencyComparison.shareLeader.code !== countSpotlight.code)
      ? agencyComparison.shareLeader
      : agencyComparison.rows.find(r => r.code !== countSpotlight?.code) ?? null;

  const notifyProofDrawer = (subject: string) =>
    onNotReady(`The request list for ${subject} comes with the proof drawer.`);

  const asOf = formatDay(summary.source.asOf);
  const boroughTicks = boroughComparison.scale.ticks;
  const boroughAxisLabels = [
    boroughTicks[0],
    boroughTicks[Math.floor(boroughTicks.length / 2)],
    boroughTicks[boroughTicks.length - 1],
  ];

  const agencyTicks = agencyComparison.scale.ticks;
  const agencyAxisLabels =
    agencyMode === "share"
      ? agencyTicks
      : [
          agencyTicks[0],
          agencyTicks[Math.floor(agencyTicks.length / 2)],
          agencyTicks[agencyTicks.length - 1],
        ];

  return (
    <main className="compare-page">
      <div className="compare-shell">
        <header className="compare-header">
          <div className="compare-header-left">
            <span className="display compare-brand">City 311 Islands</span>
            <span className="compare-source">
              {summary.source.name} · {fmt.format(summary.source.rowsRead)} rows · as of {asOf}
            </span>
          </div>
          <span className="compare-census">
            Population: U.S. Census Bureau, 2020 Decennial Census (NYC DCP)
          </span>
        </header>

        <section className="soft-card compare-hero" aria-label="Comparison overview">
          <div className="compare-hero-intro">
            <h1 className="display compare-title">Compare</h1>
            <p className="compare-explain">{explainSentence}</p>
          </div>

          {countSpotlight ? (
            <AgencySpotlight
              row={countSpotlight}
              variant="count"
              onSelect={notifyProofDrawer}
            />
          ) : (
            <div className="compare-spotlight-empty">
              No department has requests with no closed date in this file.
            </div>
          )}

          {shareSpotlight ? (
            <AgencySpotlight
              row={shareSpotlight}
              variant="share"
              onSelect={notifyProofDrawer}
            />
          ) : (
            <div className="compare-spotlight-empty">
              No second department meets the {MIN_TOTAL_FOR_SHARE}-request minimum for share comparison.
            </div>
          )}
        </section>

        <div className="compare-grid">
          <section className="soft-card compare-card" aria-labelledby="compare-boroughs-heading">
            <div className="compare-card-head">
              <div className="compare-card-titles">
                <h2 id="compare-boroughs-heading" className="display compare-card-title">
                  Boroughs
                </h2>
                <p className="compare-card-sub">
                  {boroughMode === "raw"
                    ? "Raw requests sent (zero-based scale)"
                    : boroughMode === "per100k"
                      ? "Requests per 100k residents (zero-based)"
                      : "Per 100k residents, excluding police (zero-based)"}
                </p>
              </div>
              <div className="seg-pill" role="group" aria-label="Borough measure">
                {BOROUGH_MODES.map(item => (
                  <button
                    key={item.mode}
                    type="button"
                    aria-label={item.ariaLabel}
                    aria-pressed={boroughMode === item.mode}
                    onClick={() => setBoroughMode(item.mode)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {boroughComparison.rows.length > 0 ? (
              <>
                <div className="compare-bars">
                  {boroughComparison.rows.map(row => {
                    const color = row.isMissingPopulation
                      ? "var(--field)"
                      : BOROUGH_COLOR[row.key] ?? "var(--field)";
                    return (
                      <button
                        key={row.key}
                        type="button"
                        className="compare-bar-row"
                        onClick={() => notifyProofDrawer(row.label)}
                      >
                        <div className="compare-bar-label">
                          <span className="compare-bar-name-line">
                            <span className="compare-rank">#{row.rank}</span>
                            <span className="dot" style={{background: color}} aria-hidden="true" />
                            <span className="compare-bar-name">{row.label}</span>
                          </span>
                          <span className="compare-bar-meta">
                            {row.isMissingPopulation
                              ? "No population · raw only"
                              : boroughMode === "raw"
                                ? `${fmt.format(row.open)} waiting`
                                : `${fmt.format(row.total)} raw`}
                          </span>
                        </div>
                        <div className="compare-bar-track" aria-hidden="true">
                          <span
                            className="compare-bar-fill"
                            style={{
                              width: `${row.ratio * 100}%`,
                              background: color,
                            }}
                          />
                        </div>
                        <div className="compare-bar-value">
                          <strong>{formatBoroughValue(row.value, boroughMode)}</strong>
                          <span>{boroughMode === "raw" ? "requests" : "per 100k"}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="compare-axis-row" aria-hidden="true">
                  <div className="compare-axis">
                    {boroughAxisLabels.map((tick, idx) => (
                      <span key={idx}>{formatAxisTick(tick.value, boroughMode)}</span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="compare-empty">No boroughs in this view.</p>
            )}

            <div className="compare-card-foot">
              <p className="compare-caption">{buildBoroughCaption(boroughComparison)}</p>
              {boroughMode !== "raw" && boroughComparison.noBoroughCount > 0 && (
                <p className="compare-note">
                  {fmt.format(boroughComparison.noBoroughCount)} requests with no borough given
                  (population unknown) appear in Raw count only.
                </p>
              )}
            </div>
          </section>

          <section className="soft-card compare-card" aria-labelledby="compare-agencies-heading">
            <div className="compare-card-head">
              <div className="compare-card-titles">
                <h2 id="compare-agencies-heading" className="display compare-card-title">
                  Departments
                </h2>
                <p className="compare-card-sub">
                  {agencyMode === "count"
                    ? "Requests with no closed date (zero-based)"
                    : `Share with no closed date (${MIN_TOTAL_FOR_SHARE}+ total requests)`}
                </p>
              </div>
              <div className="seg-pill" role="group" aria-label="Department ranking">
                {AGENCY_MODES.map(item => (
                  <button
                    key={item.mode}
                    type="button"
                    aria-pressed={agencyMode === item.mode}
                    onClick={() => setAgencyMode(item.mode)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {agencyComparison.rows.length > 0 ? (
              <>
                <div className="compare-bars">
                  {agencyComparison.rows.map((row, idx) => (
                    <button
                      key={row.code}
                      type="button"
                      className={`compare-bar-row${row.isLookFirst ? " is-look-first" : ""}`}
                      onClick={() => notifyProofDrawer(row.name)}
                    >
                      <div className="compare-bar-label">
                        <span className="compare-bar-name-line">
                          <span className="compare-rank">#{idx + 1}</span>
                          <span className="compare-bar-name">{row.name}</span>
                          {row.isLookFirst && <span className="compare-look-badge">Look first</span>}
                        </span>
                        <span className="compare-bar-meta">
                          {renderRankDelta(row, agencyMode)}
                        </span>
                      </div>
                      <div className="compare-bar-track" aria-hidden="true">
                        <span
                          className={`compare-bar-fill is-agency${row.isLookFirst ? " is-look-first" : ""}`}
                          style={{width: `${row.ratio * 100}%`}}
                        />
                      </div>
                      <div className="compare-bar-value">
                        {agencyMode === "count" ? (
                          <>
                            <strong>{fmt.format(row.open)}</strong>
                            <span>of {fmt.format(row.total)}</span>
                          </>
                        ) : (
                          <>
                            <strong>{Math.round(row.openShare * 100)}%</strong>
                            <span>
                              {fmt.format(row.open)} of {fmt.format(row.total)}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="compare-axis-row" aria-hidden="true">
                  <div className="compare-axis">
                    {agencyAxisLabels.map((tick, idx) => (
                      <span key={idx}>
                        {agencyMode === "share"
                          ? `${Math.round(tick.value * 100)}%`
                          : fmt.format(Math.round(tick.value))}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="compare-empty">
                No department has requests with no closed date in this file.
              </p>
            )}

            <div className="compare-card-foot">
              <p className="compare-caption">{buildAgencyCaption(agencyComparison)}</p>
              {agencyMode === "share" && agencyComparison.belowThreshold.length > 0 && (
                <p className="compare-note">
                  Omitted from share ranking (&lt; {MIN_TOTAL_FOR_SHARE} total):{" "}
                  {agencyComparison.belowThreshold
                    .map(a => `${a.name} (${fmt.format(a.open)} of ${fmt.format(a.total)})`)
                    .join(", ")}
                  .
                </p>
              )}
              {agencyComparison.zeroOpenCount > 0 && (
                <p className="compare-note">
                  {agencyComparison.zeroOpenCount} department
                  {agencyComparison.zeroOpenCount === 1 ? "" : "s"} with 0 requests waiting (no
                  closed date) not shown.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
