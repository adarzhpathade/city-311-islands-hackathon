import {useMemo, type CSSProperties} from "react";
import type {Request, Summary} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {BoroughIslandHero} from "../BoroughIslandHero";
import {
  computeBoroughPublicView,
  deriveSampleWindow,
  formatDuration,
  NYC_BOROUGHS,
  titleBorough,
  formatAsOf,
} from "../expectations";
import {boroughToSlug} from "../router";

interface Props {
  borough: string;
  requests: Request[];
  summary: Summary | null;
  loadingData: boolean;
}

export function BoroughScreen({borough, requests, summary, loadingData}: Props) {
  const windowStats = useMemo(() => deriveSampleWindow(requests), [requests]);

  const view = useMemo(
    () => computeBoroughPublicView(requests, borough, windowStats.asOf, windowStats.dayCount),
    [requests, borough, windowStats],
  );

  const maxMedianHours = useMemo(() => {
    const vals = view.departments
      .map(d => d.medianCloseHours)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    return vals.length > 0 ? Math.max(...vals) : 1;
  }, [view.departments]);

  const accent = BOROUGH_COLORS[borough] ?? "#d9623b";

  return (
    <>
      <section
        className="c-band is-boro-wash"
        style={{"--active-boro": accent} as CSSProperties}
      >
        <div className="c-grid c-home-hero">
          <div className="c-home-copy">
            <span className="c-eyebrow">
              <span className="c-dot" style={{background: accent}} aria-hidden="true" />
              My borough · Public summary
            </span>

            <h1 className="c-display c-home-headline">{titleBorough(borough)}</h1>

            <p className="c-home-lede">
              {loadingData && requests.length === 0
                ? "Loading borough figures from NYC 311 sample…"
                : `${view.openRequests.toLocaleString()} of ${view.totalRequests.toLocaleString()} sample requests in ${titleBorough(borough)} have no closed date as of ${formatAsOf(view.asOf)}.`}
            </p>

            <div className="c-boro-pills" role="navigation" aria-label="Switch borough">
              {NYC_BOROUGHS.map(item => {
                const color = BOROUGH_COLORS[item] ?? "#d9623b";
                return (
                  <a
                    key={item}
                    href={`#/borough/${boroughToSlug(item)}`}
                    className="c-boro-pill"
                    style={{textDecoration: "none"}}
                    aria-pressed={item === borough}
                    aria-current={item === borough ? "page" : undefined}
                  >
                    <span className="c-dot" style={{background: color}} aria-hidden="true" />
                    {titleBorough(item)}
                  </a>
                );
              })}
            </div>

            <div className="c-home-actions">
              <a
                href={`#/report?borough=${encodeURIComponent(boroughToSlug(borough))}`}
                className="c-pill c-pill-primary"
              >
                Report a problem in {titleBorough(borough)} →
              </a>
              <a href="#/track" className="c-pill c-pill-outline">
                Track a request
              </a>
            </div>
          </div>

          <div className="c-home-visual">
            <BoroughIslandHero summary={summary} borough={borough} />
          </div>
        </div>
      </section>

      {/* Top 3 most common problems with no closed date */}
      <section className="c-band is-paper" aria-label="Most common open problems">
        <div className="c-grid c-section-pad" style={{paddingBottom: 14}}>
          <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "8px 20px"}}>
            <div>
              <span className="c-eyebrow">What residents are waiting on</span>
              <h2 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(30px, 3.4vw, 54px)"}}>
                3 most common problems with no closed date
              </h2>
            </div>
            <p className="c-step-hint" style={{margin: 0}}>
              {view.caveat}
            </p>
          </div>
        </div>

        <div className="c-grid c-strip-cols" style={{borderTop: "1px solid var(--rule)"}}>
          {view.topOpenProblems.length === 0 ? (
            <div className="c-full-col">
              <p className="c-step-hint">
                Every request in {titleBorough(borough)} in this sample has a recorded closed date.
              </p>
            </div>
          ) : (
            view.topOpenProblems.map((prob, index) => (
              <div key={prob.problem} className="c-stat-col">
                <span className="c-eyebrow">
                  #{index + 1} · {prob.agencyName} ({prob.agency})
                </span>
                <strong className="c-display c-stat-big">
                  {prob.openCount.toLocaleString()}
                </strong>
                <div style={{fontSize: 18, fontWeight: 600}}>{prob.displayProblem}</div>
                <span className="c-stat-label">
                  Requests with no closed date as of {formatAsOf(view.asOf)}
                  {prob.typicalOpenAgeDays !== null
                    ? ` · typical age ${Math.round(prob.typicalOpenAgeDays)} days`
                    : ""}
                  .
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Department typical close times */}
      <section className="c-band c-section-pad" aria-label="Typical department close times">
        <div className="c-grid" style={{rowGap: 18}}>
          <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "8px 20px"}}>
            <div>
              <span className="c-eyebrow">Department pace in {titleBorough(borough)}</span>
              <h2 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(30px, 3.4vw, 54px)"}}>
                How long each department typically takes
              </h2>
            </div>
            <p className="c-step-hint" style={{margin: 0, maxWidth: "44ch"}}>
              Median time from creation to closed date (excluding rows where closed date is at or
              before created date).
            </p>
          </div>

          <div className="c-full-col" style={{borderTop: "1px solid var(--rule)"}}>
            {view.departments.map(dept => {
              const barPct =
                dept.medianCloseHours !== null && maxMedianHours > 0
                  ? Math.max(4, Math.round((dept.medianCloseHours / maxMedianHours) * 100))
                  : 0;

              return (
                <div key={dept.agency} className="c-dept-row">
                  <div>
                    <div style={{fontSize: 16, fontWeight: 600}}>{dept.agencyName}</div>
                    <div className="c-num" style={{fontSize: 13, color: "var(--ink-2)"}}>
                      {dept.open.toLocaleString()} with no closed date ·{" "}
                      {dept.total.toLocaleString()} total
                    </div>
                  </div>

                  <div className="c-hatch-bar" aria-hidden="true">
                    {barPct > 0 && (
                      <div
                        className="c-hatch-fill"
                        style={{width: `${barPct}%`, background: accent}}
                      />
                    )}
                  </div>

                  <div className="c-display c-num" style={{fontSize: 28, textAlign: "right", minWidth: 110}}>
                    {formatDuration(dept.medianCloseHours)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
