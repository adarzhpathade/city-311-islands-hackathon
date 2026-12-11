import {useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent} from "react";
import {AGENCY_NAMES, type Request} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {CitizenApiError, getComplaintTimeline, type PublicComplaintTimeline} from "../api";
import {formatProblemLabel} from "../catalog";
import {StatusTimeline} from "../components/StatusTimeline";
import {WhatToExpect} from "../components/WhatToExpect";
import {
  computeExpectations,
  deriveSampleWindow,
  formatDuration,
  lookupReal311Request,
  titleBorough,
  type Real311TrackResult,
  formatAsOf,
} from "../expectations";
import {loadSavedComplaints} from "../storage";

interface Props {
  requests: Request[];
  loadingData: boolean;
  initialQuery?: string;
}

type LookupView =
  | {kind: "citizen"; data: PublicComplaintTimeline}
  | {kind: "nyc311"; data: Real311TrackResult};

function isNumeric311Id(value: string): boolean {
  return /^#?\d{5,12}$/.test(value.trim());
}

export function TrackScreen({requests, loadingData, initialQuery}: Props) {
  const [query, setQuery] = useState(initialQuery ?? "");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupView | null>(null);

  const windowStats = useMemo(() => deriveSampleWindow(requests), [requests]);
  const looksLike311 = isNumeric311Id(query);

  const runLookup = useCallback(
    async (rawQuery: string, rawPin: string) => {
      const cleanQuery = rawQuery.trim();
      if (!cleanQuery) {
        setError("Enter a citizen reference (e.g. C-2026-0001) or a NYC 311 request number.");
        setResult(null);
        return;
      }

      setError(null);

      if (isNumeric311Id(cleanQuery)) {
        if (requests.length === 0) return;
        const found = lookupReal311Request(
          requests,
          cleanQuery,
          windowStats.asOf,
          windowStats.dayCount,
        );
        if (!found) {
          setResult(null);
          setError(
            `No request #${cleanQuery.replace(/^#/, "")} found in the 8,000-row August 311 sample.`,
          );
          return;
        }
        setResult({kind: "nyc311", data: found});
        return;
      }

      const cleanRef = cleanQuery.toUpperCase();
      let resolvedPin = rawPin.trim().toUpperCase();
      if (!resolvedPin) {
        const saved = loadSavedComplaints().find(item => item.ref === cleanRef);
        if (saved) {
          resolvedPin = saved.pin;
          setPin(saved.pin);
        }
      }

      if (!resolvedPin) {
        setResult(null);
        setError("Enter the 6-character tracking PIN for this citizen report.");
        return;
      }

      setLoading(true);
      try {
        const timeline = await getComplaintTimeline(cleanRef, resolvedPin);
        setResult({kind: "citizen", data: timeline});
      } catch (err) {
        setResult(null);
        if (err instanceof CitizenApiError) {
          setError(err.message);
        } else {
          setError("Could not look up that reference right now.");
        }
      } finally {
        setLoading(false);
      }
    },
    [requests, windowStats.asOf, windowStats.dayCount],
  );

  // Auto-resolve initial ?q= query once data loads (or from saved device PIN)
  useEffect(() => {
    if (!initialQuery) return;
    setQuery(initialQuery);
    if (isNumeric311Id(initialQuery)) {
      if (requests.length > 0) {
        void runLookup(initialQuery, "");
      }
      return;
    }
    const saved = loadSavedComplaints().find(
      item => item.ref === initialQuery.trim().toUpperCase(),
    );
    if (saved) {
      setPin(saved.pin);
      void runLookup(saved.ref, saved.pin);
    }
  }, [initialQuery, requests.length, runLookup]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runLookup(query, pin);
  }

  const citizenExpectations = useMemo(() => {
    if (result?.kind !== "citizen" || requests.length === 0) return null;
    const isOpen = result.data.status !== "closed";
    const openDays = isOpen
      ? Math.max(
          0,
          Math.round((Date.now() - Date.parse(result.data.createdAt)) / 86_400_000),
        )
      : null;

    return computeExpectations(requests, {
      agency: result.data.agency,
      borough: result.data.borough,
      asOf: windowStats.asOf,
      dayCount: windowStats.dayCount,
      targetOpenAgeDays: openDays,
    });
  }, [result, requests, windowStats]);

  const activeBorough =
    result?.kind === "citizen"
      ? result.data.borough
      : result?.kind === "nyc311"
        ? result.data.request.borough
        : "QUEENS";
  const accent = BOROUGH_COLORS[activeBorough] ?? "#d9623b";

  return (
    <>
      <section className="c-band c-section-pad">
        <div className="c-grid" style={{rowGap: 24, alignItems: "end"}}>
          <div className="c-col-main">
            <span className="c-eyebrow">Track a request</span>
            <h1 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(44px, 5.6vw, 96px)"}}>
              Check where your report stands.
            </h1>
          </div>

          <div className="c-col-side">
            <p className="c-step-hint" style={{margin: "0 0 12px"}}>
              Look up a citizen report with its reference and 6-character PIN, or enter any real NYC
              311 request number from the sample dataset.
            </p>
            <div style={{display: "flex", flexWrap: "wrap", gap: 8}}>
              <button
                type="button"
                className="c-pill c-pill-quiet"
                onClick={() => {
                  setQuery("69945050");
                  setPin("");
                  void runLookup("69945050", "");
                }}
              >
                Try NYC 311 #69945050
              </button>
              <button
                type="button"
                className="c-pill c-pill-quiet"
                onClick={() => {
                  setQuery("C-2026-0001");
                  setPin("K7M4P9");
                  void runLookup("C-2026-0001", "K7M4P9");
                }}
              >
                Try demo C-2026-0001
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="c-full-col c-input-row" style={{paddingTop: 12}}>
            <div className="c-field-group" style={{flex: "1 1 260px"}}>
              <label htmlFor="track-ref" className="c-field-label">
                Reference or NYC 311 request number
              </label>
              <input
                id="track-ref"
                type="text"
                className="c-input c-num"
                placeholder="C-2026-0001 or 69945050"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>

            {!looksLike311 && (
              <div className="c-field-group" style={{flex: "0 1 220px"}}>
                <label htmlFor="track-pin" className="c-field-label">
                  6-character PIN
                </label>
                <input
                  id="track-pin"
                  type="text"
                  className="c-input c-num"
                  maxLength={6}
                  placeholder="e.g. K7M4P9"
                  style={{textTransform: "uppercase", letterSpacing: "0.12em"}}
                  value={pin}
                  onChange={e => setPin(e.target.value.toUpperCase())}
                />
              </div>
            )}

            <button type="submit" className="c-pill c-pill-primary" disabled={loading}>
              {loading ? "Looking up…" : "Track request →"}
            </button>
          </form>

          {error && (
            <div className="c-full-col">
              <div className="c-alert" role="alert">
                {error}
              </div>
            </div>
          )}
        </div>
      </section>

      {result?.kind === "citizen" && (
        <>
          <section
            className="c-band is-boro-wash c-section-pad"
            style={{"--active-boro": accent} as CSSProperties}
          >
            <div className="c-grid" style={{rowGap: 24}}>
              <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "12px 24px", alignItems: "baseline"}}>
                <div>
                  <span className="c-eyebrow">
                    <span className="c-dot" style={{background: accent}} aria-hidden="true" />
                    Citizen complaint · {titleBorough(result.data.borough)}
                  </span>
                  <h2 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(38px, 5vw, 84px)"}}>
                    {result.data.ref} · {formatProblemLabel(result.data.complaintType)}
                  </h2>
                </div>
                <div style={{fontSize: 15, fontWeight: 600}}>
                  {AGENCY_NAMES[result.data.agency] ?? result.data.agency} ({result.data.agency})
                </div>
              </div>

              {(result.data.locationText || result.data.description) && (
                <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", gap: "8px 28px", fontSize: 15}}>
                  {result.data.locationText && (
                    <span>
                      <strong>Location:</strong> {result.data.locationText}
                    </span>
                  )}
                  {result.data.description && (
                    <span>
                      <strong>Details:</strong> {result.data.description}
                    </span>
                  )}
                </div>
              )}

              <div className="c-full-col">
                <StatusTimeline
                  status={result.data.status}
                  createdLabel={result.data.createdAt}
                  closedLabel={result.data.closedAt}
                  events={result.data.events}
                  statusBadgeLabel={
                    result.data.status === "closed"
                      ? "Closed"
                      : result.data.status === "with_department"
                        ? "With department"
                        : "Received"
                  }
                />
              </div>
            </div>
          </section>

          <WhatToExpect
            expectations={citizenExpectations}
            loading={loadingData}
            isOpenRequest={result.data.status !== "closed"}
          />
        </>
      )}

      {result?.kind === "nyc311" && (
        <>
          <section
            className="c-band is-boro-wash c-section-pad"
            style={{"--active-boro": accent} as CSSProperties}
          >
            <div className="c-grid" style={{rowGap: 24}}>
              <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "12px 24px", alignItems: "baseline"}}>
                <div>
                  <span className="c-eyebrow">
                    <span className="c-dot" style={{background: accent}} aria-hidden="true" />
                    NYC 311 Sample Record · {titleBorough(result.data.request.borough)}
                  </span>
                  <h2 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(38px, 5vw, 84px)"}}>
                    #{result.data.request.id} · {formatProblemLabel(result.data.request.problem)}
                  </h2>
                </div>
                <div style={{fontSize: 15, fontWeight: 600}}>
                  {result.data.agencyName} ({result.data.request.agency})
                </div>
              </div>

              <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", gap: "8px 28px", fontSize: 15}}>
                <span>
                  <strong>Recorded status:</strong> {result.data.request.status}
                </span>
                <span>
                  <strong>Created:</strong> <span className="c-num">{result.data.request.created}</span>
                </span>
                <span>
                  <strong>Closed date:</strong>{" "}
                  <span className="c-num">
                    {result.data.isOpen
                      ? `No closed date (as of ${formatAsOf(windowStats.asOf)})`
                      : `${result.data.request.closed} (${formatDuration(result.data.request.elapsed)})`}
                  </span>
                </span>
              </div>

              <div className="c-full-col">
                <StatusTimeline
                  status={result.data.stage}
                  createdLabel={result.data.request.created}
                  closedLabel={result.data.request.closed || null}
                  statusBadgeLabel={
                    result.data.isOpen
                      ? `still open · ${result.data.openDays ?? "—"} days`
                      : "Closed"
                  }
                />
              </div>
            </div>
          </section>

          <WhatToExpect
            expectations={result.data.expectations}
            loading={loadingData}
            isOpenRequest={result.data.isOpen}
          />
        </>
      )}
    </>
  );
}
