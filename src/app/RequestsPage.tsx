import {useMemo, useState, type CSSProperties} from "react";
import {AGENCY_NAMES} from "../contract";
import "./requests.css";
import {fmt, formatDay} from "./morning";
import type {PageProps} from "./pageTypes";
import {
  DEFAULT_QUERY,
  PAGE_SIZE,
  agencyOptions,
  boroughOptions,
  daysOpen,
  filterRequests,
  isOpenRequest,
  shortDay,
  type RequestQuery,
  type SortKey,
  type StateFilter,
} from "./requestsView";

const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};

const STATE_OPTIONS: ReadonlyArray<{value: StateFilter; label: string}> = [
  {value: "all", label: "All"},
  {value: "open", label: "Open (no closed date)"},
  {value: "closed", label: "Closed"},
];

const SORT_OPTIONS: ReadonlyArray<{value: SortKey; label: string}> = [
  {value: "newest", label: "Newest"},
  {value: "oldest", label: "Oldest"},
  {value: "longest-open", label: "Longest open"},
];

function titleBorough(name: string): string {
  if (!name || /^no borough/i.test(name)) return "No borough";
  return name
    .toLowerCase()
    .replace(/(^|[\s/-])(\w)/g, (_, gap: string, ch: string) => gap + ch.toUpperCase());
}

export function RequestsPage({summary, requests, onNotReady}: PageProps) {
  const [query, setQuery] = useState<RequestQuery>(DEFAULT_QUERY);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const boroughs = useMemo(() => boroughOptions(requests), [requests]);
  const agencies = useMemo(() => agencyOptions(requests), [requests]);
  const matching = useMemo(() => filterRequests(requests, query), [requests, query]);
  const shown = useMemo(() => matching.slice(0, limit), [matching, limit]);
  const asOf = summary.source.asOf;

  /** Any filter or sort change starts the list again from the first 100 rows. */
  const update = (patch: Partial<RequestQuery>) => {
    setQuery(prev => ({...prev, ...patch}));
    setLimit(PAGE_SIZE);
  };
  const filtersOn = query.search.trim() !== "" || query.borough !== null || query.agency !== null || query.state !== "all";
  const remaining = matching.length - shown.length;

  return (
    <main className="requests-page" aria-labelledby="requests-title">
      <header className="rq-top">
        <span className="rq-brand">City 311 Islands</span>
        <span className="rq-meta">
          {summary.source.name} · {fmt.format(summary.source.rowsRead)} rows · as of {formatDay(asOf)}
        </span>
      </header>

      <section className="rq-hero">
        <p className="rq-kicker">All requests</p>
        <h1 id="requests-title" className="display rq-headline">
          Every request, one row each.
        </h1>
        <div className="rq-explain">
          <p>Search by request number, complaint type or department. Then narrow by borough, and by whether the request has a closed date.</p>
          <p>Rows come straight from the file. Nothing here is estimated.</p>
        </div>
      </section>

      <section className="rq-section" aria-labelledby="rq-find">
        <div className="rq-section-head">
          <p className="rq-index">01 · Find</p>
          <h2 id="rq-find" className="display rq-question">
            Narrow the list
          </h2>
        </div>

        <div className="rq-controls">
          <div className="rq-search">
            <label htmlFor="rq-search-input" className="rq-label">
              Search requests
            </label>
            <input
              id="rq-search-input"
              type="search"
              className="rq-input"
              placeholder="Request number, complaint or department"
              value={query.search}
              onChange={e => update({search: e.target.value})}
              autoComplete="off"
            />
          </div>
          <div className="rq-sort" role="group" aria-label="Sort by">
            {SORT_OPTIONS.map(option => (
              <button
                key={option.value}
                type="button"
                className="rq-pill"
                aria-pressed={query.sort === option.value}
                onClick={() => update({sort: option.value})}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rq-filters">
          <div className="rq-filter-row" role="group" aria-label="Borough">
            <span className="rq-filter-name">Borough</span>
            <div className="rq-pills">
              <button
                type="button"
                className="rq-pill"
                aria-pressed={query.borough === null}
                onClick={() => update({borough: null})}
              >
                All boroughs
              </button>
              {boroughs.map(name => (
                <button
                  key={name}
                  type="button"
                  className="rq-pill"
                  aria-pressed={query.borough === name}
                  onClick={() => update({borough: name})}
                >
                  <span
                    className="rq-dot"
                    aria-hidden="true"
                    style={{"--c": BOROUGH_COLOR[name] ?? "var(--ink-2)"} as CSSProperties}
                  />
                  {titleBorough(name)}
                </button>
              ))}
            </div>
          </div>

          <div className="rq-filter-row" role="group" aria-label="Department">
            <span className="rq-filter-name">Department</span>
            <div className="rq-pills">
              <button
                type="button"
                className="rq-pill"
                aria-pressed={query.agency === null}
                onClick={() => update({agency: null})}
              >
                All departments
              </button>
              {agencies.map(code => (
                <button
                  key={code}
                  type="button"
                  className="rq-pill"
                  aria-pressed={query.agency === code}
                  title={AGENCY_NAMES[code] ?? code}
                  onClick={() => update({agency: code})}
                >
                  {AGENCY_NAMES[code] ?? code}
                </button>
              ))}
            </div>
          </div>

          <div className="rq-filter-row" role="group" aria-label="Closed date">
            <span className="rq-filter-name">Status</span>
            <div className="rq-pills">
              {STATE_OPTIONS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  className="rq-pill"
                  aria-pressed={query.state === option.value}
                  onClick={() => update({state: option.value})}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="rq-section" aria-labelledby="rq-list">
        <div className="rq-section-head">
          <p className="rq-index">02 · Requests</p>
          <h2 id="rq-list" className="display rq-question" aria-live="polite">
            {fmt.format(matching.length)} of {fmt.format(requests.length)} requests match
          </h2>
        </div>
        <div className="rq-count-line">
          <p className="rq-count">
            {matching.length === 0
              ? "Nothing matches these filters."
              : `Showing ${fmt.format(shown.length)} of ${fmt.format(matching.length)}, sorted ${SORT_OPTIONS.find(o => o.value === query.sort)?.label.toLowerCase()}.`}
          </p>
          {filtersOn && (
            <button type="button" className="rq-clear" onClick={() => {
              setQuery(DEFAULT_QUERY);
              setLimit(PAGE_SIZE);
            }}>
              Clear filters
            </button>
          )}
        </div>

        <div className="rq-table-wrap">
          <table className="rq-table">
            <caption className="rq-sr">Requests in the file, one per row. Select a row for its detail.</caption>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Complaint type</th>
                <th scope="col">Department</th>
                <th scope="col">Borough</th>
                <th scope="col">Created</th>
                <th scope="col">Closed</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(item => {
                const open = isOpenRequest(item);
                const age = open ? daysOpen(item, asOf) : null;
                return (
                  <tr
                    key={item.id}
                    className="rq-row"
                    onClick={() => onNotReady("The request detail comes with the proof drawer.")}
                  >
                    <td className="rq-id" data-label="Request">
                      <button type="button" className="rq-id-button">
                        {item.id}
                      </button>
                    </td>
                    <td className="rq-problem" data-label="Complaint type">
                      {item.problem || "Not given"}
                    </td>
                    <td className="rq-agency" data-label="Department" title={AGENCY_NAMES[item.agency] ?? item.agency}>
                      {AGENCY_NAMES[item.agency] ?? item.agency}
                    </td>
                    <td className="rq-boro" data-label="Borough">
                      <span
                        className="rq-dot"
                        aria-hidden="true"
                        style={{"--c": BOROUGH_COLOR[item.borough] ?? "var(--ink-2)"} as CSSProperties}
                      />
                      {titleBorough(item.borough)}
                    </td>
                    <td className="rq-created" data-label="Created">
                      {shortDay(item.created)}
                    </td>
                    <td className="rq-closed" data-label="Closed">
                      {open ? (
                        <span className="rq-open">
                          No closed date{age === null ? "" : ` · ${fmt.format(age)} ${age === 1 ? "day" : "days"}`}
                        </span>
                      ) : (
                        shortDay(item.closed)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {remaining > 0 && (
          <div className="rq-more">
            <button type="button" className="rq-more-button" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show {fmt.format(Math.min(PAGE_SIZE, remaining))} more
            </button>
            <span className="rq-more-note">{fmt.format(remaining)} left to show</span>
          </div>
        )}
      </section>

      <p className="rq-foot">
        Requests with no borough given show as “No borough”. They are left out when a borough is chosen.
        Requests with a closed date before they were created are shown as they are in the file.
      </p>
    </main>
  );
}
