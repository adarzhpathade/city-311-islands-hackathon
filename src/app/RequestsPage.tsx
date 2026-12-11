import {useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject} from "react";
import {AGENCY_NAMES, type Request, type TrustIssue} from "../contract";
import "./requests.css";
import "./proofCard.css";
import {CitizenLive} from "./CitizenLive";
import {fmt, formatDay} from "./morning";
import type {PageProps} from "./pageTypes";
import {
  DEFAULT_QUERY,
  PAGE_SIZE,
  ageShare,
  agencyOptions,
  boroughOptions,
  countMatching,
  daysOpen,
  facetCounts,
  filterRequests,
  isOpenRequest,
  issuesByRequestId,
  oldestOpenDays,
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

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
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

interface MenuOption {
  value: string;
  label: string;
  count?: number;
}

interface PillMenuProps {
  id: string;
  /** Small label before the value, e.g. "Sort". */
  label: string;
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
  /** Ink fill when a filter is set. */
  active?: boolean;
  align?: "left" | "right";
}

/** A pill trigger with a soft listbox popover. Closed by default; arrows, Enter, Home/End and Esc work. */
function PillMenu({id, label, value, options, onChange, active = false, align = "left"}: PillMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const listId = `${id}-list`;
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const current = options[selectedIndex] ?? options[0];

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIndex]?.focus({preventScroll: true});
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
    // Runs once per opening; selectedIndex is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const focusItem = (index: number) => itemRefs.current[index]?.focus({preventScroll: true});

  const pick = (option: MenuOption) => {
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onListKey = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    const index = itemRefs.current.indexOf(document.activeElement as HTMLLIElement);
    const last = options.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusItem(index < 0 ? 0 : Math.min(index + 1, last));
        break;
      case "ArrowUp":
        event.preventDefault();
        focusItem(index < 0 ? last : Math.max(index - 1, 0));
        break;
      case "Home":
        event.preventDefault();
        focusItem(0);
        break;
      case "End":
        event.preventDefault();
        focusItem(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (index >= 0) pick(options[index]);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div className={`rq-menu${align === "right" ? " is-right" : ""}`} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className={`rq-menu-trigger${active ? " is-active" : ""}${open ? " is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(o => !o)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="rq-menu-label">{label}</span>
        <span className="rq-menu-value">{current?.label}</span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className="rq-menu-chev"><path d="M3 4.5l3 3 3-3" /></svg>
      </button>
      {open && (
        <div className="rq-menu-pop">
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={id}
            className="rq-menu-list rq-scroll"
            onKeyDown={onListKey}
          >
            {options.map((option, index) => {
              const selected = option.value === value;
              return (
                <li
                  key={option.value || "all"}
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  ref={el => {
                    itemRefs.current[index] = el;
                  }}
                  className={`rq-menu-item${selected ? " is-selected" : ""}${option.count === 0 ? " is-empty" : ""}`}
                  onClick={() => pick(option)}
                >
                  <span className="rq-menu-item-name">{option.label}</span>
                  {option.count !== undefined && <span className="rq-menu-item-count">{fmt.format(option.count)}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

interface DetailDrawerProps {
  row: Request;
  asOf: string;
  issues: TrustIssue[];
  oldestOpen: number;
  closing: boolean;
  onClose: () => void;
  titleRef: RefObject<HTMLHeadingElement | null>;
}

function DetailDrawer({row, asOf, issues, oldestOpen, closing, onClose, titleRef}: DetailDrawerProps) {
  const open = isOpenRequest(row);
  const age = daysOpen(row, asOf);
  return (
    <aside className={`soft-card rq-drawer${closing ? " is-closing" : ""}`} aria-labelledby="rq-drawer-title">
      <div className="rq-drawer-top">
        <p className="rq-drawer-kicker">Request detail</p>
        <div className="rq-drawer-tools">
          <kbd className="rq-kbd is-static" aria-hidden="true">Esc</kbd>
          <button type="button" className="rq-close" onClick={onClose} aria-label="Close detail">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
          </button>
        </div>
      </div>

      <div className="rq-drawer-body rq-scroll">
        <h2 id="rq-drawer-title" className="display rq-drawer-num" tabIndex={-1} ref={titleRef}>
          <span className="rq-hash">#</span>
          {row.id}
        </h2>
        <p className="display rq-drawer-problem">{row.problem || "Complaint type not given"}</p>
        <p className="rq-drawer-dept">
          {agencyName(row.agency)} <span className="rq-code">{row.agency}</span>
        </p>

        {open ? (
          <section className="rq-state is-open" aria-label="Status">
            <p className="rq-state-label">No closed date</p>
            <p className="display rq-state-figure">
              {age === null ? "Age not known" : <>{fmt.format(age)} <span>days</span></>}
            </p>
            {age !== null && (
              <>
                <p className="rq-state-line">with no closed date as of {formatDay(asOf)}</p>
                <div className="rq-hatch" role="img" aria-label={`Open ${age} days; the oldest open request in the file is ${oldestOpen} days`}>
                  <div className="rq-hatch-fill" style={{width: `${ageShare(age, oldestOpen) * 100}%`}} />
                </div>
                <p className="rq-state-foot">Oldest open request in the file: {fmt.format(oldestOpen)} days.</p>
              </>
            )}
          </section>
        ) : (
          <section className="rq-state is-closed" aria-label="Status">
            <p className="rq-state-label">Closed</p>
            <p className="display rq-state-figure">{closeTime(row.elapsed)}</p>
            <p className="rq-state-line">from created to closed, closed {shortDay(row.closed)}</p>
          </section>
        )}

        <dl className="rq-facts">
          <div>
            <dt>Department</dt>
            <dd>
              {agencyName(row.agency)} <span className="rq-code">{row.agency}</span>
            </dd>
          </div>
          <div>
            <dt>Borough</dt>
            <dd>
              <Dot borough={row.borough} />
              {titleBorough(row.borough)}
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd className="rq-mono">{row.created || "Not given"}</dd>
          </div>
          <div>
            <dt>Closed</dt>
            <dd className={row.closed ? "rq-mono" : undefined}>{row.closed || "No closed date in the file"}</dd>
          </div>
          <div>
            <dt>Status in file</dt>
            <dd>{row.status || "Not given"}</dd>
          </div>
        </dl>

        <section className="rq-checks" aria-labelledby="rq-checks-title">
          <h3 id="rq-checks-title" className="rq-sub">Data Check</h3>
          {issues.length > 0 ? (
            <ul>
              {issues.map((issue, index) => (
                <li key={`${issue.kind}-${index}`}>
                  <span>{issue.label}</span>
                  <span className={`rq-tag${issue.excluded ? " is-excluded" : ""}`}>
                    {issue.excluded ? "Left out of numbers" : "Kept in numbers"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No data problems found for this row.</p>
          )}
        </section>

        <p className="rq-foot">Every value above is copied from row {row.id} of the file.</p>
      </div>
    </aside>
  );
}

export function RequestsPage({summary, requests, proof, onClearProof, onNotReady}: PageProps) {
  /** File: the loaded CSV. Live: reports sent from the phone page. */
  const [source, setSourceState] = useState<"file" | "live">(() => (window.location.hash.toLowerCase() === "#live" ? "live" : "file"));
  // Kept in the address too (#requests or #live), so a refresh stays on the same list
  const setSource = (next: "file" | "live") => {
    setSourceState(next);
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${next === "live" ? "live" : "requests"}`);
  };
  const [query, setQuery] = useState<RequestQuery>(DEFAULT_QUERY);
  const [limit, setLimit] = useState(PAGE_SIZE);
  /** The open drawer. `closing` keeps it mounted while the exit animation runs. */
  const [detail, setDetail] = useState<{id: string; closing: boolean} | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const drawerTitleRef = useRef<HTMLHeadingElement>(null);
  const focusDrawerOnOpen = useRef(false);
  const closeTimer = useRef<number | undefined>(undefined);

  const asOf = summary.source.asOf;
  // With a proof filter on, every list, count and facet works on just those rows. Without one, all rows as before.
  const proofIds = useMemo(() => (proof ? new Set(proof.ids) : null), [proof]);
  const scope = useMemo(
    () => (proofIds ? requests.filter(row => proofIds.has(row.id)) : requests),
    [requests, proofIds],
  );
  const boroughs = useMemo(() => boroughOptions(scope), [scope]);
  const agencies = useMemo(() => agencyOptions(scope), [scope]);
  const matching = useMemo(() => filterRequests(scope, query), [scope, query]);
  const shown = useMemo(() => matching.slice(0, limit), [matching, limit]);
  const openCount = useMemo(() => matching.filter(isOpenRequest).length, [matching]);
  const oldestOpenMatching = useMemo(() => oldestOpenDays(matching, asOf), [matching, asOf]);
  const oldestOpenAll = useMemo(() => oldestOpenDays(scope, asOf), [scope, asOf]);

  // Per-option counts: each facet ignores its own filter, so every option shows what it would give.
  const stateTotals = useMemo(() => facetCounts(scope, query, "state"), [scope, query]);
  const boroughTotals = useMemo(() => facetCounts(scope, query, "borough"), [scope, query]);
  const agencyTotals = useMemo(() => facetCounts(scope, query, "agency"), [scope, query]);
  const boroughAll = useMemo(() => countMatching(scope, query, "borough"), [scope, query]);
  const agencyAll = useMemo(() => countMatching(scope, query, "agency"), [scope, query]);

  const issuesById = useMemo(() => issuesByRequestId(summary.trust), [summary.trust]);
  const rowsById = useMemo(() => new Map(requests.map(row => [row.id, row])), [requests]);
  const selected = detail ? rowsById.get(detail.id) ?? null : null;

  const setRowRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) rowRefs.current.set(id, el);
    else rowRefs.current.delete(id);
  };

  const closeDetail = () => {
    if (!detail || detail.closing) return;
    const id = detail.id;
    const restoreFocus = () => (rowRefs.current.get(id) ?? searchRef.current)?.focus({preventScroll: true});
    if (reducedMotion()) {
      setDetail(null);
      restoreFocus();
      return;
    }
    setDetail({id, closing: true});
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setDetail(null);
      restoreFocus();
    }, 240);
  };

  const openDetail = (id: string) => {
    if (detail && detail.id === id && !detail.closing) {
      closeDetail();
      return;
    }
    window.clearTimeout(closeTimer.current);
    focusDrawerOnOpen.current = true;
    setDetail({id, closing: false});
  };

  useEffect(() => {
    if (focusDrawerOnOpen.current && detail && !detail.closing) {
      focusDrawerOnOpen.current = false;
      drawerTitleRef.current?.focus({preventScroll: true});
    }
  }, [detail]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape" && detail && !detail.closing) {
        closeDetail();
        return;
      }
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // closeDetail reads `detail`, so the listener is rebuilt when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail]);

  /** Any filter or sort change starts the list again from the first 100 rows, at the top. */
  const update = (patch: Partial<RequestQuery>) => {
    setQuery(prev => ({...prev, ...patch}));
    setLimit(PAGE_SIZE);
  };
  useEffect(() => {
    scrollRef.current?.scrollTo({top: 0});
  }, [query]);

  const chips: Array<{key: string; label: string; onRemove: () => void}> = [];
  if (query.search.trim() !== "") {
    chips.push({key: "search", label: `“${query.search.trim()}”`, onRemove: () => update({search: ""})});
  }
  if (query.borough !== null) {
    chips.push({key: "borough", label: titleBorough(query.borough), onRemove: () => update({borough: null})});
  }
  if (query.agency !== null) {
    chips.push({key: "agency", label: agencyName(query.agency), onRemove: () => update({agency: null})});
  }
  if (query.state !== "all") {
    const label = STATE_OPTIONS.find(option => option.value === query.state)?.label ?? query.state;
    chips.push({key: "state", label, onRemove: () => update({state: "all"})});
  }
  const remaining = matching.length - shown.length;
  const drawerOpen = detail !== null && !detail.closing;

  const departmentOptions: MenuOption[] = [
    {value: "", label: "All departments", count: agencyAll},
    ...agencies.map(code => ({value: code, label: agencyName(code), count: agencyTotals.get(code) ?? 0})),
  ];

  return (
    <main className={`requests-page${drawerOpen && source === "file" ? " has-detail" : ""}`} aria-labelledby="requests-title">
      <header className="rq-top">
        <div className="rq-title-block">
          <p className="rq-kicker">{source === "file" ? "All requests" : "All requests · live"}</p>
          <h1 id="requests-title" className="display rq-title">
            {source === "file" ? "Every request, one row each." : "Every report from a phone, as it arrives."}
          </h1>
        </div>
        <div className="rq-top-side">
          <div className="rq-switch lv-switch" role="group" aria-label="Show requests from">
            <button type="button" aria-pressed={source === "file"} onClick={() => setSource("file")}>
              From the file
              <span className="rq-seg-count">{fmt.format(requests.length)}</span>
            </button>
            <button type="button" aria-pressed={source === "live"} onClick={() => setSource("live")}>
              <span className="lv-pulse" aria-hidden="true" />
              Live from phones
            </button>
          </div>
          <span className="rq-meta">
            {source === "file"
              ? `${summary.source.name} · ${fmt.format(requests.length)} rows · as of ${formatDay(asOf)}`
              : "Reports from the phone page · checked every 4 seconds"}
          </span>
        </div>
      </header>

      {source === "live" ? (
        <CitizenLive />
      ) : (
      <>


      {proof && (
        <div className="rq-proof" role="region" aria-label="Rows filter">
          <p className="rq-proof-text">
            {proof.title} · {proof.source}
          </p>
          <div className="rq-proof-actions">
            <button
              type="button"
              className="pill pill-outline"
              onClick={() => {
                navigator.clipboard
                  .writeText(proof.ids.join("\n"))
                  .then(() => onNotReady(`Copied ${fmt.format(proof.ids.length)} request IDs`))
                  .catch(() => onNotReady("Copy did not work in this browser. Select the IDs and copy them by hand."));
              }}
            >
              Copy IDs
            </button>
            <button type="button" className="pill pill-quiet" onClick={() => onClearProof?.()}>
              Clear filter
            </button>
          </div>
        </div>
      )}

      <dl className="rq-stats" aria-live="polite">
        <div>
          <dt>Matching</dt>
          <dd className="display">
            {fmt.format(matching.length)}
            <span>of {fmt.format(scope.length)}</span>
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

      <div className="rq-bars" role="search">
        <div className="rq-bar">
          <div className="rq-search">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="rq-search-icon">
              <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <input
              ref={searchRef}
              id="rq-search-input"
              type="search"
              className="rq-input"
              aria-label="Search requests"
              placeholder="Search number, complaint or department"
              value={query.search}
              onChange={e => update({search: e.target.value})}
              autoComplete="off"
            />
            {query.search === "" ? (
              <kbd className="rq-kbd" aria-hidden="true">/</kbd>
            ) : (
              <button type="button" className="rq-search-clear" aria-label="Clear search" onClick={() => update({search: ""})}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
              </button>
            )}
          </div>

          <div className="rq-switch" role="group" aria-label="Status">
            {STATE_OPTIONS.map(option => (
              <button
                key={option.value}
                type="button"
                aria-pressed={query.state === option.value}
                onClick={() => update({state: option.value})}
              >
                {option.label}
                <span className="rq-seg-count">{fmt.format(stateTotals.get(option.value) ?? 0)}</span>
              </button>
            ))}
          </div>

          <PillMenu
            id="rq-sort"
            label="Sort"
            value={query.sort}
            align="right"
            options={SORT_OPTIONS.map(option => ({value: option.value, label: option.label}))}
            onChange={value => update({sort: value as SortKey})}
          />
        </div>

        <div className="rq-bar">
          <div className="rq-chips" role="group" aria-label="Borough">
            <button
              type="button"
              className="rq-chip"
              aria-pressed={query.borough === null}
              onClick={() => update({borough: null})}
            >
              All boroughs
              <span className="rq-chip-count">{fmt.format(boroughAll)}</span>
            </button>
            {boroughs.map(name => (
              <button
                key={name}
                type="button"
                className="rq-chip"
                aria-pressed={query.borough === name}
                onClick={() => update({borough: name})}
              >
                <Dot borough={name} />
                {titleBorough(name)}
                <span className="rq-chip-count">{fmt.format(boroughTotals.get(name) ?? 0)}</span>
              </button>
            ))}
          </div>

          <PillMenu
            id="rq-dept"
            label="Department"
            value={query.agency ?? ""}
            active={query.agency !== null}
            align="right"
            options={departmentOptions}
            onChange={value => update({agency: value || null})}
          />
        </div>
      </div>

      <section className="rq-card" aria-label="Requests in the file">
        <div className="rq-list-head">
          <p className="rq-count" aria-live="polite">
            {matching.length === 0
              ? "Nothing matches these filters."
              : `Showing ${fmt.format(shown.length)} of ${fmt.format(matching.length)}`}
          </p>
          {chips.length > 0 && (
            <ul className="rq-active" aria-label="Active filters">
              {chips.map(chip => (
                <li key={chip.key}>
                  <button type="button" className="rq-active-chip" onClick={chip.onRemove} aria-label={`Remove filter ${chip.label}`}>
                    {chip.label}
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="rq-clear-all"
                  onClick={() => {
                    setQuery(DEFAULT_QUERY);
                    setLimit(PAGE_SIZE);
                  }}
                >
                  Clear all
                </button>
              </li>
            </ul>
          )}
        </div>

        <div className="rq-scroll rq-list" ref={scrollRef}>
          <table className="rq-table">
            <caption className="rq-sr">Requests in the file, one per row. Select a row to see its detail.</caption>
            <colgroup>
              <col className="rq-col-id" />
              <col className="rq-col-problem" />
              <col className="rq-col-boro" />
              <col className="rq-col-created" />
              <col className="rq-col-status" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Complaint · department</th>
                <th scope="col">Borough</th>
                <th scope="col">Created</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(item => {
                const open = isOpenRequest(item);
                const age = open ? daysOpen(item, asOf) : null;
                const isSelected = detail?.id === item.id && !detail.closing;
                return (
                  <tr
                    key={item.id}
                    className={`rq-row${isSelected ? " is-selected" : ""}`}
                    onClick={() => openDetail(item.id)}
                  >
                    <td className="rq-id">
                      <button type="button" className="rq-id-button" ref={setRowRef(item.id)} aria-expanded={isSelected}>
                        {item.id}
                      </button>
                      {issuesById.has(item.id) && (
                        <span className="rq-flag" title="Flagged in Data Check" aria-label="Flagged in Data Check">!</span>
                      )}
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
                    <td className="rq-state-cell">
                      {open ? (
                        <>
                          <span className="rq-tag is-open">
                            No closed date{age === null ? "" : ` · ${fmt.format(age)}d`}
                          </span>
                          {age !== null && (
                            <span className="rq-age-bar" aria-hidden="true">
                              <span style={{width: `${ageShare(age, oldestOpenMatching) * 100}%`}} />
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="rq-tag is-closed">Closed {shortDay(item.closed)}</span>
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
              <span>{fmt.format(remaining)} more not shown</span>
              <button type="button" className="rq-more-button" onClick={() => setLimit(limit + PAGE_SIZE)}>
                Show {fmt.format(Math.min(PAGE_SIZE, remaining))} more
              </button>
            </div>
          )}
        </div>
      </section>

      {detail && selected && (
        <DetailDrawer
          row={selected}
          asOf={asOf}
          issues={issuesById.get(selected.id) ?? []}
          oldestOpen={oldestOpenAll}
          closing={detail.closing}
          onClose={closeDetail}
          titleRef={drawerTitleRef}
        />
      )}
      </>
      )}
    </main>
  );
}
