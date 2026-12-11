// The seam between the Morning Review page and the island work (Phase 6).
// MorningReview.tsx owns the state; IslandStage, LotHoverCard and IslandFallback draw it.
// Change these types only together with the page.
import type {Cell} from "../contract";

/** What the "Lot size" switch on the legend asks for. */
export type LotSizeMode = "count" | "per100k" | "noPolice";

/** A lot under the pointer (or keyboard focus), in viewport pixels. */
export interface LotHover {
  cell: Cell;
  /** Viewport position of the lot's anchor point (where the card should point to). */
  x: number;
  y: number;
  /** From healthTier() in src/design/palette.ts, the one definition shared with the scene and legend. */
  tierLabel: string;
  tierColor: string;
}

/** Imperative controls the page's dotted buttons call. */
export interface IslandHandle {
  zoomBy(factor: number): void;
  fitAll(): void;
  /** Zooms in on the Look here first lot and lights it up. */
  focusLookFirst(): void;
}

export interface IslandStageProps {
  summary: import("../contract").Summary;
  sizeMode: LotSizeMode;
  /** null = all five boroughs. */
  borough: string | null;
  paused: boolean;
  /** True while the right-hand rail is open (the visible island area is narrower). */
  railOpen: boolean;
  onHoverLot: (hover: LotHover | null) => void;
  onSelectLot: (cell: Cell) => void;
  onSelectBorough: (borough: string | null) => void;
  /**
   * Called once, when the opening paint-in of the islands has finished (or at once when motion is reduced,
   * paused, or WebGL is unavailable). The page brings in the "Look here first" card after this.
   */
  onIntroDone?: () => void;
  /** Right-hand space the page's panel takes, in px (0 when folded or still hidden). Framing leaves it free. */
  rightInset?: number;
}
