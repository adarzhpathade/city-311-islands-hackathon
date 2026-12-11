import {useCallback, useEffect, useState} from "react";
import {AGENCY_NAMES} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {getComplaintTimeline, type ComplaintStatus} from "../api";
import {formatProblemLabel} from "../catalog";
import {titleBorough} from "../expectations";
import {loadSavedComplaints, removeSavedComplaint, type SavedComplaint} from "../storage";

interface Props {
  onSavedChange: () => void;
}

interface LiveEntry {
  status?: ComplaintStatus;
  closedAt?: string | null;
  error?: string;
  loading: boolean;
}

function statusLabel(status: ComplaintStatus | undefined): string {
  if (status === "closed") return "Closed";
  if (status === "with_department") return "With department";
  if (status === "received") return "Received";
  return "Saved locally";
}

export function MineScreen({onSavedChange}: Props) {
  const [items, setItems] = useState<SavedComplaint[]>(() => loadSavedComplaints());
  const [liveMap, setLiveMap] = useState<Record<string, LiveEntry>>({});

  const refreshAll = useCallback(async (list: SavedComplaint[]) => {
    if (list.length === 0) return;

    setLiveMap(prev => {
      const next = {...prev};
      for (const item of list) {
        next[item.ref] = {...next[item.ref], loading: true, error: undefined};
      }
      return next;
    });

    await Promise.all(
      list.map(async item => {
        try {
          const timeline = await getComplaintTimeline(item.ref, item.pin);
          setLiveMap(prev => ({
            ...prev,
            [item.ref]: {
              status: timeline.status,
              closedAt: timeline.closedAt,
              loading: false,
            },
          }));
        } catch (err) {
          setLiveMap(prev => ({
            ...prev,
            [item.ref]: {
              loading: false,
              error: err instanceof Error ? err.message : "Could not load status",
            },
          }));
        }
      }),
    );
  }, []);

  useEffect(() => {
    const current = loadSavedComplaints();
    setItems(current);
    void refreshAll(current);
  }, [refreshAll]);

  function handleRemove(ref: string) {
    const next = removeSavedComplaint(ref);
    setItems(next);
    onSavedChange();
  }

  return (
    <section className="c-band c-section-pad">
      <div className="c-grid" style={{rowGap: 26}}>
        <div className="c-full-col" style={{display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16}}>
          <div>
            <span className="c-eyebrow">Saved on this browser</span>
            <h1 className="c-display" style={{margin: "8px 0 0", fontSize: "clamp(44px, 5.6vw, 96px)"}}>
              My complaints.
            </h1>
          </div>

          <div style={{display: "flex", flexWrap: "wrap", gap: 10}}>
            {items.length > 0 && (
              <button
                type="button"
                className="c-pill c-pill-outline"
                onClick={() => void refreshAll(items)}
              >
                Refresh live status
              </button>
            )}
            <a href="#/report" className="c-pill c-pill-primary">
              Report a problem →
            </a>
          </div>
        </div>

        <div className="c-full-col" style={{borderTop: "1px solid var(--rule)"}}>
          {items.length === 0 ? (
            <div style={{paddingBlock: 40, display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start"}}>
              <p className="c-home-lede">
                You haven&apos;t saved any complaints on this device yet. When you submit a report,
                click <strong>Add to My complaints</strong> on the confirmation screen to keep its
                reference and PIN handy here.
              </p>
              <div style={{display: "flex", flexWrap: "wrap", gap: 12}}>
                <a href="#/report" className="c-pill c-pill-primary">
                  Report a problem →
                </a>
                <a href="#/track" className="c-pill c-pill-outline">
                  Track by reference &amp; PIN
                </a>
              </div>
            </div>
          ) : (
            <div>
              {items.map(item => {
                const live = liveMap[item.ref];
                const accent = BOROUGH_COLORS[item.borough] ?? "#d9623b";
                const agencyName = AGENCY_NAMES[item.agency] ?? item.agency;

                return (
                  <article key={item.ref} className="c-mine-row">
                    <div>
                      <div className="c-eyebrow">
                        <span className="c-dot" style={{background: accent}} aria-hidden="true" />
                        {titleBorough(item.borough)}
                      </div>
                      <div className="c-display c-num" style={{fontSize: 30, marginTop: 4}}>
                        {item.ref}
                      </div>
                      <div className="c-num" style={{fontSize: 12.5, color: "var(--ink-2)"}}>
                        Tracking PIN saved on this device
                      </div>
                    </div>

                    <div>
                      <div style={{fontSize: 18, fontWeight: 600}}>
                        {formatProblemLabel(item.complaintType)}
                      </div>
                      <div style={{fontSize: 14, color: "var(--ink-2)", marginTop: 2}}>
                        {agencyName} ({item.agency}) · Filed{" "}
                        {new Date(item.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </div>
                      {live?.error && (
                        <div style={{fontSize: 13, color: "var(--alarm)", marginTop: 4}}>
                          {live.error}
                        </div>
                      )}
                    </div>

                    <div>
                      <span
                        className={`c-status-pill ${
                          live?.status === "closed"
                            ? "is-closed"
                            : live?.status === "with_department"
                              ? "is-progress"
                              : "is-open"
                        }`}
                      >
                        {live?.loading ? "Checking…" : statusLabel(live?.status)}
                      </span>
                    </div>

                    <div style={{display: "flex", flexWrap: "wrap", gap: 8}}>
                      <a
                        href={`#/track?q=${encodeURIComponent(item.ref)}`}
                        className="c-pill c-pill-quiet"
                      >
                        View timeline →
                      </a>
                      <button
                        type="button"
                        className="c-pill c-pill-quiet"
                        onClick={() => handleRemove(item.ref)}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
