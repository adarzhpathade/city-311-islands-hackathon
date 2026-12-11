// Pure geographic layout, camera framing, and viewport free-area math for City 311 Islands.
// No Three.js or DOM dependencies so every calculation can be unit-tested in Node.

import type {Borough} from "../contract";

export type SceneSizeMode = "raw" | "per100k" | "noNypd";

export interface EastNorth {
  /** Screen-aligned east coordinate in world metres (+ = screen right). */
  east: number;
  /** Screen-aligned north coordinate in world metres (+ = screen up). */
  north: number;
}

export interface WorldXZ {
  x: number;
  z: number;
}

export interface ViewportInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface FreeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface ScreenBounds {
  minEast: number;
  maxEast: number;
  minNorthScreen: number;
  maxNorthScreen: number;
}

export interface IslandPlacement {
  borough: string;
  east: number;
  north: number;
  worldX: number;
  worldZ: number;
  scale: number;
}

// Camera angles must stay in sync with createSharedUniforms() in gouacheMaterials.ts
export const CAMERA_ELEV_RAD = (34 * Math.PI) / 180;
export const SIN_ELEV = Math.sin(CAMERA_ELEV_RAD);
export const COS_ELEV = Math.cos(CAMERA_ELEV_RAD);
const SQRT2 = Math.SQRT2;

// Base island slab half-extent in local (x, z) metres: (2 + 0.5) * 9.4 + 2.2 = 25.7 m
export const ISLAND_HALF_EXTENT = 25.7;
// Half-diagonal of the rotated-45-deg island square in screen-east/north metres
export const ISLAND_DIAMOND_HALF = ISLAND_HALF_EXTENT * SQRT2;

/**
 * Geographic positions of the five NYC boroughs in screen-aligned (east, north) metres.
 * Manhattan centre-northwest, Bronx northeast, Queens east, Brooklyn southeast, Staten Island southwest.
 * Pairwise Manhattan distance (|dEast| + |dNorth|) is >= 98m so diamonds never touch even at max scale.
 */
export const BOROUGH_LAYOUT_EN: Record<string, EastNorth> = {
  MANHATTAN: {east: -34, north: 26},
  BRONX: {east: 22, north: 68},
  QUEENS: {east: 72, north: 6},
  BROOKLYN: {east: 24, north: -46},
  "STATEN ISLAND": {east: -64, north: -56},
};

/** Converts screen-aligned (east, north) ground coordinates to Three.js world (x, z). */
export function eastNorthToWorldXZ(east: number, north: number): WorldXZ {
  return {
    x: (east - north) / SQRT2,
    z: (-east - north) / SQRT2,
  };
}

/** Inverse of eastNorthToWorldXZ(). */
export function worldXZToEastNorth(x: number, z: number): EastNorth {
  return {
    east: (x - z) / SQRT2,
    north: -(x + z) / SQRT2,
  };
}

export function boroughMetricValue(borough: Borough, mode: SceneSizeMode): number {
  if (mode === "raw") return borough.total;
  if (mode === "per100k") return borough.per100k ?? borough.total;
  return borough.per100kExcludingNypd ?? borough.total;
}

/**
 * Computes per-borough island scale factors for the active size mode.
 * Kept in [0.78, 1.08] so every island's lots remain legible while size differences read clearly.
 */
export function computeBoroughScales(
  boroughs: readonly Borough[],
  mode: SceneSizeMode,
): Record<string, number> {
  const vals = boroughs.map(b => boroughMetricValue(b, mode));
  const maxV = Math.max(1, ...vals);
  const scales: Record<string, number> = {};
  for (const b of boroughs) {
    const ratio = Math.max(0.08, Math.min(1, boroughMetricValue(b, mode) / maxV));
    scales[b.name] = 0.72 + 0.36 * Math.sqrt(ratio);
  }
  return scales;
}

/** Computes world positions and scales for all boroughs present in Summary. */
export function computeFiveIslandLayout(
  boroughs: readonly Borough[],
  mode: SceneSizeMode,
): IslandPlacement[] {
  const scales = computeBoroughScales(boroughs, mode);
  return boroughs.map((b, idx) => {
    const en = BOROUGH_LAYOUT_EN[b.name] ?? {east: (idx - 2) * 85, north: 0};
    const {x, z} = eastNorthToWorldXZ(en.east, en.north);
    return {
      borough: b.name,
      east: en.east,
      north: en.north,
      worldX: x,
      worldZ: z,
      scale: scales[b.name] ?? 1,
    };
  });
}

/**
 * Returns the viewport insets occupied by Morning Review's fixed chrome:
 * top-left masthead + borough pills, bottom-left controls + legend, bottom dock, and optional right rail.
 */
export function computeMorningFreeInsets(
  viewportW: number,
  viewportH: number,
  railOpen: boolean,
): ViewportInsets {
  const compactH = viewportH <= 800;
  const compactW = viewportW <= 1400;
  const hasRoomForRail = railOpen && viewportW >= 900;

  return {
    left: compactW ? 215 : 200,
    top: compactH ? 132 : 148,
    right: hasRoomForRail ? 426 : 24,
    bottom: compactH ? 108 : 102,
  };
}

/** Computes the usable rectangle inside the canvas after subtracting HUD insets. */
export function computeFreeRect(
  canvasW: number,
  canvasH: number,
  insets: ViewportInsets,
): FreeRect {
  const left = Math.max(0, Math.min(insets.left, canvasW * 0.45));
  const top = Math.max(0, Math.min(insets.top, canvasH * 0.45));
  const right = Math.max(left + 120, canvasW - Math.max(0, insets.right));
  const bottom = Math.max(top + 120, canvasH - Math.max(0, insets.bottom));
  const width = Math.max(120, right - left);
  const height = Math.max(120, bottom - top);
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

/** Computes projected screen-plane bounding box (in world metres) for a set of island placements. */
export function computeArchipelagoScreenBounds(
  placements: readonly IslandPlacement[],
): ScreenBounds {
  let minEast = Infinity;
  let maxEast = -Infinity;
  let minNorthScreen = Infinity;
  let maxNorthScreen = -Infinity;

  for (const p of placements) {
    const halfW = ISLAND_DIAMOND_HALF * p.scale;
    const halfH = ISLAND_DIAMOND_HALF * p.scale * SIN_ELEV;
    const northScreen = p.north * SIN_ELEV;

    minEast = Math.min(minEast, p.east - halfW);
    maxEast = Math.max(maxEast, p.east + halfW);
    minNorthScreen = Math.min(minNorthScreen, northScreen - halfH - 2.2);
    // Extra headroom above top edge for tall trees and island name tag
    maxNorthScreen = Math.max(maxNorthScreen, northScreen + halfH + 9.5);
  }

  if (!Number.isFinite(minEast)) {
    return {minEast: -40, maxEast: 40, minNorthScreen: -25, maxNorthScreen: 25};
  }
  return {minEast, maxEast, minNorthScreen, maxNorthScreen};
}

/**
 * Computes camera target (worldX, worldZ) and orthographic zoom (CSS px/m) so that
 * `bounds` fits cleanly inside `freeRect` of a `canvasW x canvasH` viewport.
 */
export function computeCameraFit(
  bounds: ScreenBounds,
  freeRect: FreeRect,
  canvasW: number,
  canvasH: number,
  minZoom: number,
  maxZoom: number,
  paddingPx = 20,
): {targetX: number; targetZ: number; zoom: number} {
  const spanEast = Math.max(10, bounds.maxEast - bounds.minEast);
  const spanNorthScreen = Math.max(10, bounds.maxNorthScreen - bounds.minNorthScreen);

  const availW = Math.max(80, freeRect.width - paddingPx * 2);
  const availH = Math.max(80, freeRect.height - paddingPx * 2);

  const rawZoom = Math.min(availW / spanEast, availH / spanNorthScreen);
  const zoom = Math.max(minZoom, Math.min(maxZoom, rawZoom));

  const centerEast = (bounds.minEast + bounds.maxEast) / 2;
  const centerNorthScreen = (bounds.minNorthScreen + bounds.maxNorthScreen) / 2;

  // Offset camera target so bounds center projects to freeRect center instead of canvas center
  const dxPx = freeRect.centerX - canvasW / 2;
  const dyPx = freeRect.centerY - canvasH / 2;

  const targetEast = centerEast - dxPx / zoom;
  const targetNorth = (centerNorthScreen + dyPx / zoom) / SIN_ELEV;
  const {x: targetX, z: targetZ} = eastNorthToWorldXZ(targetEast, targetNorth);

  return {targetX, targetZ, zoom};
}

/**
 * Checks whether a DOM tag anchor (with bottom-center alignment) stays clear of the
 * right rail, bottom dock, bottom-left legend/controls, and top-left masthead/pills.
 */
export function isTagInFreeArea(
  sx: number,
  sy: number,
  canvasW: number,
  canvasH: number,
  railOpen: boolean,
  marginX = 64,
  marginTop = 36,
): boolean {
  const rightLimit = railOpen && canvasW >= 900 ? canvasW - 418 : canvasW - 14;
  const dockTop = canvasH - 86;

  if (sx - marginX < 12 || sx + marginX > rightLimit) return false;
  if (sy - marginTop < 12 || sy > dockTop) return false;

  // Bottom-left legend card (340px wide at left:20, bottom:20) and map-controls (bottom:136)
  if (sx - marginX < 366 && sy > canvasH - 134) return false;
  if (sx - marginX < 242 && sy > canvasH - 190) return false;

  // Top-left masthead meta + borough pills column (left:20)
  if (sx - marginX < 185 && sy < 425) return false;
  if (sx - marginX < 520 && sy < 146) return false;

  return true;
}
