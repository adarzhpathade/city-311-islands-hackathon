// OWNER: island worker 3 (A-6.8). Shown instead of the 3D islands when WebGL is unavailable.
import {AGENCY_NAMES, type Borough, type Cell, type Summary} from "../contract";
import {BOROUGH_COLORS, healthTier, type HealthTier} from "../design/palette";
import {fmt, titleCase} from "./morning";

export interface IslandFallbackProps {
  summary: Summary;
  borough: string | null;
  onSelectLot: (cell: Cell) => void;
}

export interface FallbackLot {
  cell: Cell;
  agencyName: string;
  tier: HealthTier;
  isLookFirst: boolean;
}

export interface FallbackBorough {
  borough: Borough;
  color: string;
  lots: FallbackLot[];
}

export function buildFallbackBoroughs(summary: Summary, borough: string | null): FallbackBorough[] {
  const lookAgency = summary.lookFirst?.agency ?? null;
  const visibleBoroughs = borough
    ? summary.boroughs.filter(b => b.name === borough)
    : summary.boroughs;

  return visibleBoroughs.map(b => {
    const lots = summary.cells
      .filter(c => c.borough === b.name)
      .map(cell => {
        const agencyName = AGENCY_NAMES[cell.agency] ?? cell.agency;
        return {
          cell,
          agencyName,
          tier: healthTier(cell.health),
          isLookFirst: lookAgency !== null && cell.agency === lookAgency && cell.open > 0,
        };
      })
      .sort((a, bLot) =>
        Number(bLot.isLookFirst) - Number(a.isLookFirst) ||
        bLot.cell.open - a.cell.open ||
        a.cell.health - bLot.cell.health ||
        bLot.cell.total - a.cell.total ||
        a.agencyName.localeCompare(bLot.agencyName),
      );

    return {
      borough: b,
      color: BOROUGH_COLORS[b.name] ?? "var(--field)",
      lots,
    };
  });
}

export function IslandFallback({summary, borough, onSelectLot}: IslandFallbackProps) {
  const groups = buildFallbackBoroughs(summary, borough);
  const single = borough !== null;

  return (
    <section className="island-stage island-fallback" aria-label="Borough islands">
      <div className="water-backdrop" aria-hidden="true" />
      <p className="fallback-note">
        3D view isn&apos;t available in this browser; showing the same numbers as a list.
      </p>
      {groups.length === 0 ? (
        <div className="soft-card fallback-empty">
          <p>No borough data is available in this file.</p>
        </div>
      ) : (
        <div className={single ? "fallback-grid is-single" : "fallback-grid"}>
          {groups.map(({borough: b, color, lots}) => (
            <article className="soft-card fallback-card" key={b.name} aria-label={titleCase(b.name)}>
              <header className="fallback-card-head">
                <div className="fallback-card-title-wrap">
                  <span className="dot" style={{background: color}} aria-hidden="true" />
                  <h2 className="display fallback-card-title">{titleCase(b.name)}</h2>
                </div>
                <span className="fallback-card-meta num">
                  {fmt.format(b.open)} open · {fmt.format(b.total)} total
                </span>
              </header>
              {lots.length === 0 ? (
                <p className="fallback-card-empty">No agency lots in this borough.</p>
              ) : (
                <ul className="fallback-lots">
                  {lots.map(({cell, agencyName, tier, isLookFirst}) => (
                    <li key={`${cell.borough}-${cell.agency}`}>
                      <button
                        type="button"
                        className={isLookFirst ? "fallback-lot is-look-first" : "fallback-lot"}
                        onClick={() => onSelectLot(cell)}
                      >
                        <span
                          className="fallback-swatch"
                          style={{background: tier.fill, borderColor: tier.trim}}
                          title={tier.label}
                          aria-hidden="true"
                        />
                        <span className="fallback-lot-main">
                          <span className="fallback-lot-name">{agencyName}</span>
                          <span className="sr-only"> ({tier.label})</span>
                          {isLookFirst && <span className="fallback-flag">Look first</span>}
                        </span>
                        <span className="fallback-lot-counts num">
                          <span className={cell.open > 0 ? "fallback-open has-open" : "fallback-open"}>
                            {fmt.format(cell.open)} open
                          </span>
                          <span className="fallback-total"> · {fmt.format(cell.total)} total</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
