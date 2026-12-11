import {formatDuration, type ExpectationStats, formatAsOf} from "../expectations";

interface Props {
  expectations: ExpectationStats | null;
  loading?: boolean;
  isOpenRequest?: boolean;
}

export function WhatToExpect({expectations, loading = false, isOpenRequest = false}: Props) {
  if (loading && !expectations) {
    return (
      <section className="c-band is-paper c-section-pad" aria-label="What to expect">
        <div className="c-grid">
          <div className="c-full-col">
            <span className="c-eyebrow">What to expect</span>
            <p className="c-step-hint" style={{marginTop: 10}}>
              Computing typical timelines from NYC 311 sample rows…
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!expectations) return null;

  const hasBoroughMedian = expectations.medianCloseHours !== null;
  const primaryDuration = hasBoroughMedian
    ? formatDuration(expectations.medianCloseHours)
    : formatDuration(expectations.citywideMedianCloseHours);

  return (
    <section className="c-band is-paper" aria-label="What to expect">
      <div className="c-grid c-section-pad" style={{paddingBottom: 16}}>
        <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px 20px", alignItems: "baseline"}}>
          <div>
            <span className="c-eyebrow">What to expect</span>
            <h2 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(30px, 3.4vw, 52px)"}}>
              {expectations.agencyName} {expectations.scopeLabel}
            </h2>
          </div>
          <p className="c-step-hint" style={{margin: 0, maxWidth: "46ch"}}>
            {expectations.caveat}
          </p>
        </div>
      </div>

      <div className="c-grid c-strip-cols" style={{borderTop: "1px solid var(--rule)"}}>
        <div className="c-stat-col">
          <span className="c-eyebrow">Typical close time</span>
          <strong className="c-display c-stat-big">{primaryDuration}</strong>
          <span className="c-stat-label">
            {hasBoroughMedian
              ? `Median across ${expectations.closedValidCount.toLocaleString()} closed ${expectations.agencyName} requests ${expectations.scopeLabel} (excluding rows where closed <= created).`
              : expectations.citywideMedianCloseHours !== null
                ? `No closed ${expectations.agencyName} sample rows ${expectations.scopeLabel}; showing citywide median instead.`
                : `No closed ${expectations.agencyName} rows in the 4-day sample.`}
          </span>
        </div>

        <div className="c-stat-col">
          <span className="c-eyebrow">No closed date</span>
          <strong className="c-display c-stat-big">
            {expectations.openRequests.toLocaleString()}
          </strong>
          <span className="c-stat-label">
            of {expectations.totalRequests.toLocaleString()} sample {expectations.agencyName} requests{" "}
            {expectations.scopeLabel} have no closed date as of {formatAsOf(expectations.asOf)}.
          </span>
        </div>

        <div className="c-stat-col">
          <span className="c-eyebrow">
            {isOpenRequest && expectations.olderThanPct !== null
              ? "Where this request sits"
              : "Typical open age"}
          </span>
          <strong className="c-display c-stat-big">
            {isOpenRequest && expectations.olderThanPct !== null
              ? `Older than ${expectations.olderThanPct}%`
              : expectations.typicalOpenAgeDays !== null
                ? `${Math.round(expectations.typicalOpenAgeDays)} days`
                : "0 open"}
          </strong>
          {isOpenRequest && expectations.olderThanPct !== null && (
            <div className="c-hatch-bar" aria-hidden="true" style={{marginTop: 4}}>
              <div
                className="c-hatch-fill"
                style={{width: `${Math.max(4, expectations.olderThanPct)}%`}}
              />
            </div>
          )}
          <span className="c-stat-label">
            {isOpenRequest && expectations.olderThanPct !== null
              ? `Older than ${expectations.olderThanPct}% of the ${expectations.openRequests} open ${expectations.agencyName} requests ${expectations.scopeLabel} (typical open age: ${expectations.typicalOpenAgeDays !== null ? `${Math.round(expectations.typicalOpenAgeDays)} days` : "—"}).`
              : expectations.typicalOpenAgeDays !== null
                ? `Median age among requests with no closed date as of ${formatAsOf(expectations.asOf)}.`
                : `Every ${expectations.agencyName} request ${expectations.scopeLabel} in the sample has a closed date.`}
          </span>
        </div>
      </div>
    </section>
  );
}
