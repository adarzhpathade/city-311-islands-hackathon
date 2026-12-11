import {useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent} from "react";
import type {Request, Summary} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {CitizenApiError, createComplaint, type CreateComplaintResponse} from "../api";
import {BoroughIslandHero} from "../BoroughIslandHero";
import {
  buildComplaintCatalog,
  COMPLAINT_GROUPS,
  type ComplaintCatalogItem,
  type ComplaintGroupName,
} from "../catalog";
import {NYC_BOROUGHS, titleBorough} from "../expectations";
import {animateStaggerReveal} from "../motion";

export interface SubmittedComplaintReceipt extends CreateComplaintResponse {
  complaintType: string;
  agency: string;
  borough: string;
}

interface Props {
  requests: Request[];
  summary: Summary | null;
  prefillBorough?: string;
  onSubmitted: (receipt: SubmittedComplaintReceipt) => void;
}

type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_META: Record<StepNumber, {title: string; hint: string}> = {
  1: {
    title: "What's wrong?",
    hint: "Choose a problem from real NYC 311 categories. We route it straight to the responsible department.",
  },
  2: {
    title: "Where is it?",
    hint: "Pick a borough to see its island, and optionally add a cross street or landmark.",
  },
  3: {
    title: "When did this start?",
    hint: "Let the department know if it is happening right now or began earlier.",
  },
  4: {
    title: "Anything to add?",
    hint: "Share a brief detail that helps crews spot the issue. Optional, up to 500 characters.",
  },
  5: {
    title: "How can we reach you?",
    hint: "You can report completely anonymously, or leave contact details for the department.",
  },
  6: {
    title: "Review & send.",
    hint: "Check your details below. Submitting generates your tracking reference and one-time PIN.",
  },
};

function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ReportScreen({requests, summary, prefillBorough, onSubmitted}: Props) {
  const [step, setStep] = useState<StepNumber>(1);
  const [groupFilter, setGroupFilter] = useState<ComplaintGroupName | "All">("All");
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const [selectedProblem, setSelectedProblem] = useState<ComplaintCatalogItem | null>(null);
  const [borough, setBorough] = useState<string>(prefillBorough ?? "");
  const [locationText, setLocationText] = useState("");
  const [whenMode, setWhenMode] = useState<"now" | "date">("now");
  const [whenDate, setWhenDate] = useState(todayDateInput);
  const [description, setDescription] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [contactName, setContactName] = useState("");
  const [contact, setContact] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const mainRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefillBorough && !borough) {
      setBorough(prefillBorough);
    }
  }, [prefillBorough, borough]);

  useEffect(() => {
    return animateStaggerReveal(mainRef.current, "[data-step-reveal]");
  }, [step]);

  const catalog = useMemo(() => buildComplaintCatalog(requests), [requests]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog
      .filter(group => groupFilter === "All" || group.name === groupFilter)
      .map(group => ({
        ...group,
        items: group.items.filter(
          item =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.rawProblem.toLowerCase().includes(q) ||
            item.agencyName.toLowerCase().includes(q),
        ),
      }))
      .filter(group => group.items.length > 0);
  }, [catalog, groupFilter, search]);

  const activeBoroColor =
    borough && borough in BOROUGH_COLORS ? BOROUGH_COLORS[borough] : "#d9623b";

  const hasBoroughWash = Boolean(borough && borough !== "UNSPECIFIED");

  function validateStep(current: StepNumber): string | null {
    if (current === 1 && !selectedProblem) {
      return "Please pick what's wrong before continuing.";
    }
    if (current === 2 && !borough) {
      return "Please pick a borough or choose Not sure.";
    }
    if (current === 3 && whenMode === "date") {
      if (!whenDate) return "Please choose the date this started.";
      const parsed = Date.parse(`${whenDate}T12:00:00Z`);
      if (Number.isNaN(parsed) || parsed > Date.now() + 86_400_000) {
        return "Please choose a valid date that is not in the future.";
      }
    }
    if (current === 4 && description.trim().length > 500) {
      return "Description must be 500 characters or fewer.";
    }
    if (current === 5 && !anonymous && !contact.trim() && !contactName.trim()) {
      return "Enter a name or email/phone, or choose Report anonymously.";
    }
    return null;
  }

  function goNext() {
    const issue = validateStep(step);
    if (issue) {
      setError(issue);
      return;
    }
    setError(null);
    if (step < 6) {
      setStep((step + 1) as StepNumber);
    }
  }

  function goBack() {
    setError(null);
    if (step > 1) {
      setStep((step - 1) as StepNumber);
    }
  }

  async function handleSubmit() {
    for (const s of [1, 2, 3, 4, 5] as StepNumber[]) {
      const issue = validateStep(s);
      if (issue) {
        setStep(s);
        setError(issue);
        return;
      }
    }
    if (!selectedProblem) return;

    setSubmitting(true);
    setError(null);
    try {
      const occurredAt =
        whenMode === "now"
          ? new Date().toISOString()
          : new Date(`${whenDate}T12:00:00Z`).toISOString();

      const res = await createComplaint({
        complaintType: selectedProblem.rawProblem,
        agency: selectedProblem.agency,
        borough: borough || "UNSPECIFIED",
        locationText: locationText.trim() || null,
        description: description.trim() || null,
        occurredAt,
        anonymous,
        contactName: anonymous ? null : contactName.trim() || null,
        contact: anonymous ? null : contact.trim() || null,
      });

      onSubmitted({
        ...res,
        complaintType: selectedProblem.rawProblem,
        agency: selectedProblem.agency,
        borough: borough || "UNSPECIFIED",
      });
    } catch (err) {
      if (err instanceof CitizenApiError) {
        setError(err.message);
      } else {
        setError("Could not submit your report right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter") return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "BUTTON" || tag === "A") return;
    e.preventDefault();
    if (step < 6) {
      goNext();
    }
  }

  const progressPct = (step / 6) * 100;
  const meta = STEP_META[step];

  return (
    <div
      className={`c-band${hasBoroughWash ? " is-boro-wash" : ""}`}
      style={{"--active-boro": activeBoroColor} as CSSProperties}
      onKeyDown={handleFormKeyDown}
    >
      {/* Top progress strip */}
      <div className="c-report-top">
        <span className="c-eyebrow c-num" aria-live="polite">
          Step 0{step} of 06 · {meta.title}
        </span>
        <span className="c-num" style={{fontSize: 13, color: "var(--ink-2)"}}>
          {Math.round(progressPct)}% complete
        </span>
      </div>
      <div className="c-hatch-bar is-thin" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={6}>
        <div className="c-hatch-fill" style={{width: `${progressPct}%`}} />
      </div>

      <div className="c-grid c-report-grid">
        {/* Left editorial column */}
        <aside className="c-report-aside">
          <div className="c-display c-step-num" aria-hidden="true">
            0{step}
          </div>
          <h1 className="c-display c-step-question">{meta.title}</h1>
          <p className="c-step-hint">{meta.hint}</p>

          {selectedProblem && (
            <div className="c-agency-callout" aria-live="polite">
              <span className="c-dot" style={{background: activeBoroColor}} aria-hidden="true" />
              <span>
                This goes to <strong>{selectedProblem.agencyName}</strong> ({selectedProblem.agency})
              </span>
            </div>
          )}

          {borough && borough !== "UNSPECIFIED" && (
            <div style={{marginTop: 8}}>
              <BoroughIslandHero summary={summary} borough={borough} compact />
            </div>
          )}
        </aside>

        {/* Right active question */}
        <div className="c-report-main" ref={mainRef}>
          {error && (
            <div className="c-alert" role="alert">
              {error}
            </div>
          )}

          {step === 1 && (
            <div data-step-reveal style={{display: "flex", flexDirection: "column", gap: 18}}>
              <div className="c-field-group">
                <label htmlFor="problem-search" className="c-field-label">
                  Filter problem types
                </label>
                <input
                  id="problem-search"
                  type="search"
                  className="c-input"
                  placeholder="Search trees, noise, heat, parking, sanitation…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              <div className="c-group-tabs" role="group" aria-label="Problem category groups">
                <button
                  type="button"
                  className="c-pill c-pill-choice"
                  aria-pressed={groupFilter === "All"}
                  onClick={() => setGroupFilter("All")}
                >
                  All categories
                </button>
                {COMPLAINT_GROUPS.map(name => (
                  <button
                    key={name}
                    type="button"
                    className="c-pill c-pill-choice"
                    aria-pressed={groupFilter === name}
                    onClick={() => setGroupFilter(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>

              {filteredCatalog.length === 0 ? (
                <p className="c-step-hint">
                  No problem types match “{search}”. Try clearing the filter or pick a group above.
                </p>
              ) : (
                <div className="c-catalog-sections">
                  {filteredCatalog.map(group => {
                    const isSearching = Boolean(search.trim()) || groupFilter !== "All";
                    const isExpanded = isSearching || Boolean(expandedGroups[group.name]);
                    const visibleItems = isExpanded ? group.items : group.items.slice(0, 6);
                    const hiddenCount = group.items.length - visibleItems.length;

                    return (
                      <section key={group.name} className="c-catalog-group">
                        <div className="c-catalog-group-head">
                          <h2 className="c-display c-catalog-group-title">{group.name}</h2>
                          <span className="c-num" style={{fontSize: 13, color: "var(--ink-2)"}}>
                            {group.items.length} types
                          </span>
                        </div>
                        <div className="c-pill-grid">
                          {visibleItems.map(item => {
                            const selected = selectedProblem?.rawProblem === item.rawProblem;
                            return (
                              <button
                                key={item.rawProblem}
                                type="button"
                                className="c-pill c-pill-choice"
                                aria-pressed={selected}
                                onClick={() => {
                                  setSelectedProblem(item);
                                  setError(null);
                                }}
                              >
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className="c-pill c-pill-quiet"
                              onClick={() =>
                                setExpandedGroups(prev => ({...prev, [group.name]: true}))
                              }
                            >
                              +{hiddenCount} more
                            </button>
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div data-step-reveal style={{display: "flex", flexDirection: "column", gap: 22}}>
              <div className="c-boro-slabs" role="group" aria-label="Choose a borough">
                {NYC_BOROUGHS.map(boro => {
                  const color = BOROUGH_COLORS[boro] ?? "#d9623b";
                  return (
                    <button
                      key={boro}
                      type="button"
                      className="c-boro-slab"
                      style={{"--slab-color": color} as CSSProperties}
                      aria-pressed={borough === boro}
                      onClick={() => {
                        setBorough(boro);
                        setError(null);
                      }}
                    >
                      <span className="c-boro-slab-name">{titleBorough(boro)}</span>
                      <span className="c-boro-slab-sub">Select borough</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="c-boro-slab"
                  style={{"--slab-color": "#8a867e"} as CSSProperties}
                  aria-pressed={borough === "UNSPECIFIED"}
                  onClick={() => {
                    setBorough("UNSPECIFIED");
                    setError(null);
                  }}
                >
                  <span className="c-boro-slab-name">Not sure</span>
                  <span className="c-boro-slab-sub">Use citywide context</span>
                </button>
              </div>

              <div className="c-field-group">
                <label htmlFor="report-location" className="c-field-label">
                  Street address, intersection, or landmark (optional)
                </label>
                <input
                  id="report-location"
                  type="text"
                  className="c-input"
                  maxLength={200}
                  placeholder="e.g., 30th Ave & Steinway St, or Astoria Park South"
                  value={locationText}
                  onChange={e => setLocationText(e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div data-step-reveal style={{display: "flex", flexDirection: "column", gap: 20}}>
              <div className="c-pill-grid" role="group" aria-label="When did this start">
                <button
                  type="button"
                  className="c-pill c-pill-choice"
                  aria-pressed={whenMode === "now"}
                  onClick={() => {
                    setWhenMode("now");
                    setError(null);
                  }}
                >
                  Happening now
                </button>
                <button
                  type="button"
                  className="c-pill c-pill-choice"
                  aria-pressed={whenMode === "date"}
                  onClick={() => {
                    setWhenMode("date");
                    setError(null);
                  }}
                >
                  Started on an earlier date
                </button>
              </div>

              {whenMode === "date" && (
                <div className="c-field-group" style={{maxWidth: 320}}>
                  <label htmlFor="report-date" className="c-field-label">
                    Date observed
                  </label>
                  <input
                    id="report-date"
                    type="date"
                    className="c-input"
                    max={todayDateInput()}
                    value={whenDate}
                    onChange={e => setWhenDate(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div data-step-reveal className="c-field-group">
              <label htmlFor="report-description" className="c-field-label">
                Additional details (optional)
              </label>
              <textarea
                id="report-description"
                className="c-textarea"
                maxLength={500}
                placeholder="Describe what crews should look for (for example, side of the street or nearest entrance)…"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
              <div className="c-num" style={{fontSize: 13, color: "var(--ink-2)", textAlign: "right"}}>
                {description.length} / 500 characters
              </div>
            </div>
          )}

          {step === 5 && (
            <div data-step-reveal style={{display: "flex", flexDirection: "column", gap: 20}}>
              <div className="c-pill-grid" role="group" aria-label="Contact preference">
                <button
                  type="button"
                  className="c-pill c-pill-choice"
                  aria-pressed={anonymous}
                  onClick={() => {
                    setAnonymous(true);
                    setError(null);
                  }}
                >
                  Report anonymously
                </button>
                <button
                  type="button"
                  className="c-pill c-pill-choice"
                  aria-pressed={!anonymous}
                  onClick={() => {
                    setAnonymous(false);
                    setError(null);
                  }}
                >
                  Share contact details
                </button>
              </div>

              {!anonymous && (
                <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14}}>
                  <div className="c-field-group">
                    <label htmlFor="report-name" className="c-field-label">
                      Your name (optional)
                    </label>
                    <input
                      id="report-name"
                      type="text"
                      className="c-input"
                      maxLength={120}
                      placeholder="Full name"
                      value={contactName}
                      onChange={e => setContactName(e.target.value)}
                    />
                  </div>
                  <div className="c-field-group">
                    <label htmlFor="report-contact" className="c-field-label">
                      Email or phone
                    </label>
                    <input
                      id="report-contact"
                      type="text"
                      className="c-input"
                      maxLength={160}
                      placeholder="you@example.com or 212-555-0100"
                      value={contact}
                      onChange={e => setContact(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <p className="c-step-hint" style={{margin: 0}}>
                Privacy note: contact details stay private for the department and are never returned
                on public tracking pages.
              </p>
            </div>
          )}

          {step === 6 && selectedProblem && (
            <div data-step-reveal className="c-review-list">
              <div className="c-review-row">
                <span className="c-review-key">Problem</span>
                <span className="c-review-val">
                  {selectedProblem.label} → <strong>{selectedProblem.agencyName}</strong>
                </span>
                <button type="button" className="c-pill c-pill-quiet" onClick={() => setStep(1)}>
                  Edit
                </button>
              </div>
              <div className="c-review-row">
                <span className="c-review-key">Location</span>
                <span className="c-review-val">
                  {titleBorough(borough)}
                  {locationText.trim() ? ` · ${locationText.trim()}` : ""}
                </span>
                <button type="button" className="c-pill c-pill-quiet" onClick={() => setStep(2)}>
                  Edit
                </button>
              </div>
              <div className="c-review-row">
                <span className="c-review-key">When</span>
                <span className="c-review-val">
                  {whenMode === "now" ? "Happening now" : `Observed ${whenDate}`}
                </span>
                <button type="button" className="c-pill c-pill-quiet" onClick={() => setStep(3)}>
                  Edit
                </button>
              </div>
              <div className="c-review-row">
                <span className="c-review-key">Details</span>
                <span className="c-review-val">
                  {description.trim() || "No extra notes added"}
                </span>
                <button type="button" className="c-pill c-pill-quiet" onClick={() => setStep(4)}>
                  Edit
                </button>
              </div>
              <div className="c-review-row">
                <span className="c-review-key">Contact</span>
                <span className="c-review-val">
                  {anonymous
                    ? "Anonymous report"
                    : [contactName.trim(), contact.trim()].filter(Boolean).join(" · ") ||
                      "Shared contact"}
                </span>
                <button type="button" className="c-pill c-pill-quiet" onClick={() => setStep(5)}>
                  Edit
                </button>
              </div>
            </div>
          )}

          {/* Step navigation bar */}
          <div className="c-step-actions">
            <div>
              {step > 1 ? (
                <button
                  type="button"
                  className="c-pill c-pill-outline"
                  onClick={goBack}
                  disabled={submitting}
                >
                  ← Back
                </button>
              ) : (
                <a href="#/" className="c-pill c-pill-quiet">
                  ← Cancel
                </a>
              )}
            </div>

            <div>
              {step < 6 ? (
                <button type="button" className="c-pill c-pill-primary" onClick={goNext}>
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  className="c-pill c-pill-accent"
                  onClick={() => void handleSubmit()}
                  disabled={submitting}
                >
                  {submitting ? "Sending report…" : "Send report →"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
