// Pure geographic layout, compact polyomino footprints, camera framing, and viewport free-area math
// for City 311 Islands. No Three.js or DOM dependencies so every calculation can be unit-tested in Node.

import type {Borough, Cell} from "../contract";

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

export interface GridSlot {
  a: number;
  b: number;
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

export interface LocalIslandBounds {
  minEast: number;
  maxEast: number;
  minNorth: number;
  maxNorth: number;
}

export interface IslandPlacement {
  borough: string;
  east: number;
  north: number;
  worldX: number;
  worldZ: number;
  scale: number;
  /** Local unscaled east/north bounds of this island's compact footprint. */
  localBounds?: LocalIslandBounds;
}

// Camera angles must stay in sync with createSharedUniforms() in gouacheMaterials.ts
export const CAMERA_ELEV_RAD = (34 * Math.PI) / 180;
export const SIN_ELEV = Math.sin(CAMERA_ELEV_RAD);
export const COS_ELEV = Math.cos(CAMERA_ELEV_RAD);
const SQRT2 = Math.SQRT2;

// Single-island showcase (kit.html) slab half-extent: (2 + 0.5) * 9.4 + 2.2 = 25.7 m
export const ISLAND_HALF_EXTENT = 25.7;
export const ISLAND_DIAMOND_HALF = ISLAND_HALF_EXTENT * SQRT2;

// Compact all5 island grid constants
export const COMPACT_LOT_STEP = 8.4; // 6.9m lot plate + 1.5m sandy path
export const COMPACT_SHORELINE = 1.65;
export const COMPACT_MAX_DIAMOND_HALF = 22.5;

/**
 * Geographic positions of the five NYC boroughs in screen-aligned (east, north) metres,
 * spaced for compact islands so they fill the viewport cleanly while staying geographically true.
 */
export const BOROUGH_LAYOUT_EN: Record<string, EastNorth> = {
  MANHATTAN: {east: -31, north: 20},
  BRONX: {east: 17, north: 56},
  QUEENS: {east: 57, north: 5},
  BROOKLYN: {east: 16, north: -41},
  "STATEN ISLAND": {east: -55, north: -46},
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

/**
 * Ordered 4-connected grid slots around the central plaza (0, 0) for `count` department lots.
 * Inner 8 surround the plaza; extra lots expand symmetrically as compact lobes with zero empty squares.
 */
export function compactSlotsForCount(count: number): GridSlot[] {
  if (count <= 0) return [];

  const inner: GridSlot[] = [
    {a: 1, b: 1},
    {a: 1, b: 0},
    {a: 0, b: 1},
    {a: 1, b: -1},
    {a: -1, b: 1},
    {a: 0, b: -1},
    {a: -1, b: 0},
    {a: -1, b: -1},
  ];

  // Outer ring 2 ordered so every prefix is 4-connected and keeps a compact silhouette
  const ring2: GridSlot[] = [
    {a: 0, b: 2},
    {a: 2, b: 0},
    {a: -2, b: 0},
    {a: 0, b: -2},
    {a: 1, b: 2},
    {a: 2, b: 1},
    {a: -1, b: 2},
    {a: 2, b: -1},
    {a: 1, b: -2},
    {a: -2, b: 1},
    {a: -1, b: -2},
    {a: -2, b: -1},
    {a: 2, b: 2},
    {a: 2, b: -2},
    {a: -2, b: 2},
    {a: -2, b: -2},
  ];

  const slots: GridSlot[] = [...inner, ...ring2];
  if (count <= slots.length) return slots.slice(0, count);

  // Fallback spiral for custom CSVs with > 24 agencies in one borough
  for (let ring = 3; slots.length < count && ring <= 6; ring++) {
    const ringPts: GridSlot[] = [];
    for (let a = -ring; a <= ring; a++) {
      for (let b = -ring; b <= ring; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) === ring) ringPts.push({a, b});
      }
    }
    ringPts.sort((p, q) => Math.abs(p.a) + Math.abs(p.b) - (Math.abs(q.a) + Math.abs(q.b)) || q.a + q.b - (p.a + p.b));
    slots.push(...ringPts);
  }
  return slots.slice(0, count);
}

/**
 * Computes the clockwise rounded shoreline polygon (in island-local [x, z] metres) wrapping
 * the central plaza (0, 0) and all placed lot slots with a uniform shoreline margin.
 */
export function computeCompactIslandPolygon(
  slots: readonly GridSlot[],
  step = COMPACT_LOT_STEP,
  shoreline = COMPACT_SHORELINE,
): Array<[number, number]> {
  const occupied = new Set<string>(["0,0"]);
  const cells: GridSlot[] = [{a: 0, b: 0}];
  for (const s of slots) {
    const k = `${s.a},${s.b}`;
    if (!occupied.has(k)) {
      occupied.add(k);
      cells.push(s);
    }
  }

  interface DirEdge {
    u0: number;
    v0: number;
    u1: number;
    v1: number;
    nx: number;
    nz: number;
    used: boolean;
  }

  const edges: DirEdge[] = [];
  const has = (a: number, b: number) => occupied.has(`${a},${b}`);

  // Clockwise edges in (x, z) where +x is right, +z is down
  for (const {a, b} of cells) {
    if (!has(a, b - 1)) edges.push({u0: a, v0: b, u1: a + 1, v1: b, nx: 0, nz: -1, used: false});
    if (!has(a + 1, b)) edges.push({u0: a + 1, v0: b, u1: a + 1, v1: b + 1, nx: 1, nz: 0, used: false});
    if (!has(a, b + 1)) edges.push({u0: a + 1, v0: b + 1, u1: a, v1: b + 1, nx: 0, nz: 1, used: false});
    if (!has(a - 1, b)) edges.push({u0: a, v0: b + 1, u1: a, v1: b, nx: -1, nz: 0, used: false});
  }

  const startMap = new Map<string, DirEdge[]>();
  for (const e of edges) {
    const key = `${e.u0},${e.v0}`;
    const list = startMap.get(key) ?? [];
    list.push(e);
    startMap.set(key, list);
  }

  // Trace outer boundary loop (pick leftmost/outermost edge first)
  edges.sort((p, q) => p.v0 - q.v0 || p.u0 - q.u0);
  const loop: DirEdge[] = [];
  let cur: DirEdge | undefined = edges[0];
  while (cur && !cur.used) {
    cur.used = true;
    loop.push(cur);
    const nexts: DirEdge[] = (startMap.get(`${cur.u1},${cur.v1}`) ?? []).filter(e => !e.used);
    if (nexts.length === 0) break;
    if (nexts.length === 1) {
      cur = nexts[0];
    } else {
      // Turn right first to stay on the outer perimeter if two cells ever touch diagonally
      const dx = cur.u1 - cur.u0;
      const dz = cur.v1 - cur.v0;
      nexts.sort((p, q) => {
        const crossP = dx * (p.v1 - p.v0) - dz * (p.u1 - p.u0);
        const crossQ = dx * (q.v1 - q.v0) - dz * (q.u1 - q.u0);
        return crossQ - crossP;
      });
      cur = nexts[0];
    }
  }

  // Merge collinear edges
  const merged: DirEdge[] = [];
  for (const e of loop) {
    const prev = merged[merged.length - 1];
    if (prev && prev.nx === e.nx && prev.nz === e.nz) {
      prev.u1 = e.u1;
      prev.v1 = e.v1;
    } else {
      merged.push({...e});
    }
  }
  if (merged.length > 1) {
    const first = merged[0];
    const last = merged[merged.length - 1];
    if (first.nx === last.nx && first.nz === last.nz) {
      first.u0 = last.u0;
      first.v0 = last.v0;
      merged.pop();
    }
  }

  // Offset corners outward along adjacent edge normals
  const n = merged.length;
  const poly: Array<{x: number; z: number; convex: boolean}> = [];
  for (let i = 0; i < n; i++) {
    const prev = merged[(i - 1 + n) % n];
    const curr = merged[i];
    const vx = (curr.u0 - 0.5) * step;
    const vz = (curr.v0 - 0.5) * step;
    const ox = (prev.nx + curr.nx) * shoreline;
    const oz = (prev.nz + curr.nz) * shoreline;
    const d1x = prev.u1 - prev.u0;
    const d1z = prev.v1 - prev.v0;
    const d2x = curr.u1 - curr.u0;
    const d2z = curr.v1 - curr.v0;
    const convex = d1x * d2z - d1z * d2x > 0;
    poly.push({x: vx + ox, z: vz + oz, convex});
  }

  // Round each corner with a smooth circular fillet
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const pPrev = poly[(i - 1 + n) % n];
    const pCurr = poly[i];
    const pNext = poly[(i + 1) % n];

    const vxIn = pCurr.x - pPrev.x;
    const vzIn = pCurr.z - pPrev.z;
    const lenIn = Math.hypot(vxIn, vzIn) || 1;
    const vxOut = pNext.x - pCurr.x;
    const vzOut = pNext.z - pCurr.z;
    const lenOut = Math.hypot(vxOut, vzOut) || 1;

    const targetR = pCurr.convex ? 3.2 : 1.45;
    const r = Math.min(targetR, 0.42 * Math.min(lenIn, lenOut));
    const uxIn = vxIn / lenIn;
    const uzIn = vzIn / lenIn;
    const uxOut = vxOut / lenOut;
    const uzOut = vzOut / lenOut;

    const pA = {x: pCurr.x - uxIn * r, z: pCurr.z - uzIn * r};
    const pB = {x: pCurr.x + uxOut * r, z: pCurr.z + uzOut * r};
    // Tangent circle center for 90-deg corner
    const cx = pA.x + pB.x - pCurr.x;
    const cz = pA.z + pB.z - pCurr.z;
    const startAng = Math.atan2(pA.z - cz, pA.x - cx);
    let endAng = Math.atan2(pB.z - cz, pB.x - cx);
    let dAng = endAng - startAng;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    endAng = startAng + dAng;

    const segs = 5;
    for (let k = 0; k <= segs; k++) {
      const ang = startAng + (k / segs) * (endAng - startAng);
      out.push([cx + Math.cos(ang) * r, cz + Math.sin(ang) * r]);
    }
  }

  return out;
}

export function computePolygonLocalBounds(rimPts: ReadonlyArray<[number, number]>): LocalIslandBounds {
  let minEast = Infinity;
  let maxEast = -Infinity;
  let minNorth = Infinity;
  let maxNorth = -Infinity;
  for (const [x, z] of rimPts) {
    const en = worldXZToEastNorth(x, z);
    minEast = Math.min(minEast, en.east);
    maxEast = Math.max(maxEast, en.east);
    minNorth = Math.min(minNorth, en.north);
    maxNorth = Math.max(maxNorth, en.north);
  }
  if (!Number.isFinite(minEast)) {
    return {
      minEast: -COMPACT_MAX_DIAMOND_HALF,
      maxEast: COMPACT_MAX_DIAMOND_HALF,
      minNorth: -COMPACT_MAX_DIAMOND_HALF,
      maxNorth: COMPACT_MAX_DIAMOND_HALF,
    };
  }
  return {minEast, maxEast, minNorth, maxNorth};
}

export function boroughMetricValue(borough: Borough, mode: SceneSizeMode): number {
  if (mode === "raw") return borough.total;
  if (mode === "per100k") return borough.per100k ?? borough.total;
  return borough.per100kExcludingNypd ?? borough.total;
}

/** Largest island scale: the island with the biggest metric value in the active mode. */
export const BOROUGH_SCALE_MAX = 1.1;
/** Smallest scale as a fraction of BOROUGH_SCALE_MAX, so tiny islands stay readable. */
export const BOROUGH_SCALE_FLOOR = 0.5;

/**
 * Computes per-borough island scale factors for the active size mode.
 *
 * Rule: scale = BOROUGH_SCALE_MAX * max(BOROUGH_SCALE_FLOOR, sqrt(value / maxValue)).
 * Footprint area goes with scale squared, so above the floor an island's area is proportional
 * to its metric. Islands with value / maxValue below 0.25 are drawn at the floor size
 * (BOROUGH_SCALE_MAX * BOROUGH_SCALE_FLOOR = 0.55) so they stay readable.
 */
export function computeBoroughScales(
  boroughs: readonly Borough[],
  mode: SceneSizeMode,
): Record<string, number> {
  const vals = boroughs.map(b => boroughMetricValue(b, mode));
  const maxV = Math.max(1, ...vals);
  const scales: Record<string, number> = {};
  for (const b of boroughs) {
    const ratio = Math.max(0, Math.min(1, boroughMetricValue(b, mode) / maxV));
    scales[b.name] = BOROUGH_SCALE_MAX * Math.max(BOROUGH_SCALE_FLOOR, Math.sqrt(ratio));
  }
  return scales;
}

/** Computes world positions, scales, and compact footprint bounds for all boroughs present in Summary. */
export function computeFiveIslandLayout(
  boroughs: readonly Borough[],
  mode: SceneSizeMode,
  cells?: readonly Cell[],
): IslandPlacement[] {
  const scales = computeBoroughScales(boroughs, mode);
  return boroughs.map((b, idx) => {
    const en = BOROUGH_LAYOUT_EN[b.name] ?? {east: (idx - 2) * 58, north: 0};
    const {x, z} = eastNorthToWorldXZ(en.east, en.north);
    let localBounds: LocalIslandBounds | undefined;
    if (cells) {
      const count = cells.filter(c => c.borough === b.name).length;
      const slots = compactSlotsForCount(count);
      const poly = computeCompactIslandPolygon(slots);
      localBounds = computePolygonLocalBounds(poly);
    }
    return {
      borough: b.name,
      east: en.east,
      north: en.north,
      worldX: x,
      worldZ: z,
      scale: scales[b.name] ?? 1,
      localBounds,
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
  rightInset?: number,
): ViewportInsets {
  const compactH = viewportH <= 800;
  const effectiveRight = rightInset ?? (railOpen ? 412 : 0);
  const hasRoomForRail = effectiveRight > 0 && viewportW >= 900;

  return {
    // Bottom-left zoom controls span x 20..236 and the borough pills x 20..140, so the free area
    // starts right of them. Staten Island sits bottom-left and must not drift under the controls.
    left: 244,
    top: compactH ? 128 : viewportH >= 1000 ? 156 : 140,
    right: hasRoomForRail ? effectiveRight + 14 : 20,
    bottom: compactH ? 96 : 92,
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

/** Computes projected screen-plane bounding box (in world metres) for a single island placement. */
export function computePlacementScreenBounds(
  p: IslandPlacement,
  headroomTop = 5.4,
): ScreenBounds {
  const lb = p.localBounds;
  const minE = lb ? lb.minEast * p.scale : -COMPACT_MAX_DIAMOND_HALF * p.scale;
  const maxE = lb ? lb.maxEast * p.scale : COMPACT_MAX_DIAMOND_HALF * p.scale;
  const minN = lb ? lb.minNorth * p.scale : -COMPACT_MAX_DIAMOND_HALF * p.scale;
  const maxN = lb ? lb.maxNorth * p.scale : COMPACT_MAX_DIAMOND_HALF * p.scale;

  const northScreen = p.north * SIN_ELEV;
  return {
    minEast: p.east + minE,
    maxEast: p.east + maxE,
    minNorthScreen: northScreen + minN * SIN_ELEV - 2.0,
    maxNorthScreen: northScreen + maxN * SIN_ELEV + headroomTop,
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
    const b = computePlacementScreenBounds(p, 5.4);
    minEast = Math.min(minEast, b.minEast);
    maxEast = Math.max(maxEast, b.maxEast);
    minNorthScreen = Math.min(minNorthScreen, b.minNorthScreen);
    maxNorthScreen = Math.max(maxNorthScreen, b.maxNorthScreen);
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
  paddingPx = 14,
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
  rightInset?: number,
): boolean {
  const effectiveRight = rightInset ?? (railOpen ? 412 : 0);
  const rightLimit = effectiveRight > 0 && canvasW >= 900 ? canvasW - effectiveRight - 6 : canvasW - 14;
  const dockTop = canvasH - 84;

  if (sx - marginX < 12 || sx + marginX > rightLimit) return false;
  if (sy - marginTop < 12 || sy > dockTop) return false;

  // Bottom-left legend card (340px wide at left:20, bottom:20) and map-controls (bottom:136)
  if (sx - marginX < 366 && sy > canvasH - 134) return false;
  if (sx - marginX < 242 && sy > canvasH - 190) return false;

  // Top-left masthead meta + Open CSV + borough pills column (left:20)
  if (sx - marginX < 175 && sy < 435) return false;
  if (sx - marginX < 710 && sy < 172) return false;

  return true;
}
