import {useEffect, useMemo, useState, type CSSProperties} from "react";
import {AGENCY_NAMES, type Request} from "../contract";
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
  {value: "all", label: "Any status"},
  {value: "open", label: "No closed date"},
  {value: "closed", label: "Closed"},
];

const SORT_OPTIONS: ReadonlyArray<{value: SortKey; label: string}> = [
  {value: "newest", label: "Newest first"},
  {value: "oldest", label: "Oldest first"},
  {value: "longest-open", label: "Longest open first"},
];

function titleBorough(name: string): string {
  if (!name || /^no borough/i.test(name)) return "No borough";
  return name
    .toLowerCase()
    .replace(/(^|[\s/-])(\w)/g, (_, gap: string, ch: string) => gap + ch.toUpperCase());
}

function agencyName(code: string): string {
  return AGENCY_NAMES[code] ?? code;
}

/** "26.4 hours" / "3.2 days" from a close time in hours. */
function closeTime(hours: number | null): string {
  if (hours === null) return "Not known";
  if (hours < 0) return "Negative (closed before created)";
  if (hours < 48) return `${hours.toFixed(1)} hours`;
  return `${(hours / 24).toFixed(1)} days`;
}

function Dot({borough}: {borough: string}) {
  return (
    <span
      className="rq-dot"
      aria-hidden="true"
      style={{"--c": BOROUGH_COLOR[borough] ?? "var(--ink-2)"} as CSSProperties}
    />
  );
}

export function RequestsPage({summary, requests}: PageProps) {
  const [query, setQuery] = useState<RequestQuery>(DEFAULT_QUERY);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const boroughs = useMemo(() => boroughOptions(requests), [requests]);
  const agencies = useMemo(() => agencyOptions(requests), [requests]);
  const matching = useMemo(() => filterRequests(requests, query), [requests, query]);
  const shown = useMemo(() => matching.slice(0, limit), [matching, limit]);
  const openCount = useMemo(() => matching.filter(isOpenRequest).length, [matching]);
  const asOf = summary.source.asOf;

  /** Data Check flags per request id, so the detail panel can say which checks touch this row. */
  const flagsById = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const issue of summary.trust) {
      for (const id of issue.requestIds) {
        const list = map.get(id) ?? [];
        list.push(issue.label);
        map.set(id, list);
      }
    }
    return map;
  }, [summary.trust]);

  const selected: Request | null = useMemo(
    () => (selectedId === null ? null : requests.find(row => row.id === selectedId) ?? null),
    [requests, selectedId],
  );

  useEffect(() => {
    if (selectedId === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  /** Any filter or sort change starts the list again from the first 100 rows. */
  const update = (patch: Partial<RequestQuery>) => {
    setQuery(prev => ({...prev, ...patch}));
    setLimit(PAGE_SIZE);
  };
  const filtersOn = query.search.trim() !== "" || query.borough !== null || query.agency !== null || query.state !== "all";
  const remaining = matching.length - shown.length;

  return (
    <main className={`requests-page${selected ? " has-detail" : ""}`} aria-labelledby="requests-title">
      <header className="rq-top">
        <div className="rq-title-block">
          <p className="rq-kicker">All requests</p>
          <h1 id="requests-title" className="display rq-title">Every request, one row each.</h1>
        </div>
        <span className="rq-meta">
          {summary.source.name} · {fmt.format(requests.length)} rows · as of {formatDay(asOf)}
        </span>
      </header>

      <dl className="rq-stats" aria-live="polite">
        <div>
          <dt>Matching</dt>
          <dd className="display">
            {fmt.format(matching.length)}
            <span>of {fmt.format(requests.length)}</span>
          </dd>
        </div>
        <div className="is-open">
          <dt>No closed date</dt>
          <dd className="display">{fmt.format(openCount)}</dd>
        </div>
        <div>
          <dt>Closed</dt>
          <dd className="display">{fmt.format(matching.length - openCount)}</dd>
        </div>
        <div>
          <dt>Share with no closed date</dt>
          <dd className="display">
            {matching.length === 0 ? "–" : `${Math.round((openCount / matching.length) * 100)}%`}
          </dd>
        </div>
      </dl>

      <div className="rq-toolbar" role="search">
        <label className="rq-search">
          <span className="rq-sr">Search requests</span>
          <svg viewBox="0 0 20 20" aria-hidden="true" className="rq-search-icon">
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            className="rq-input"
            placeholder="Search number, complaint or department"
            value={query.search}
            onChange={e => update({search: e.target.value})}
            autoComplete="off"
          />
        </label>

        <label className={`rq-select${query.borough !== null ? " is-set" : ""}`}>
          <span className="rq-sr">Borough</span>
          <select value={query.borough ?? ""} onChange={e => update({borough: e.target.value || null})}>
            <option value="">All boroughs</option>
            {boroughs.map(name => (
              <option key={name} value={name}>{titleBorough(name)}</option>
            ))}
          </select>
        </label>

        <label className={`rq-select${query.agency !== null ? " is-set" : ""}`}>
          <span className="rq-sr">Department</span>
          <select value={query.agency ?? ""} onChange={e => update({agency: e.target.value || null})}>
            <option value="">All departments</option>
            {agencies.map(code => (
              <option key={code} value={code}>{agencyName(code)}</option>
            ))}
          </select>
        </label>

        <label className={`rq-select${query.state !== "all" ? " is-set" : ""}`}>
          <span className="rq-sr">Status</span>
          <select value={query.state} onChange={e => update({state: e.target.value as StateFilter})}>
            {STATE_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="rq-select">
          <span className="rq-sr">Sort</span>
          <select value={query.sort} onChange={e => update({sort: e.target.value as SortKey})}>
            {SORT_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {filtersOn && (
          <button
            type="button"
            className="rq-clear"
            onClick={() => {
              setQuery(DEFAULT_QUERY);
              setLimit(PAGE_SIZE);
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="rq-body">
        <div className="rq-table-wrap">
          <table className="rq-table">
            <caption className="rq-sr">Requests in the file, one per row. Select a row to see its detail.</caption>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Complaint · department</th>
                <th scope="col">Borough</th>
                <th scope="col">Created</th>
                <th scope="col">Closed</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(item => {
                const open = isOpenRequest(item);
                const age = open ? daysOpen(item, asOf) : null;
                const isSelected = item.id === selectedId;
                return (
                  <tr
                    key={item.id}
                    className={`rq-row${isSelected ? " is-selected" : ""}`}
                    onClick={() => setSelectedId(isSelected ? null : item.id)}
                  >
                    <td className="rq-id">
                      <button
                        type="button"
                        className="rq-id-button"
                        aria-expanded={isSelected}
                        onClick={event => {
                          event.stopPropagation();
                          setSelectedId(isSelected ? null : item.id);
                        }}
                      >
                        {item.id}
                      </button>
                      {flagsById.has(item.id) && <span className="rq-flag" title="Flagged in Data Check">!</span>}
                    </td>
                    <td className="rq-problem">
                      <span className="rq-problem-main">{item.problem || "Not given"}</span>
                      <span className="rq-problem-sub">{agencyName(item.agency)}</span>
                    </td>
                    <td className="rq-boro">
                      <Dot borough={item.borough} />
                      {titleBorough(item.borough)}
                    </td>
                    <td className="rq-created">{shortDay(item.created)}</td>
                    <td className="rq-closed">
                      {open ? (
                        <span className="rq-open">
                          No closed date{age === null ? "" : ` · ${fmt.format(age)}d`}
                        </span>
                      ) : (
                        <span className="rq-closed-tag">{shortDay(item.closed)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {matching.length === 0 && <p className="rq-empty">Nothing matches these filters.</p>}
          {remaining > 0 && (
            <div className="rq-more">
              <span>
                Showing {fmt.format(shown.length)} of {fmt.format(matching.length)}
              </span>
              <button type="button" className="rq-more-button" onClick={() => setLimit(limit + PAGE_SIZE)}>
                Show {fmt.format(Math.min(PAGE_SIZE, remaining))} more
              </button>
            </div>
          )}
        </div>

        {selected && (
          <aside className="rq-detail" aria-labelledby="rq-detail-title">
            <div className="rq-detail-head">
              <p className="rq-detail-kicker">Request</p>
              <button type="button" className="rq-detail-close" onClick={() => setSelectedId(null)} aria-label="Close detail">
                ×
              </button>
            </div>
            <h2 id="rq-detail-title" className="rq-detail-id">#{selected.id}</h2>
            <p className="rq-detail-problem">{selected.problem || "Complaint type not given"}</p>

            {isOpenRequest(selected) ? (
              <p className="rq-detail-state is-open">
                No closed date
                {daysOpen(selected, asOf) !== null && ` · open ${fmt.format(daysOpen(selected, asOf) ?? 0)} days as of ${formatDay(asOf)}`}
              </p>
            ) : (
              <p className="rq-detail-state">Closed {shortDay(selected.closed)}</p>
            )}

            <dl className="rq-detail-list">
              <div>
                <dt>Department</dt>
                <dd>{agencyName(selected.agency)} <span>({selected.agency})</span></dd>
              </div>
              <div>
                <dt>Borough</dt>
                <dd><Dot borough={selected.borough} />{titleBorough(selected.borough)}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{selected.created || "Not given"}</dd>
              </div>
              <div>
                <dt>Closed</dt>
                <dd>{selected.closed || "No closed date in the file"}</dd>
              </div>
              <div>
                <dt>Status in file</dt>
                <dd>{selected.status || "Not given"}</dd>
              </div>
              <div>
                <dt>Time to close</dt>
                <dd>{isOpenRequest(selected) ? "Still open" : closeTime(selected.elapsed)}</dd>
              </div>
            </dl>

            <div className="rq-detail-checks">
              <p className="rq-detail-sub">Data Check</p>
              {flagsById.has(selected.id) ? (
                <ul>
                  {flagsById.get(selected.id)!.map(label => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              ) : (
                <p>No data problems found for this row.</p>
              )}
            </div>
            <p className="rq-detail-foot">Every value above is copied from row {selected.id} of the file.</p>
          </aside>
        )}
      </div>
    </main>
  );
}
