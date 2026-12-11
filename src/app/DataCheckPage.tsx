import {useEffect, useMemo, useState} from "react";
import type {Request} from "../contract";
import {buildDataCheckView} from "./dataCheckView";
import "./datacheck.css";
import {fmt, titleCase} from "./morning";
import type {PageProps} from "./pageTypes";

export function DataCheckPage({summary, requests, skipped, onToggleIssue}: PageProps) {
  const view = useMemo(
    () => buildDataCheckView(summary, requests, skipped),
    [summary, requests, skipped],
  );

  const requestById = useMemo(() => {
    const map = new Map<string, Request>();
    for (const row of requests) {
      map.set(row.id, row);
    }
    return map;
  }, [requests]);

  const [openIssues, setOpenIssues] = useState<Record<string, boolean>>({});
  const [skippedOpen, setSkippedOpen] = useState(false);

  useEffect(() => {
    setOpenIssues({});
    setSkippedOpen(false);
  }, [requests, skipped]);

  function toggleIssueIds(kind: string) {
    setOpenIssues(prev => ({...prev, [kind]: !prev[kind]}));
  }

  function toggleIssueIncluded(kind: string, currentIncluded: boolean) {
    onToggleIssue?.(kind, !currentIncluded);
  }

  const {stats} = view;
  const issueWord = view.issueCount === 1 ? "issue" : "issues";
  const dayWord = stats.daysCount === 1 ? "day" : "days";

  return (
    <main className="dc-page">
      <div className="dc-shell">
        <header className="dc-header">
          <span className="dc-brand">City 311 Islands</span>
          <span className="dc-meta">
            {stats.sourceName} · {fmt.format(stats.rowsRead)} rows · as of {stats.asOfFormatted}
          </span>
        </header>

        <div className="dc-hero">
          <div className="dc-hero-copy">
            <h1 className="display dc-title">Data Check</h1>
            <p className="dc-subtitle">What we found in this file, and what we did about it.</p>
          </div>
          <div className="dc-hero-summary">
            <span className="display dc-hero-num">{fmt.format(view.flaggedCount)}</span>
            <span className="dc-hero-label">
              rows flagged, in {fmt.format(view.issueCount)} {issueWord}
            </span>
          </div>
        </div>

        <div className="dc-grid">
          <div className="dc-col-left">
            <section className="soft-card dc-card" aria-labelledby="dc-about-heading">
              <h2 id="dc-about-heading" className="display dc-card-title">
                About this file
              </h2>

              <div className="dc-tile-grid">
                <div className="dc-tile">
                  <span className="display dc-tile-num">{fmt.format(stats.rowsRead)}</span>
                  <span className="dc-tile-label">rows read</span>
                </div>

                <div className="dc-tile">
                  <span className="display dc-tile-num">{fmt.format(stats.rowsSkipped)}</span>
                  <span className="dc-tile-label">rows skipped</span>
                  {view.skippedRows.length > 0 && (
                    <button
                      type="button"
                      className="pill pill-quiet dc-skip-btn"
                      aria-expanded={skippedOpen}
                      aria-controls="dc-skipped-panel"
                      onClick={() => setSkippedOpen(open => !open)}
                    >
                      {skippedOpen ? "Hide skipped" : "View skipped"}
                    </button>
                  )}
                </div>

                <div className="dc-tile">
                  <span className="display dc-tile-num">{fmt.format(stats.daysCount)}</span>
                  <span className="dc-tile-label">
                    {dayWord}: {stats.daysLabel}
                  </span>
                </div>

                <div className="dc-tile">
                  <span className="display dc-tile-num">
                    {stats.topAgency ? `${stats.topAgency.sharePct}%` : "—"}
                  </span>
                  <span className="dc-tile-label">
                    {stats.topAgency
                      ? `are ${stats.topAgency.name.toLowerCase()} requests`
                      : "no agency share yet"}
                  </span>
                </div>
              </div>

              {skippedOpen && view.skippedRows.length > 0 && (
                <div id="dc-skipped-panel" className="dc-skipped-panel" role="region" aria-label="Skipped CSV rows">
                  {view.skippedGroups.length > 0 && (
                    <ul className="dc-skipped-groups">
                      {view.skippedGroups.map(group => (
                        <li key={group.reason}>
                          <strong>{fmt.format(group.count)}</strong> {group.count === 1 ? "row" : "rows"}:{" "}
                          {group.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ul className="dc-skipped-list">
                    {view.skippedRows.map(row => (
                      <li key={`${row.line}-${row.reason}`} className="dc-skipped-row">
                        <span className="dc-skipped-line">Line {fmt.format(row.line)}</span>
                        <span>{row.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="dc-assumption">
                <span className="dc-assumption-label">Our assumption</span>
                <p className="dc-assumption-text">
                  <strong>&ldquo;Today&rdquo; is {stats.asOfFormatted}</strong>
                  {stats.asOfReason ? ` — ${stats.asOfReason}.` : "."}{" "}
                  Requests with no closed date are aged up to this date as a working assumption.
                </p>
              </div>
            </section>

            <section className="soft-card dc-card dc-limits-card" aria-labelledby="dc-limits-heading">
              <h2 id="dc-limits-heading" className="display dc-card-title">
                What this file can&apos;t tell you
              </h2>
              {view.limits.length > 0 ? (
                <ul className="dc-limits-list">
                  {view.limits.map(limit => (
                    <li key={limit}>{limit}</li>
                  ))}
                </ul>
              ) : (
                <p className="dc-muted">No extra sampling limits were reported for this file.</p>
              )}
            </section>
          </div>

          <section className="soft-card dc-card" aria-labelledby="dc-issues-heading">
            <div className="dc-card-head">
              <h2 id="dc-issues-heading" className="display dc-card-title">
                Problems found
              </h2>
              <span className="dc-card-hint">
                {fmt.format(view.issueCount)} {issueWord} found · defaults shown per row
              </span>
            </div>

            {view.activeIssues.length > 0 ? (
              <div className="dc-issue-list">
                {view.activeIssues.map(issue => {
                  const defaultIncluded = !issue.excludedByDefault;
                  const included = !issue.excluded;
                  const flipped = included !== defaultIncluded;
                  const isSkippedRow = issue.kind === "skipped-row";
                  const isOpen = !!openIssues[issue.kind];
                  const panelId = `dc-ids-${issue.kind}`;

                  return (
                    <article className="dc-issue" key={issue.kind}>
                      <div className="dc-issue-row">
                        <span className="display dc-issue-count">{fmt.format(issue.count)}</span>

                        <div className="dc-issue-body">
                          <div className="dc-issue-title-row">
                            <h3 className="dc-issue-title">{issue.label}</h3>
                            <span
                              className={`dc-default-badge ${
                                issue.excludedByDefault ? "is-excluded" : "is-included"
                              }`}
                            >
                              {issue.defaultNote}
                            </span>
                          </div>
                          <p className="dc-issue-desc">{issue.explanation}</p>
                          <div className="dc-issue-actions">
                            {issue.requestIds.length > 0 && (
                              <button
                                type="button"
                                className="dc-view-btn"
                                aria-expanded={isOpen}
                                aria-controls={panelId}
                                onClick={() => toggleIssueIds(issue.kind)}
                              >
                                {isOpen
                                  ? `Hide ${fmt.format(issue.requestIds.length)} IDs`
                                  : `View ${fmt.format(issue.requestIds.length)} IDs`}
                              </button>
                            )}
                            {flipped && <span className="dc-flipped-note">Switched from default</span>}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={included}
                          aria-label={`Include ${issue.label} in numbers`}
                          disabled={isSkippedRow}
                          title={
                            isSkippedRow
                              ? "Malformed CSV rows could not be parsed and cannot be included"
                              : undefined
                          }
                          className={`dc-switch ${included ? "is-on" : "is-off"}`}
                          onClick={() => toggleIssueIncluded(issue.kind, included)}
                        >
                          <span className="dc-switch-track" aria-hidden="true">
                            <span className="dc-switch-knob" />
                          </span>
                          <span className="dc-switch-label">{included ? "Included" : "Excluded"}</span>
                        </button>
                      </div>

                      {isOpen && issue.requestIds.length > 0 && (
                        <div
                          id={panelId}
                          className="dc-id-panel"
                          role="region"
                          aria-label={`${issue.label} request IDs`}
                        >
                          <div className="dc-id-panel-head">
                            <span>
                              {fmt.format(issue.requestIds.length)}{" "}
                              {issue.kind === "skipped-row" ? "skipped lines" : "request IDs"}
                            </span>
                          </div>
                          <ul className={`dc-id-list ${issue.kind === "skipped-row" ? "is-lines" : ""}`}>
                            {issue.requestIds.map(id => {
                              const row = requestById.get(id);
                              const rowHint = row
                                ? `${row.agency} · ${row.borough ? titleCase(row.borough) : "No borough"} · ${row.problem} · ${row.status}`
                                : undefined;
                              return (
                                <li key={id} className="dc-id-item" title={rowHint}>
                                  <code>{id}</code>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="dc-muted">No flagged rows were found in this file.</p>
            )}

            {view.clearIssues.length > 0 && (
              <p className="dc-clear-note">
                Checks with 0 rows found: {view.clearIssues.map(i => i.label).join(", ")}.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
