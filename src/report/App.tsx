import {AGENCY_NAMES} from "../contract";
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import {
  CitizenApiError,
  createComplaint,
  getComplaintTimeline,
  type ComplaintStatus,
  type PublicComplaintTimeline,
} from "../citizen/api";
import {animateStaggerReveal, prefersReducedMotion} from "../citizen/motion";
import {AREAS, areaFromSlug, tilesFor, type Area, type ProblemTile} from "./areas";
import {
  addToHistory,
  loadHistory,
  loadSession,
  maskPhone,
  saveSession,
  type MyComplaint,
  type Session,
} from "./store";

type Route = {kind: "report"} | {kind: "history"} | {kind: "complaint"; ref: string} | {kind: "sent"; ref: string};

function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, "");
  const [head, arg] = path.split("/");
  if (head === "history") return {kind: "history"};
  if (head === "c" && arg) return {kind: "complaint", ref: decodeURIComponent(arg)};
  if (head === "sent" && arg) return {kind: "sent", ref: decodeURIComponent(arg)};
  return {kind: "report"};
}

function go(route: Route) {
  const hash =
    route.kind === "history" ? "#/history" : route.kind === "complaint" ? `#/c/${route.ref}` : route.kind === "sent" ? `#/sent/${route.ref}` : "#/report";
  if (window.location.hash !== hash) window.location.hash = hash;
}

const STATUS_LABEL: Record<ComplaintStatus, string> = {
  received: "Received",
  with_department: "With department",
  closed: "Closed",
};
const STEPS: ComplaintStatus[] = ["received", "with_department", "closed"];

function timeAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString(undefined, {day: "numeric", month: "short"});
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"});
}

/* Reveal the screen's [data-in] pieces whenever the screen changes. */
function useReveal(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => animateStaggerReveal(ref.current, "[data-in]"), [key]);
  return ref;
}

/* ---------------- Sign in: phone, then a demo code that fills itself ---------------- */

function SignIn({area, onArea, onDone}: {area: Area | null; onArea: (a: Area) => void; onDone: (phone: string) => void}) {
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ref = useReveal(stage);
  const digits = phone.replace(/\D/g, "");

  function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!area) {
      setError("Pick your area first.");
      return;
    }
    if (digits.length < 10 || digits.length > 12) {
      setError("Enter a 10-digit mobile number.");
      return;
    }
    setError(null);
    setStage("code");
  }

  // Demo: the code types itself in, then signs in.
  useEffect(() => {
    if (stage !== "code") return;
    const target = String(Math.floor(100000 + Math.random() * 900000));
    const fast = prefersReducedMotion();
    const timers: number[] = [];
    for (let i = 1; i <= 6; i++) {
      timers.push(window.setTimeout(() => setCode(target.slice(0, i)), (fast ? 150 : 900) + i * (fast ? 30 : 170)));
    }
    timers.push(window.setTimeout(() => onDone(digits), fast ? 600 : 2350));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [stage, digits, onDone]);

  return (
    <div className="r-screen r-signin" ref={ref}>
      <AreaBadge area={area} />
      {stage === "phone" ? (
        <form className="r-stack" onSubmit={sendCode} noValidate>
          <h1 className="r-title" data-in>
            Report a problem
            <br />
            <span className="r-title-soft">in two taps.</span>
          </h1>
          <p className="r-lead" data-in>
            Sign in with your mobile number. You can follow every report you make.
          </p>
          {!area && (
            <div className="r-field" data-in>
              <span className="r-label">Your area</span>
              <div className="r-chips">
                {AREAS.map(a => (
                  <button type="button" key={a.slug} className="r-chip" style={{"--accent": a.accent} as React.CSSProperties} onClick={() => onArea(a)}>
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="r-field" data-in>
            <span className="r-label">Mobile number</span>
            <input
              className="r-input r-input-big"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="98765 43210"
              value={phone}
              onChange={e => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 14))}
              aria-invalid={Boolean(error)}
            />
          </label>
          {error && (
            <p className="r-error" role="alert">
              {error}
            </p>
          )}
          <button className="r-btn" type="submit" data-in>
            Send code
          </button>
        </form>
      ) : (
        <div className="r-stack">
          <h1 className="r-title" data-in>
            Enter the code
          </h1>
          <p className="r-lead" data-in>
            Sent to {maskPhone(digits)}
          </p>
          <div className="r-otp" data-in aria-label="One-time code" aria-live="polite">
            {Array.from({length: 6}, (_, i) => (
              <span key={i} className={`r-otp-box${code[i] ? " is-filled" : ""}${code.length === i ? " is-next" : ""}`}>
                {code[i] ?? ""}
              </span>
            ))}
          </div>
          <p className={`r-verified${code.length === 6 ? " is-on" : ""}`} aria-live="polite">
            {code.length === 6 ? "Verified. Signing you in…" : " "}
          </p>
          <p className="r-demo-note" data-in>
            Demo: no SMS is sent. The code fills in by itself.
          </p>
          <button className="r-btn-quiet" type="button" onClick={() => {setCode(""); setStage("phone");}}>
            Change number
          </button>
        </div>
      )}
    </div>
  );
}

function AreaBadge({area}: {area: Area | null}) {
  if (!area) return <div className="r-brand">Lookout</div>;
  return (
    <div className="r-brand">
      Lookout
      <span className="r-area" style={{"--accent": area.accent} as React.CSSProperties}>
        <i aria-hidden="true" />
        {area.name}, {area.boroughLabel}
      </span>
    </div>
  );
}

/* ---------------- Report: tiles, then one sheet ---------------- */

function ReportScreen({area, phone, onSent}: {area: Area; phone: string; onSent: (c: MyComplaint) => void}) {
  const tiles = tilesFor(area);
  const [picked, setPicked] = useState<ProblemTile | "other" | null>(null);
  const ref = useReveal("report");

  return (
    <div className="r-screen" ref={ref}>
      <AreaBadge area={area} />
      <h1 className="r-title" data-in>
        What's wrong?
      </h1>
      <p className="r-lead" data-in>
        Most reported in {area.boroughLabel}. Tap one.
      </p>
      <div className="r-tiles">
        {tiles.map(t => (
          <button key={t.type} className="r-tile" data-in onClick={() => setPicked(t)}>
            <span className="r-tile-label">{t.label}</span>
            <span className="r-tile-dept">{t.agencyName}</span>
            <span className="r-tile-bar" aria-hidden="true">
              <i style={{width: `${Math.round(t.share * 100)}%`}} />
            </span>
          </button>
        ))}
      </div>
      <button className="r-other" data-in onClick={() => setPicked("other")}>
        <span className="r-other-plus" aria-hidden="true">+</span>
        <span>
          <span className="r-tile-label">Something else</span>
          <span className="r-tile-dept">Not in the list? Tell us in your own words.</span>
        </span>
      </button>
      <p className="r-foot" data-in>
        Bars: how often each comes up in {area.boroughLabel}, from our sample of 8,000 city requests.
      </p>
      {picked && <Sheet area={area} phone={phone} tile={picked === "other" ? null : picked} onClose={() => setPicked(null)} onSent={onSent} />}
    </div>
  );
}

/* "Something else": a plain-words choice picks the department. "Not sure" goes to the team that runs 311 (Technology & Innovation). */
interface Kind {
  label: string;
  agency: string;
  agencyName: string;
}

const KINDS: Kind[] = [
  {label: "Noise", agency: "NYPD", agencyName: AGENCY_NAMES.NYPD},
  {label: "Street or sidewalk", agency: "DOT", agencyName: AGENCY_NAMES.DOT},
  {label: "Trash or dirt", agency: "DSNY", agencyName: AGENCY_NAMES.DSNY},
  {label: "Water or sewer", agency: "DEP", agencyName: AGENCY_NAMES.DEP},
  {label: "A building or home", agency: "HPD", agencyName: AGENCY_NAMES.HPD},
  {label: "Park or tree", agency: "DPR", agencyName: AGENCY_NAMES.DPR},
  {label: "Not sure", agency: "OTI", agencyName: "the 311 team"},
];

function Sheet({area, phone, tile, onClose, onSent}: {area: Area; phone: string; tile: ProblemTile | null; onClose: () => void; onSent: (c: MyComplaint) => void}) {
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [what, setWhat] = useState("");
  const [kind, setKind] = useState<Kind>(KINDS[KINDS.length - 1]);
  const custom = tile === null;
  const whatText = what.trim().replace(/\s+/g, " ");
  const ready = !custom || whatText.length >= 3;
  // A new kind of problem: the citizen's own words become the problem name, and the kind they pick picks the department
  const sendTo = custom
    ? {type: whatText.length > 80 ? `${whatText.slice(0, 79)}…` : whatText, label: whatText.length > 48 ? `${whatText.slice(0, 47)}…` : whatText, agency: kind.agency, agencyName: kind.agencyName}
    : {type: tile.type, label: tile.label, agency: tile.agency, agencyName: tile.agencyName};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function send() {
    if (!ready) {
      setError("Tell us what's wrong in a few words.");
      return;
    }
    setBusy(true);
    setError(null);
    const where = place.trim() ? `${place.trim()}, ${area.name}` : area.name;
    try {
      const res = await createComplaint({
        complaintType: sendTo.type,
        agency: sendTo.agency,
        borough: area.borough,
        locationText: where,
        description: (custom ? (whatText.length > 80 ? whatText : null) : note.trim() || null),
        occurredAt: null,
        anonymous: false,
        contactName: null,
        contact: phone,
      });
      onSent({
        ref: res.ref,
        pin: res.pin,
        type: sendTo.type,
        label: sendTo.label,
        agency: sendTo.agency,
        agencyName: sendTo.agencyName,
        areaName: where,
        borough: area.borough,
        createdAt: res.createdAt,
      });
    } catch (err) {
      if (err instanceof CitizenApiError && err.status === 429) {
        setError(
          /moments ago|just submitted/i.test(err.message)
            ? "The same report from here was just sent. Add a street or a note so it counts as yours."
            : "Lots of reports at once. Wait a few seconds and tap Send again.",
        );
      } else {
        setError("Couldn't send right now. Check your connection and tap Send again.");
      }
      setBusy(false);
    }
  }

  return (
    <div className="r-sheet-wrap" onClick={e => e.target === e.currentTarget && !busy && onClose()}>
      <div className="r-sheet" ref={panel} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <span className="r-grab" aria-hidden="true" />
        <p className="r-kicker">Goes to {sendTo.agencyName}</p>
        <h2 className="r-sheet-title" id="sheet-title">
          {custom ? "Something else" : tile.label}
        </h2>
        {custom && (
          <>
            <label className="r-field">
              <span className="r-label">What's wrong?</span>
              <textarea
                className="r-input r-textarea"
                rows={2}
                maxLength={300}
                autoFocus
                value={what}
                onChange={e => {
                  setWhat(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. Broken bench at the bus stop"
              />
            </label>
            <div className="r-field">
              <span className="r-label">What is it about?</span>
              <div className="r-kinds" role="radiogroup" aria-label="What is it about?">
                {KINDS.map(k => (
                  <button key={k.label} type="button" role="radio" aria-checked={k === kind} className={k === kind ? "r-kind is-on" : "r-kind"} onClick={() => setKind(k)}>
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        <div className="r-where">
          <span className="r-label">Where</span>
          <div className="r-where-row">
            <input className="r-input" placeholder="Street or landmark (optional)" value={place} onChange={e => setPlace(e.target.value.slice(0, 120))} />
            <span className="r-where-area">{area.name}</span>
          </div>
        </div>
        {!custom && (
        <label className="r-field">
          <span className="r-label">Anything to add? (optional)</span>
          <textarea className="r-input r-textarea" rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Since 10 pm, every night" />
        </label>
        )}
        {error && (
          <p className="r-error" role="alert">
            {error}
          </p>
        )}
        <button className="r-btn" onClick={send} disabled={busy || !ready}>
          {busy ? "Sending…" : "Send report"}
        </button>
        <button className="r-btn-quiet" onClick={onClose} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ---------------- Live timelines ---------------- */

type Timelines = Record<string, PublicComplaintTimeline | undefined>;

function useLiveTimelines(items: MyComplaint[], everyMs: number): {data: Timelines; changed: Set<string>} {
  const [data, setData] = useState<Timelines>({});
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const prev = useRef<Record<string, ComplaintStatus>>({});
  const key = items.map(i => i.ref).join("|");

  useEffect(() => {
    let alive = true;
    const list = items;
    async function tick() {
      const results = await Promise.all(
        list.map(c => getComplaintTimeline(c.ref, c.pin).then(t => [c.ref, t] as const, () => [c.ref, undefined] as const)),
      );
      if (!alive) return;
      const fresh = new Set<string>();
      setData(old => {
        const next = {...old};
        for (const [ref, t] of results) {
          if (!t) continue;
          const before = prev.current[ref];
          if (before && before !== t.status) fresh.add(ref);
          prev.current[ref] = t.status;
          next[ref] = t;
        }
        return next;
      });
      if (fresh.size) setChanged(fresh);
    }
    tick();
    const id = window.setInterval(() => document.visibilityState === "visible" && tick(), everyMs);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, everyMs]);

  return {data, changed};
}

function StatusChip({status, flash}: {status: ComplaintStatus | undefined; flash?: boolean}) {
  if (!status) return <span className="r-status is-loading">Checking…</span>;
  return <span className={`r-status is-${status}${flash ? " is-flash" : ""}`}>{STATUS_LABEL[status]}</span>;
}

function HistoryScreen({items, area}: {items: MyComplaint[]; area: Area}) {
  const {data, changed} = useLiveTimelines(items, 6000);
  const ref = useReveal("history");
  const now = Date.now();
  return (
    <div className="r-screen" ref={ref}>
      <AreaBadge area={area} />
      <h1 className="r-title" data-in>
        My reports
      </h1>
      {items.length === 0 ? (
        <div className="r-empty" data-in>
          <p>Nothing yet. Reports you send from this phone show up here, and update on their own.</p>
          <button className="r-btn" onClick={() => go({kind: "report"})}>
            Report a problem
          </button>
        </div>
      ) : (
        <ul className="r-list">
          {items.map(c => (
            <li key={c.ref} data-in>
              <button className="r-item" onClick={() => go({kind: "complaint", ref: c.ref})}>
                <span className="r-item-top">
                  <span className="r-item-ref">{c.ref}</span>
                  <StatusChip status={data[c.ref]?.status} flash={changed.has(c.ref)} />
                </span>
                <span className="r-item-title">{c.label}</span>
                <span className="r-item-meta">
                  {c.agencyName} · {c.areaName} · {timeAgo(c.createdAt, now)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ComplaintScreen({item, area, fresh}: {item: MyComplaint | undefined; area: Area; fresh: boolean}) {
  const items = item ? [item] : [];
  const {data, changed} = useLiveTimelines(items, 4000);
  const ref = useReveal(item?.ref ?? "none");
  if (!item) {
    return (
      <div className="r-screen" ref={ref}>
        <AreaBadge area={area} />
        <h1 className="r-title">Not on this phone</h1>
        <p className="r-lead">This report was sent from another phone or number.</p>
        <button className="r-btn" onClick={() => go({kind: "history"})}>
          My reports
        </button>
      </div>
    );
  }
  const t = data[item.ref];
  const status = t?.status;
  const reached = status ? STEPS.indexOf(status) : 0;
  const eventAt = (s: ComplaintStatus) => [...(t?.events ?? [])].reverse().find(e => e.status === s)?.at;

  return (
    <div className="r-screen" ref={ref}>
      <AreaBadge area={area} />
      {fresh && (
        <div className="r-sent" data-in>
          <span className="r-tick" aria-hidden="true">
            ✓
          </span>
          Report sent
        </div>
      )}
      <p className="r-kicker" data-in>
        Your reference
      </p>
      <p className="r-ref" data-in>
        {item.ref}
      </p>
      <h1 className="r-title r-title-sm" data-in>
        {item.label}
      </h1>
      <p className="r-lead" data-in>
        {item.agencyName} Department · {item.areaName}
      </p>

      <ol className="r-steps" data-in aria-label="Progress">
        {STEPS.map((s, i) => {
          const done = status ? i <= reached : i === 0;
          const at = eventAt(s);
          return (
            <li key={s} className={`r-step${done ? " is-done" : ""}${i === reached && changed.has(item.ref) ? " is-flash" : ""}`}>
              <span className="r-dot" aria-hidden="true" />
              <span className="r-step-text">
                <b>{STATUS_LABEL[s]}</b>
                <small>
                  {done && at
                    ? clockTime(at)
                    : s === "with_department"
                      ? `Waiting for ${item.agencyName} to pick it up`
                      : s === "closed"
                        ? "The department marks it done"
                        : ""}
                </small>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="r-live" data-in>
        <i aria-hidden="true" /> Updates here on its own
      </p>

      <div className="r-actions" data-in>
        <button className="r-btn" onClick={() => go({kind: "report"})}>
          Report another
        </button>
        <button className="r-btn-quiet" onClick={() => go({kind: "history"})}>
          All my reports
        </button>
      </div>
    </div>
  );
}

/* ---------------- Shell ---------------- */

export function ReportApp() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [area, setArea] = useState<Area | null>(() => {
    const fromQr = areaFromSlug(new URLSearchParams(window.location.search).get("area"));
    return fromQr ?? areaFromSlug(loadSession()?.area);
  });
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const [history, setHistory] = useState<MyComplaint[]>(() => (session ? loadHistory(session.phone) : []));

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // A new QR code moves a signed-in phone to that area.
  useEffect(() => {
    if (session && area && session.area !== area.slug) {
      const next = {...session, area: area.slug};
      saveSession(next);
      setSession(next);
    }
  }, [area, session]);

  useEffect(() => {
    window.scrollTo({top: 0});
  }, [route]);

  const signIn = useCallback(
    (phone: string) => {
      if (!area) return;
      const s = {phone, area: area.slug};
      saveSession(s);
      setSession(s);
      setHistory(loadHistory(phone));
      go({kind: "report"});
    },
    [area],
  );

  if (!session || !area) {
    return (
      <main className="r-app">
        <SignIn area={area} onArea={setArea} onDone={signIn} />
      </main>
    );
  }

  const onSent = (c: MyComplaint) => {
    setHistory(addToHistory(session.phone, c));
    go({kind: "sent", ref: c.ref});
  };

  const tab = route.kind === "report" ? "report" : "history";

  return (
    <main className="r-app has-tabs">
      {route.kind === "report" && <ReportScreen area={area} phone={session.phone} onSent={onSent} />}
      {route.kind === "history" && <HistoryScreen items={history} area={area} />}
      {(route.kind === "complaint" || route.kind === "sent") && (
        <ComplaintScreen key={route.ref} item={history.find(c => c.ref === route.ref)} area={area} fresh={route.kind === "sent"} />
      )}
      <nav className="r-tabs" aria-label="Sections">
        <button className={tab === "report" ? "is-on" : ""} aria-current={tab === "report" ? "page" : undefined} onClick={() => go({kind: "report"})}>
          Report
        </button>
        <button className={tab === "history" ? "is-on" : ""} aria-current={tab === "history" ? "page" : undefined} onClick={() => go({kind: "history"})}>
          My reports{history.length ? <span className="r-count">{history.length}</span> : null}
        </button>
      </nav>
      <button
        className="r-signout"
        onClick={() => {
          saveSession(null);
          setSession(null);
          setHistory([]);
        }}
      >
        Sign out {maskPhone(session.phone)}
      </button>
    </main>
  );
}
