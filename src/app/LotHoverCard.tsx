// OWNER: island worker 2 (A-6.6). Shows the hover card for the lot under the pointer.
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import type {Request, Summary} from "../contract";
import type {LotHover} from "./islandTypes";
import {buildLotCard, CARD_WIDTH, placeLotCard, type ViewportSize} from "./lotCard";
import {fmt} from "./morning";

export interface LotHoverCardProps {
  hover: LotHover | null;
  summary: Summary;
  requests: Request[];
  /** Optional override for previews/tests; defaults to measuring #story-rail in the DOM. */
  rail?: boolean | number;
}

function readViewport(): ViewportSize {
  if (typeof window === "undefined") return {width: 1440, height: 900};
  return {width: window.innerWidth, height: window.innerHeight};
}

function detectRailReserved(viewportWidth: number): number {
  if (typeof document === "undefined") return 0;
  const railEl = document.getElementById("story-rail");
  if (!railEl || railEl.hasAttribute("hidden")) return 0;
  const rect = railEl.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  return Math.max(0, Math.round(viewportWidth - rect.left));
}

export function LotHoverCard({hover, summary, requests, rail}: LotHoverCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<ViewportSize>(readViewport);
  const [measured, setMeasured] = useState<{width: number; height: number; railReserved: number}>({
    width: CARD_WIDTH,
    height: 228,
    railReserved: 0,
  });

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const card = useMemo(
    () => (hover ? buildLotCard(hover.cell, summary, requests) : null),
    [hover?.cell, summary, requests],
  );

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!hover || !el) return;
    const width = el.offsetWidth || CARD_WIDTH;
    const height = el.offsetHeight || (hover.cell.open === 0 ? 116 : 228);
    const railReserved = rail === undefined ? detectRailReserved(viewport.width) : 0;

    setMeasured(prev =>
      prev.width === width && prev.height === height && prev.railReserved === railReserved
        ? prev
        : {width, height, railReserved},
    );
  }, [hover, card, rail, viewport.width]);

  if (!hover || !card) return null;

  const resolvedRail = rail !== undefined ? rail : measured.railReserved;
  const placement = placeLotCard(
    hover.x,
    hover.y,
    measured.width,
    measured.height,
    viewport,
    resolvedRail,
  );

  const fillPct = Math.max(0, Math.min(100, card.openShare * 100));

  return (
    <div
      ref={cardRef}
      className="lot-hover-card"
      role="tooltip"
      data-side={placement.side}
      style={{left: placement.left, top: placement.top}}
    >
      <div className="lot-card-tier" style={{color: hover.tierColor}}>
        {hover.tierLabel}
      </div>
      <div className="display lot-card-title">{card.title}</div>

      {card.isClosedAll ? (
        <p className="lot-card-closed">{card.summaryLine}</p>
      ) : (
        <>
          <div className="lot-card-figure">
            <span className="display lot-card-number">{fmt.format(card.open)}</span>
            <span className="lot-card-of">
              of {fmt.format(card.total)} with no closed date
            </span>
          </div>

          <div
            className="lot-card-track"
            role="img"
            aria-label={`${Math.round(fillPct)}% of ${card.agencyName} requests in ${card.borough} have no closed date`}
          >
            <div
              className="lot-card-fill"
              style={{
                width: `${fillPct}%`,
                background: hover.tierColor,
              }}
            />
          </div>

          {(card.waitLine || card.mostlyLine) && (
            <p className="lot-card-meta">
              {card.waitLine && <span>{card.waitLine}</span>}
              {card.waitLine && card.mostlyLine && <span aria-hidden="true"> · </span>}
              {card.mostlyLine && <span>{card.mostlyLine}</span>}
            </p>
          )}

          {card.clickHint && <div className="lot-card-cta">{card.clickHint}</div>}
        </>
      )}
    </div>
  );
}
