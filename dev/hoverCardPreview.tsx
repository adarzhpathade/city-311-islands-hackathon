import {StrictMode, useEffect, useMemo, useState} from "react";
import {createRoot} from "react-dom/client";
import "../src/design/tokens.css";
import "../src/app/app.css";
import {loadSample, type Loaded} from "../src/data/load";
import {AGENCY_NAMES, type Cell} from "../src/contract";
import {healthTier} from "../src/design/palette";
import type {LotHover} from "../src/app/islandTypes";
import {LotHoverCard} from "../src/app/LotHoverCard";
import {titleCase} from "../src/app/morning";

interface PresetSpot {
  id: string;
  label: string;
  agency: string;
  borough: string;
  position: (vw: number, vh: number, railOpen: boolean) => {x: number; y: number};
}

const PRESETS: PresetSpot[] = [
  {
    id: "dpr-queens",
    label: "DPR · Queens",
    agency: "DPR",
    borough: "QUEENS",
    position: (vw, vh) => ({x: Math.round(vw * 0.28), y: Math.round(vh * 0.45)}),
  },
  {
    id: "closed",
    label: "DOB · Queens (closed)",
    agency: "DOB",
    borough: "QUEENS",
    position: (vw, vh) => ({x: Math.round(vw * 0.4), y: Math.round(vh * 0.56)}),
  },
  {
    id: "top-left",
    label: "Top-left edge",
    agency: "TLC",
    borough: "BROOKLYN",
    position: () => ({x: 24, y: 26}),
  },
  {
    id: "right-rail",
    label: "Near right rail / edge",
    agency: "HPD",
    borough: "MANHATTAN",
    position: (vw, vh, railOpen) => ({
      x: railOpen ? vw - 442 : vw - 44,
      y: Math.round(vh * 0.46),
    }),
  },
  {
    id: "bottom-dock",
    label: "Near bottom dock",
    agency: "DOT",
    borough: "BRONX",
    position: (vw, vh) => ({x: Math.round(vw * 0.34), y: vh - 68}),
  },
  {
    id: "bottom-left",
    label: "Bottom-left edge",
    agency: "DSNY",
    borough: "STATEN ISLAND",
    position: (_vw, vh) => ({x: 34, y: vh - 58}),
  },
];

function findCell(cells: Cell[], agency: string, borough: string): Cell {
  return (
    cells.find(c => c.agency === agency && c.borough === borough) ??
    cells[0]
  );
}

function readInitialParams(): {preset: string; rail: boolean} {
  const params = new URLSearchParams(window.location.search);
  return {
    preset: params.get("preset") ?? "dpr-queens",
    rail: params.get("rail") !== "0",
  };
}

function PreviewApp() {
  const initial = useMemo(readInitialParams, []);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(initial.rail);
  const [pinnedId, setPinnedId] = useState<string | null>(initial.preset);
  const [hoveredSpot, setHoveredSpot] = useState<PresetSpot | null>(null);
  const [vp, setVp] = useState(() => ({width: window.innerWidth, height: window.innerHeight}));

  useEffect(() => {
    let live = true;
    loadSample()
      .then(loaded => live && setData(loaded))
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message : String(err)));
    const onResize = () => setVp({width: window.innerWidth, height: window.innerHeight});
    window.addEventListener("resize", onResize);
    return () => {
      live = false;
      window.removeEventListener("resize", onResize);
    };
  }, []);

  if (error) return <main className="app-status" role="alert">{error}</main>;
  if (!data) return <main className="app-status" role="status">Loading real 311 sample…</main>;

  const activeSpot =
    hoveredSpot ??
    PRESETS.find(p => p.id === pinnedId) ??
    null;

  let hover: LotHover | null = null;
  if (activeSpot) {
    const cell = findCell(data.summary.cells, activeSpot.agency, activeSpot.borough);
    const tier = healthTier(cell.health);
    const pt = activeSpot.position(vp.width, vp.height, railOpen);
    hover = {
      cell,
      x: pt.x,
      y: pt.y,
      tierLabel: tier.label,
      tierColor: tier.fill,
    };
  }

  return (
    <div className="app">
      <main className={railOpen ? "morning" : "morning is-folded"}>
        {/* Subtle boundary guides showing the dock (96px) and rail safe margins */}
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            height: 96,
            borderTop: "1px dashed rgba(43,42,39,0.18)",
            background: "rgba(246, 244, 239, 0.45)",
            pointerEvents: "none",
          }}
        />

        {/* Compact top-left control strip for testing all edge & state scenarios */}
        <div
          className="soft-card"
          style={{
            position: "fixed",
            top: 58,
            left: 72,
            zIndex: 10,
            padding: "12px 16px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            maxWidth: railOpen ? "calc(100vw - 520px)" : "calc(100vw - 120px)",
          }}
        >
          <strong className="display" style={{fontSize: 18, marginRight: 6}}>
            LotHoverCard Dev Preview
          </strong>
          {PRESETS.map(p => (
            <button
              key={p.id}
              type="button"
              className="pill pill-chip"
              aria-pressed={pinnedId === p.id && !hoveredSpot}
              onClick={() => setPinnedId(prev => (prev === p.id ? null : p.id))}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className="pill pill-quiet"
            aria-pressed={railOpen}
            onClick={() => setRailOpen(r => !r)}
          >
            Right rail: {railOpen ? "Open (412px)" : "Folded"}
          </button>
          <button
            type="button"
            className="pill pill-quiet"
            onClick={() => setPinnedId(null)}
          >
            Hide card
          </button>
        </div>

        {/* Interactive hotspot anchors simulating 3D lot centers */}
        {PRESETS.map(spot => {
          const cell = findCell(data.summary.cells, spot.agency, spot.borough);
          const tier = healthTier(cell.health);
          const pt = spot.position(vp.width, vp.height, railOpen);
          const isActive = activeSpot?.id === spot.id;
          return (
            <button
              key={spot.id}
              type="button"
              onMouseEnter={() => setHoveredSpot(spot)}
              onMouseLeave={() => setHoveredSpot(null)}
              onFocus={() => setHoveredSpot(spot)}
              onBlur={() => setHoveredSpot(null)}
              onClick={() => setPinnedId(spot.id)}
              aria-label={`${AGENCY_NAMES[spot.agency] ?? spot.agency} in ${titleCase(spot.borough)}`}
              style={{
                position: "fixed",
                left: pt.x,
                top: pt.y,
                transform: "translate(-50%, -50%)",
                zIndex: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 10px",
                borderRadius: 999,
                border: isActive ? "2px solid var(--ink)" : "1.5px solid rgba(43,42,39,0.22)",
                background: "#fff",
                color: "var(--ink)",
                font: "600 12px/1 var(--font-body)",
                boxShadow: "0 4px 12px rgba(74, 60, 40, 0.14)",
                cursor: "pointer",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  background: tier.fill,
                }}
              />
              {spot.agency} · {titleCase(spot.borough)}
            </button>
          );
        })}

        {/* Mock #story-rail matching MorningReview.tsx geometry (400px + 12px) */}
        <aside
          id="story-rail"
          className="soft-card story-rail"
          aria-label="Mock story rail"
          hidden={!railOpen}
        >
          <span className="rail-kicker">Mock right rail (400px + 12px)</span>
          <h2 className="display rail-title" style={{fontSize: 44}}>Parks</h2>
          <p style={{margin: 0, color: "var(--ink-2)", fontSize: 14}}>
            Present to verify LotHoverCard flips left and stays clear of the right rail.
          </p>
        </aside>

        {/* Mock bottom dock matching Dock.tsx */}
        <nav className="dock-pill" aria-label="Mock dock">
          <span className="dock-item" aria-current="page">Morning Review</span>
          <span className="dock-item">Compare</span>
          <span className="dock-item">Data Check</span>
          <span className="dock-item">All Requests</span>
        </nav>

        <LotHoverCard hover={hover} summary={data.summary} requests={data.requests} />
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreviewApp />
  </StrictMode>,
);
