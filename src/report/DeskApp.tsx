import {useEffect, useRef, useState} from "react";
import {
  CitizenApiError,
  listRecentComplaints,
  setComplaintStatus,
  type AnalystComplaintItem,
  type ComplaintStatus,
} from "../citizen/api";
import {AGENCY_NAMES} from "../contract";
import {formatProblemLabel} from "../citizen/catalog";

/* Staff desk: new reports from the phone page arrive here; one tap moves their status.
   The analyst key is typed in once and kept for this tab only (sessionStorage). */

const KEY_STORE = "city311.desk.key";
const LABEL: Record<ComplaintStatus, string> = {received: "Received", with_department: "With department", closed: "Closed"};

function titleBorough(b: string) {
  return b.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString(undefined, {day: "numeric", month: "short"});
}

export function DeskApp() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY_STORE) ?? "");
  const [draft, setDraft] = useState("");
  const [items, setItems] = useState<AnalystComplaintItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);
  const [now, setNow] = useState(Date.now());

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
          setKey("");
          setError(err.status === 401 ? "That key didn't work." : "The server has no analyst key set.");
        } else {
          setError("Can't reach the server. Retrying…");
        }
      }
    }
    load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), 4000);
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

  if (!key) {
    return (
      <main className="d-app d-gate">
        <form
          className="d-gate-card"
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
          <p className="r-kicker">Lookout · Staff desk</p>
          <h1 className="r-title r-title-sm">Reports from phones</h1>
          <label className="r-field">
            <span className="r-label">Analyst key</span>
            <input className="r-input" type="password" autoComplete="off" value={draft} onChange={e => setDraft(e.target.value)} autoFocus />
          </label>
          {error && <p className="r-error">{error}</p>}
          <button className="r-btn" type="submit">
            Open desk
          </button>
        </form>
      </main>
    );
  }

  const open = (items ?? []).filter(c => c.status !== "closed").length;

  return (
    <main className="d-app">
      <header className="d-head">
        <div>
          <p className="r-kicker">Lookout · Staff desk</p>
          <h1 className="r-title r-title-sm">Reports from phones</h1>
        </div>
        <p className="d-sum">
          <b>{items?.length ?? "–"}</b> in total · <b>{items ? open : "–"}</b> with no closed date
          <span className="r-live">
            <i aria-hidden="true" /> Live
          </span>
        </p>
      </header>
      {error && <p className="r-error">{error}</p>}
      {items && items.length === 0 && <p className="r-lead">No reports yet. Scan a QR code and send one.</p>}
      <ul className="d-list">
        {(items ?? []).map(c => (
          <li key={c.ref} className={`d-row${fresh.has(c.ref) ? " is-new" : ""}`}>
            <div className="d-main">
              <span className="r-item-ref">{c.ref}</span>
              <b className="d-type">{formatProblemLabel(c.complaintType)}</b>
              <span className="d-meta">
                {AGENCY_NAMES[c.agency] ?? c.agency} · {c.locationText ? `${c.locationText}, ` : ""}
                {titleBorough(c.borough)} · {ago(c.createdAt, now)}
              </span>
              {c.description && <span className="d-note">“{c.description}”</span>}
            </div>
            <span className={`r-status is-${c.status}`}>{LABEL[c.status]}</span>
            <div className="d-actions">
              {c.status === "received" && (
                <button className="d-btn" disabled={busy === c.ref} onClick={() => move(c.ref, "with_department")}>
                  Send to {AGENCY_NAMES[c.agency] ?? c.agency}
                </button>
              )}
              {c.status !== "closed" && (
                <button className="d-btn is-quiet" disabled={busy === c.ref} onClick={() => move(c.ref, "closed")}>
                  Close
                </button>
              )}
              {c.status === "closed" && (
                <button className="d-btn is-quiet" disabled={busy === c.ref} onClick={() => move(c.ref, "with_department")}>
                  Reopen
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
