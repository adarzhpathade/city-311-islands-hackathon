import {useEffect, useMemo, useState, type ReactNode} from "react";
import {buildFacts, factsKey} from "../ai/facts";
import {cleanSuggestions, runCheck} from "../ai/checks";
import {textIsSafe} from "../ai/verify";
import {useAiReview} from "../ai/useAiReview";
import {
  buildDataCheckView,
  buildDepartmentBreakdown,
  buildEvidenceRows,
  buildImpactPreview,
  evidenceColumns,
  resetChanges,
  type DataCheckIssueView,
} from "./dataCheckView";
import "./datacheck.css";
import {fmt} from "./morning";
import type {PageProps} from "./pageTypes";

/** Rows shown before "Show all". */
const PREVIEW_ROWS = 4;

/** One plain line per issue for the list; the full explanation shows when a row is opened. */
const SHORT_NOTE: Record<string, string> = {
  "closed-before-created": "The closed time is earlier than the created time.",
  "closed-same-second": "Closed the same second it was opened, likely an automatic close.",
  "status-date-mismatch": "Status still says open, but a closed date is filled in.",
  "no-borough": "Borough is blank or Unspecified.",
};

export function DataCheckPage({summary, requests, skipped, onToggleIssue, onNotReady}: PageProps) {
  const view = useMemo(
    () => buildDataCheckView(summary, requests, skipped),
    [summary, requests, skipped],
  );

  // Heavier per-issue work is memoised here, never recomputed on every render.
  const impacts = useMemo(
    () =>
      Object.fromEntries(
        view.activeIssues.map(issue => [issue.kind, buildImpactPreview(summary, requests, skipped, issue.kind)]),
      ),
    [summary, requests, skipped, view],
  );
  const evidence = useMemo(
    () => Object.fromEntries(view.issues.map(issue => [issue.kind, buildEvidenceRows(issue.kind, issue.requestIds, requests)])),
    [view, requests],
  );
  const breakdowns = useMemo(
    () => Object.fromEntries(view.issues.map(issue => [issue.kind, buildDepartmentBreakdown(issue.requestIds, requests)])),
    [view, requests],
  );
  const resets = useMemo(() => resetChanges(view.issues), [view]);

  // AI suggests checks; the code runs them on the rows. Only checks that hold are shown.
  const facts = useMemo(() => buildFacts(summary), [summary]);
  const review = useAiReview(factsKey(summary), facts);
  const aiChecks = useMemo(() => {
    if (review.status !== "ready") return null;
    const suggestions = cleanSuggestions(review.reply.checks, summary);
    const results = suggestions.map(s => ({
      why: s.why,
      result: runCheck(s.kind, requests, summary, s.agency),
    }));
    return {total: suggestions.length, holding: results.filter(item => item.result.holds)};
  }, [review, requests, summary]);

  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [skippedAll, setSkippedAll] = useState(false);
  const [openKind, setOpenKind] = useState<string | null>(null);

  useEffect(() => {
    setShowAll({});
    setSkippedAll(false);
    setOpenKind(null);
  }, [requests, skipped]);

  const {stats, header} = view;
  const gridIssues = view.activeIssues.filter(issue => issue.kind !== "skipped-row");
  const skippedIssue = view.activeIssues.find(issue => issue.kind === "skipped-row");

  async function copyIds(ids: string[], noun: string) {
    if (ids.length === 0) return;
    try {
      await navigator.clipboard.writeText(ids.join("\n"));
      onNotReady(`Copied ${fmt.format(ids.length)} ${noun}`);
    } catch {
      onNotReady("Copy did not work in this browser. Select the IDs and copy them by hand.");
    }
  }

  function resetAll() {
    for (const change of resets) {
      onToggleIssue?.(change.kind, change.included);
    }
  }

  function renderIssue(issue: DataCheckIssueView) {
    const defaultIncluded = !issue.excludedByDefault;
    const included = !issue.excluded;
    const flipped = included !== defaultIncluded;
    const rows = evidence[issue.kind] ?? [];
    const columns = evidenceColumns(issue.kind);
    const expanded = !!showAll[issue.kind];
    const shownRows = expanded ? rows : rows.slice(0, PREVIEW_ROWS);
    const breakdown = breakdowns[issue.kind];
    const deltas = impacts[issue.kind]?.deltas ?? [];
    const first = deltas[0];
    const isOpen = openKind === issue.kind;
    const headingId = `dc-issue-${issue.kind}`;
    const panelId = `dc-panel-${issue.kind}`;

    return (
      <li className={`dc-row${isOpen ? " is-open" : ""}`} key={issue.kind}>
        <div className="dc-row-main">
          <span className="display dc-row-count">{fmt.format(issue.count)}</span>
          <div className="dc-row-text">
            <h3 id={headingId} className="dc-row-title">
              {issue.label}
              {flipped && <span className="dc-changed">changed</span>}
            </h3>
            <p className="dc-row-note">{SHORT_NOTE[issue.kind] ?? issue.explanation}</p>
          </div>
          <p className="dc-row-impact">
            {first ? (
              <>
                <span className="dc-row-impact-label">If flipped</span>
                {first.label}: {first.before} → <b>{first.after}</b>
              </>
            ) : (
              <span className="dc-row-impact-label">Flipping it changes no number</span>
            )}
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={included}
            aria-label={`Count ${issue.label} in the numbers`}
            className={`dc-switch ${included ? "is-on" : "is-off"}`}
            onClick={() => onToggleIssue?.(issue.kind, !included)}
          >
            <span className="dc-switch-track" aria-hidden="true">
              <span className="dc-switch-knob" />
            </span>
            <span className="dc-switch-label">{included ? "Counted" : "Left out"}</span>
          </button>
          <button
            type="button"
            className="dc-row-toggle"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setOpenKind(isOpen ? null : issue.kind)}
          >
            {isOpen ? "Hide" : "See rows"}
            <span className="dc-chev" aria-hidden="true" />
          </button>
        </div>

        {isOpen && (
          <div className="dc-row-panel" id={panelId} role="region" aria-labelledby={headingId}>
            <div className="dc-panel-rows">
              <p className="dc-sub-label">{issue.explanation}</p>
              <div className={expanded ? "dc-table-scroll" : undefined}>
                <table className="dc-table">
                  <thead>
                    <tr>
                      {columns.map(col => (
                        <th key={col.field} scope="col">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.map(row => (
                      <tr key={row.id}>
                        {columns.map(col => (
                          <td key={col.field} className={col.field === "id" ? "dc-cell-id" : undefined}>
                            {row.values[col.field]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > PREVIEW_ROWS && (
                <button
                  type="button"
                  className="dc-link-btn"
                  aria-expanded={expanded}
                  onClick={() => setShowAll(prev => ({...prev, [issue.kind]: !expanded}))}
                >
                  {expanded ? "Show fewer" : `Show all ${fmt.format(rows.length)}`}
                </button>
              )}
            </div>
            <div className="dc-panel-side">
              {deltas.length > 1 && (
                <>
                  <p className="dc-sub-label">If you flip it</p>
                  <dl className="dc-deltas">
                    {deltas.map(delta => (
                      <div key={delta.label} className="dc-delta">
                        <dt>{delta.label}</dt>
                        <dd>
                          {delta.before} → <span className="dc-delta-after">{delta.after}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              {breakdown && breakdown.total > 0 && (
                <p className="dc-dept-line">
                  <span className="dc-sub-label">Mostly from</span>{" "}
                  {breakdown.top.map((item, i) => (
                    <span key={item.code}>
                      {i > 0 && " · "}
                      {item.name} <b>{fmt.format(item.count)}</b>
                    </span>
                  ))}
                  {breakdown.otherCount > 0 && <span> · {fmt.format(breakdown.otherCount)} other</span>}
                </p>
              )}
              <button
                type="button"
                className="dc-pill"
                disabled={issue.requestIds.length === 0}
                onClick={() => copyIds(issue.requestIds, "request IDs")}
              >
                Copy {fmt.format(issue.requestIds.length)} IDs
              </button>
            </div>
          </div>
        )}
      </li>
    );
  }

  function renderAiChecks() {
    let body: ReactNode;
    if (review.status === "loading") {
      body = <p className="dc-muted">AI is reading the numbers…</p>;
    } else if (review.status === "unavailable" || !aiChecks) {
      body = <p className="dc-muted">AI unavailable · rules only</p>;
    } else if (aiChecks.total === 0) {
      body = <p className="dc-muted">AI suggested no checks for this file.</p>;
    } else if (aiChecks.holding.length === 0) {
      body = <p className="dc-muted">AI suggested {fmt.format(aiChecks.total)} {aiChecks.total === 1 ? "check" : "checks"}; none showed a problem in this file.</p>;
    } else {
      body = (
        <ul className="dc-list">
          {aiChecks.holding.map(({why, result}) => (
            <li className="ck-row" key={`${result.kind}|${result.agency ?? ""}`}>
              <span className="display dc-row-count">{fmt.format(result.count)}</span>
              <div className="dc-row-text">
                <h3 className="dc-row-title">{result.title}</h3>
                <p className="dc-row-note">{result.detail}</p>
                {textIsSafe(why, facts) && (
                  <p className="ck-why">
                    <span className="ai-mark">AI</span>
                    {why}
                  </p>
                )}
              </div>
              {result.requestIds.length > 0 ? (
                <button type="button" className="dc-pill" onClick={() => copyIds(result.requestIds, "request IDs")}>
                  Copy {fmt.format(result.requestIds.length)} IDs
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <section className="dc-ai" aria-labelledby="dc-ai-heading">
        <div className="dc-issues-head">
          <h2 id="dc-ai-heading" className="display dc-sec-title">
            AI suggested checks · verified on the rows
          </h2>
        </div>
        {body}
      </section>
    );
  }

  const skippedShown = skippedAll ? view.skippedRows : view.skippedRows.slice(0, PREVIEW_ROWS);

  return (
    <main className="dc-page" aria-labelledby="dc-title">
      <header className="dc-top">
        <span className="dc-brand">Lookout</span>
        <span className="dc-meta">
          {stats.sourceName} · {fmt.format(stats.rowsRead)} rows · as of {stats.asOfFormatted}
        </span>
      </header>

      <header className="dc-head">
        <div className="dc-head-text">
          <h1 id="dc-title" className="display dc-title">
            Data Check
          </h1>
          <p className="dc-sentence">{header.sentence}</p>
        </div>
        <div className="dc-head-actions">
          <button type="button" className="dc-pill" disabled={resets.length === 0} onClick={resetAll}>
            Reset to defaults
          </button>
          <button
            type="button"
            className="dc-pill is-solid"
            disabled={header.copyableIds.length === 0}
            onClick={() => copyIds(header.copyableIds, "request IDs")}
          >
            Copy all {fmt.format(header.copyableIds.length)} IDs
          </button>
        </div>
      </header>

      {gridIssues.length > 0 ? (
        <section className="dc-issues" aria-labelledby="dc-issues-heading">
          <div className="dc-issues-head">
            <h2 id="dc-issues-heading" className="display dc-sec-title">
              What we found
            </h2>
            <p className="dc-muted">Flip a switch to count those rows or leave them out. Every page recounts.</p>
          </div>
          <ul className="dc-list">{gridIssues.map(issue => renderIssue(issue))}</ul>
        </section>
      ) : (
        <p className="dc-muted dc-empty">No flagged rows were found in this file.</p>
      )}

      {renderAiChecks()}

      <div className="dc-pair">
        <section className="dc-block" aria-labelledby="dc-about-heading">
          <h2 id="dc-about-heading" className="display dc-sec-title">
            What we read
          </h2>
          <dl className="dc-facts">
            <div>
              <dt>Rows read</dt>
              <dd>{fmt.format(stats.rowsRead)}</dd>
            </div>
            <div>
              <dt>Rows skipped</dt>
              <dd>{fmt.format(stats.rowsSkipped)}</dd>
            </div>
            <div>
              <dt>{stats.daysCount === 1 ? "Day" : "Days"} covered</dt>
              <dd>
                {fmt.format(stats.daysCount)} <span className="dc-fact-sub">{stats.daysLabel}</span>
              </dd>
            </div>
            <div>
              <dt>Largest agency</dt>
              <dd>
                {stats.topAgency ? (
                  <>
                    {stats.topAgency.sharePct}% <span className="dc-fact-sub">{stats.topAgency.name.toLowerCase()}</span>
                  </>
                ) : (
                  "No share yet"
                )}
              </dd>
            </div>
          </dl>
          <div className="dc-assumption">
            <span className="dc-assumption-label">Our assumption</span>
            <p>
              <strong>&ldquo;Today&rdquo; is {stats.asOfFormatted}</strong>
              {stats.asOfReason ? ` — ${stats.asOfReason}.` : "."} Requests with no closed date are aged up to this date
              as a working assumption.
            </p>
          </div>
        </section>

        <section className="dc-block" aria-labelledby="dc-limits-heading">
          <h2 id="dc-limits-heading" className="display dc-sec-title">
            What this file can&apos;t tell you
          </h2>
          {view.limits.length > 0 ? (
            <ul className="dc-limits">
              {view.limits.map(limit => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          ) : (
            <p className="dc-muted">No extra sampling limits were reported for this file.</p>
          )}
        </section>
      </div>

      {view.skippedRows.length > 0 && (
        <section className="dc-block dc-block-wide" aria-labelledby="dc-skipped-heading">
          <div className="dc-skipped-head">
            <h2 id="dc-skipped-heading" className="display dc-sec-title">
              {fmt.format(view.skippedRows.length)} {view.skippedRows.length === 1 ? "line" : "lines"} could not be read
            </h2>
            {skippedIssue && (
              <button
                type="button"
                className="dc-pill"
                onClick={() => copyIds(skippedIssue.requestIds.map(String), "line numbers")}
              >
                Copy {fmt.format(view.skippedRows.length)} line numbers
              </button>
            )}
          </div>
          {skippedIssue && <p className="dc-issue-desc">{skippedIssue.explanation}</p>}
          {view.skippedGroups.length > 0 && (
            <ul className="dc-skipped-groups">
              {view.skippedGroups.map(group => (
                <li key={group.reason}>
                  <strong>{fmt.format(group.count)}</strong> {group.count === 1 ? "row" : "rows"}: {group.reason}
                </li>
              ))}
            </ul>
          )}
          <div className={skippedAll ? "dc-table-scroll" : undefined}>
            <table className="dc-table">
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {skippedShown.map(row => (
                  <tr key={`${row.line}-${row.reason}`}>
                    <td>{fmt.format(row.line)}</td>
                    <td>{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {view.skippedRows.length > PREVIEW_ROWS && (
            <button type="button" className="dc-link-btn" aria-expanded={skippedAll} onClick={() => setSkippedAll(open => !open)}>
              {skippedAll ? "Show fewer" : `Show all ${fmt.format(view.skippedRows.length)}`}
            </button>
          )}
        </section>
      )}

      {view.clearIssues.length > 0 && (
        <p className="dc-foot">Checks with 0 rows found: {view.clearIssues.map(i => i.label).join(", ")}.</p>
      )}
    </main>
  );
}
