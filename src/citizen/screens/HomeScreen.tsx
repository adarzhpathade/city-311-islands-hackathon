import {useEffect, useMemo, useRef, useState, type CSSProperties} from "react";
import type {Request, Summary} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {BoroughIslandHero} from "../BoroughIslandHero";
import {
  deriveSampleWindow,
  isRowOpen,
  NYC_BOROUGHS,
  titleBorough,
  formatAsOf,
} from "../expectations";
import {animateStaggerReveal} from "../motion";
import {boroughToSlug} from "../router";

interface Props {
  requests: Request[];
  summary: Summary | null;
  loadingData: boolean;
  savedCount: number;
}

export function HomeScreen({requests, summary, loadingData, savedCount}: Props) {
  const [previewBorough, setPreviewBorough] = useState<string>("QUEENS");
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return animateStaggerReveal(heroRef.current, "[data-stagger]");
  }, []);

  const windowStats = useMemo(() => deriveSampleWindow(requests), [requests]);
  const totalOpen = useMemo(() => requests.filter(isRowOpen).length, [requests]);

  const previewStats = useMemo(() => {
    const rows = requests.filter(r => r.borough === previewBorough);
    const open = rows.filter(isRowOpen).length;
    return {total: rows.length, open};
  }, [requests, previewBorough]);

  const accent = BOROUGH_COLORS[previewBorough] ?? "#d9623b";

  return (
    <>
      <section
        ref={heroRef}
        className="c-band is-boro-wash"
        style={{"--active-boro": accent} as CSSProperties}
      >
        <div className="c-grid c-home-hero">
          <div className="c-home-copy">
            <span className="c-eyebrow" data-stagger>
              <span className="c-dot" style={{background: accent}} aria-hidden="true" />
              NYC 311 Citizen Desk
            </span>

            <h1 className="c-display c-home-headline" data-stagger>
              Something wrong on your street?
            </h1>

            <p className="c-home-lede" data-stagger>
              Tell the city what needs fixing in under a minute, get a tracking PIN right away,
              and see real timelines from NYC 311 data before you wait.
            </p>

            <div className="c-home-actions" data-stagger>
              <a href="#/report" className="c-pill c-pill-primary">
                Report a problem →
              </a>
              <a href="#/track" className="c-pill c-pill-outline">
                Track a request
              </a>
              {savedCount > 0 && (
                <a href="#/mine" className="c-pill c-pill-quiet">
                  My complaints ({savedCount})
                </a>
              )}
            </div>

            <p className="c-quiet-911" data-stagger>
              Not for emergencies, call 911.
            </p>
          </div>

          <div className="c-home-visual" data-stagger>
            <BoroughIslandHero summary={summary} borough={previewBorough} />

            <div className="c-boro-pills" role="group" aria-label="Preview a borough island">
              {NYC_BOROUGHS.map(boro => {
                const color = BOROUGH_COLORS[boro] ?? "#d9623b";
                return (
                  <button
                    key={boro}
                    type="button"
                    className="c-boro-pill"
                    aria-pressed={previewBorough === boro}
                    onClick={() => setPreviewBorough(boro)}
                  >
                    <span className="c-dot" style={{background: color}} aria-hidden="true" />
                    {titleBorough(boro)}
                  </button>
                );
              })}
            </div>

            <div className="c-boro-link-row">
              <span className="c-num">
                {loadingData && requests.length === 0
                  ? `Loading ${titleBorough(previewBorough)} numbers…`
                  : `${titleBorough(previewBorough)}: ${previewStats.open.toLocaleString()} requests with no closed date`}
              </span>
              <a href={`#/borough/${boroughToSlug(previewBorough)}`} className="c-link">
                Explore {titleBorough(previewBorough)} →
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="c-band is-paper" aria-label="Sample data context">
        <div className="c-grid c-strip-cols">
          <div className="c-stat-col">
            <span className="c-eyebrow">NYC 311 sample</span>
            <strong className="c-display c-stat-big">
              {requests.length > 0 ? windowStats.totalRows.toLocaleString() : "—"}
            </strong>
            <span className="c-stat-label">
              Real NYC 311 requests across {windowStats.dayCount} August mornings, grouped into{" "}
              {windowStats.agencyCount || "—"} city departments.
            </span>
          </div>

          <div className="c-stat-col">
            <span className="c-eyebrow">Still open in sample</span>
            <strong className="c-display c-stat-big">
              {requests.length > 0 ? totalOpen.toLocaleString() : "—"}
            </strong>
            <span className="c-stat-label">
              Requests with no closed date recorded as of {formatAsOf(windowStats.asOf)}. Try looking up{" "}
              <a href="#/track?q=69945050" className="c-link">
                #69945050
              </a>
              .
            </span>
          </div>

          <div className="c-stat-col">
            <span className="c-eyebrow">Quick track</span>
            <strong className="c-display c-stat-big">6-char PIN</strong>
            <span className="c-stat-label">
              Every citizen report receives a sequential reference and a one-time PIN so status
              checks never expose personal contact details.
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
