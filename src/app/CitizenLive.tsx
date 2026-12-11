import {useEffect, useRef, useState, type CSSProperties} from "react";
import {
  CitizenApiError,
  listRecentComplaints,
  setComplaintStatus,
  type AnalystComplaintItem,
  type ComplaintStatus,
} from "../citizen/api";
import {AGENCY_NAMES} from "../contract";
import {formatProblemLabel} from "../citizen/catalog";
import {fmt} from "./morning";

/* All Requests, Live: reports sent from the phone page, in the same layout as the file's list.
   Never mixed into the file's rows, so the file's figures stay the file's.
   Needs the staff key (same one as the desk), kept for this tab only. Phone numbers are never shown. */

const KEY_STORE = "city311.desk.key";
const EVERY_MS = 4000;
const BOROUGH_COLOR: Record<string, string> = {
  BRONX: "var(--boro-bronx)",
  BROOKLYN: "var(--boro-brooklyn)",
  MANHATTAN: "var(--boro-manhattan)",
  QUEENS: "var(--boro-queens)",
  "STATEN ISLAND": "var(--boro-staten)",
};
const LABEL: Record<ComplaintStatus, string> = {received: "Received", with_department: "With department", closed: "Closed"};

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString(undefined, {day: "numeric", month: "short"});
}

function titleBorough(b: string) {
  return b.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

/** A typed-in problem keeps the citizen's words; a list problem gets its readable name. */
function problemName(type: string) {
  return /[a-z]/.test(type) && !/ - |\//.test(type) ? type : formatProblemLabel(type);
}

export function CitizenLive() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY_STORE) ?? "");
  const [draft, setDraft] = useState("");
  const [items, setItems] = useState<AnalystComplaintItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(Date.now());
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    async function load() {
      try {
        const list = await listRecentComplaints(undefined, key);
        if (!alive) return;
        if (seen.current) {
          const added = list.filter(c => !seen.current!.has(c.ref)).map(c => c.ref);
          if (added.length) setFresh(new Set(added));
        }
        seen.current = new Set(list.map(c => c.ref));
        setItems(list);
        setError(null);
        setNow(Date.now());
      } catch (err) {
        if (!alive) return;
        if (err instanceof CitizenApiError && (err.status === 401 || err.status === 503)) {
          sessionStorage.removeItem(KEY_STORE);
          seen.current = null;
          setItems(null);
          setKey("");
          setError(err.status === 401 ? "That key didn't work." : "The server has no staff key set.");
        } else {
          setError("Can't reach the server. Trying again…");
        }
      }
    }
    load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), EVERY_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [key]);

  async function move(ref: string, status: ComplaintStatus) {
    setBusy(ref);
    try {
      const t = await setComplaintStatus(ref, status, undefined, key);
      setItems(list => (list ?? []).map(c => (c.ref === ref ? {...c, status: t.status, closedAt: t.closedAt} : c)));
    } catch {
      setError("Couldn't change that status. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const all = items ?? [];
  const count = (s: ComplaintStatus) => all.filter(c => c.status === s).length;
  const figure = (n: number) => (items === null ? "–" : fmt.format(n));

  return (
    <>
      <dl className="rq-stats" aria-live="polite">
        <div>
          <dt>Sent from phones</dt>
          <dd className="display">{figure(all.length)}</dd>
        </div>
        <div className="is-open">
          <dt>Received, not yet sent on</dt>
          <dd className="display">{figure(count("received"))}</dd>
        </div>
        <div>
          <dt>With department</dt>
          <dd className="display">{figure(count("with_department"))}</dd>
        </div>
        <div>
          <dt>Closed</dt>
          <dd className="display">{figure(count("closed"))}</dd>
        </div>
      </dl>

      <section className="rq-card lv-card" aria-label="Reports from phones">
        <div className="rq-list-head">
          <p className="rq-count" aria-live="polite">
            {!key ? "Staff only" : items === null ? "Loading…" : `${fmt.format(all.length)} reports · newest first · updates on its own`}
          </p>
          {error && key && <p className="lv-error">{error}</p>}
        </div>

        {!key ? (
          <form
            className="lv-gate"
            onSubmit={e => {
              e.preventDefault();
              const k = draft.trim();
              if (!k) return;
              sessionStorage.setItem(KEY_STORE, k);
              setDraft("");
              setError(null);
              setKey(k);
            }}
          >
            <p className="display lv-gate-title">Enter the staff key to see live reports.</p>
            <div className="lv-gate-row">
              <input
                className="lv-key"
                type="password"
                autoComplete="off"
                placeholder="Staff key"
                aria-label="Staff key"
                value={draft}
                onChange={e => setDraft(e.target.value)}
              />
              <button className="lv-go" type="submit" disabled={!draft.trim()}>
                Show live reports
              </button>
            </div>
            {error && <p className="lv-error" role="alert">{error}</p>}
          </form>
        ) : (
          <div className="rq-scroll rq-list">
            <table className="rq-table">
              <caption className="rq-sr">Reports sent from the phone page, newest first.</caption>
              <colgroup>
                <col className="rq-col-id" />
                <col className="rq-col-problem" />
                <col className="lv-col-where" />
                <col className="rq-col-created" />
                <col className="lv-col-status" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Report</th>
                  <th scope="col">Complaint · department</th>
                  <th scope="col">Where</th>
                  <th scope="col">Sent</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {all.map(c => {
                  const dept = AGENCY_NAMES[c.agency] ?? c.agency;
                  return (
                    <tr key={c.ref} className={`rq-row lv-row${fresh.has(c.ref) ? " is-new" : ""}`}>
                      <td className="rq-id lv-ref">{c.ref}</td>
                      <td className="rq-problem">
                        <span className="rq-problem-main" title={c.description ?? c.complaintType}>{problemName(c.complaintType)}</span>
                        <span className="rq-problem-sub">{dept}</span>
                      </td>
                      <td className="rq-boro">
                        <span className="rq-dot" aria-hidden="true" style={{"--c": BOROUGH_COLOR[c.borough] ?? "var(--ink-2)"} as CSSProperties} />
                        <span className="lv-where">{c.locationText ?? titleBorough(c.borough)}</span>
                      </td>
                      <td className="rq-created">{ago(c.createdAt, now)}</td>
                      <td className="lv-state">
                        <span className={`rq-tag lv-tag is-${c.status}`}>{LABEL[c.status]}</span>
                        {c.status === "received" && (
                          <button className="lv-act" disabled={busy === c.ref} onClick={() => move(c.ref, "with_department")}>
                            Send to {dept} →
                          </button>
                        )}
                        {c.status === "with_department" && (
                          <button className="lv-act is-quiet" disabled={busy === c.ref} onClick={() => move(c.ref, "closed")}>
                            Close it
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {items !== null && all.length === 0 && <p className="rq-empty">No reports yet. Scan a code on the QR page and send one.</p>}
          </div>
        )}
      </section>
    </>
  );
}
