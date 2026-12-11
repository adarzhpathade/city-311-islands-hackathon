// Shared kit for themed agency lots: the LotBuilder contract, the drawing pen and the
// shared ground/neglect helpers. Every lot file in ./lots/ and agencyLots.ts builds on this.
//
// Each agency code in LOT_BUILDERS gets its own lot drawn with the same gouache materials,
// hand-ruled edges and stroke batches as the garden beds. Agencies without a builder keep the
// existing raised-bed lot. A builder receives the lot's slot (centre lotX/lotZ, ~7 m footprint)
// and a seeded rng, and returns an optional animator for per-frame dynamic strokes.
//
// Health drives neglect through one continuous value, neglectLevel(): 0 at 0.85 (Caught up)
// rising to 1 at 0.10 and below. Every neglect prop has a threshold on that value, so props
// appear one by one as health falls and the lot never snaps between states.

import * as THREE from "three";
import type {Cell} from "../contract";
import {GOUACHE, healthTier} from "../design/palette";
import type {GouacheMaterialLibrary} from "./gouacheMaterials";
import type {StrokeBatch, StrokeOptions} from "./strokeBatch";
import {addHullMesh, addRuledMesh, pick, plantNeglectedScrub} from "./floraProps";

export interface LotContext {
  parent: THREE.Group;
  mats: GouacheMaterialLibrary;
  strokes: StrokeBatch;
  cell: Cell;
  /** Lot centre in island-local metres. */
  lotX: number;
  lotZ: number;
  isLookFirst: boolean;
  /** Seeded per lot, so the lot looks identical whatever order the island is built in. */
  rng: () => number;
  /** Optional geometry cache shared across lots in the scene. */
  geoCache?: Map<string, THREE.BufferGeometry>;
}

/**
 * Per-frame motion for a themed lot. Called once per frame from the dynamic stroke pass.
 * Positions must be scaled by islandScale on x and z, exactly like the other dynamic strokes.
 */
export type LotAnimator = (timeSec: number, dyn: StrokeBatch, islandScale: number) => void;
export type LotBuilder = (ctx: LotContext) => LotAnimator | undefined;

/** Lot-local rectangle: [x0, x1, z0, z1]. */
export type Rect = [number, number, number, number];
export type Vec3 = [number, number, number];

export const GROUND_Y = 0.06; // top of the tinted lot plate; everything in a lot stands on it
export const LOT_HALF = 3.45; // plate half-width, inside the 3.85 highlight loop and the avenues

/** Zones kept free of clutter: look-first flag (back-right), name tag (front), stepping stones (front-right). */
export const GLOBAL_KEEP: Rect[] = [
  [1.9, 3.5, -3.2, -2.1],
  [0.2, 2.6, 2.3, 3.4],
  [1.6, 3.5, 1.6, 3.5],
];

/** 0 = Caught up (health >= 0.85), 1 = Escalate-first floor (health <= 0.10). */
export function neglectLevel(health: number): number {
  return THREE.MathUtils.clamp((0.85 - health) / 0.75, 0, 1);
}

/** Stable seed for a borough x agency lot. */
export function lotSeed(cell: Cell): number {
  let h = 17;
  for (const ch of `${cell.borough}|${cell.agency}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Buildings grow a little with request volume, like the beds do. */
export function volumeScale(total: number): number {
  return 0.94 + 0.12 * Math.sqrt(THREE.MathUtils.clamp(total / 400, 0, 1));
}

export function mixHex(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

export function blocked(x: number, z: number, rects: Rect[]): boolean {
  for (const [x0, x1, z0, z1] of rects) {
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
  }
  return false;
}

/** Point at (u along the lot-local yaw axis, v across it), for parts of a rotated prop. */
export function local(cx: number, cz: number, yaw: number, u: number, v: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [cx + u * c + v * s, cz - u * s + v * c];
}

export interface SolidOpts {
  rx?: number;
  ry?: number;
  rz?: number;
  sy?: number;
  hullPx?: number;
}

/**
 * Small drawing kit over the shared helpers. Every coordinate is lot-local (metres from the lot
 * centre); the kit adds lotX/lotZ itself, so builders read like a plan drawing.
 */
export function createPen(ctx: LotContext) {
  const {parent, mats, strokes, lotX, lotZ} = ctx;
  const cache = ctx.geoCache ?? new Map<string, THREE.BufferGeometry>();
  const geo = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let g = cache.get(key);
    if (!g) {
      g = make();
      cache.set(key, g);
    }
    return g;
  };
  const X = (x: number) => lotX + x;
  const Z = (z: number) => lotZ + z;

  return {
    geo,

    /** Flat ruled box with hand-drawn ink edges. (x, y, z) is the centre. */
    box(
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      color: string,
      ry = 0,
      lineColor?: string,
    ): THREE.Mesh {
      const g = geo(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
      return addRuledMesh(parent, g, mats, strokes, color, [X(x), y, Z(z)], {ry, lineColor});
    },

    /** Painted solid with a constant-pixel umber outline, for rounder forms. */
    solid(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, o: SolidOpts = {}): THREE.Mesh {
      return addHullMesh(parent, g, mats, color, {
        x: X(x),
        y,
        z: Z(z),
        rx: o.rx,
        ry: o.ry,
        rz: o.rz,
        sy: o.sy,
        hullPx: o.hullPx,
      });
    },

    /** Unoutlined flat surface (road, puddle, lot plate). */
    flat(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, shade = 0.35): THREE.Mesh {
      const m = new THREE.Mesh(g, mats.surface({color, flat: true, shade}));
      m.position.set(X(x), y, Z(z));
      parent.add(m);
      return m;
    },

    seg(a: Vec3, b: Vec3, opts: StrokeOptions): void {
      strokes.addSegment([X(a[0]), a[1], Z(a[2])], [X(b[0]), b[1], Z(b[2])], opts);
    },

    line(pts: Vec3[], opts: StrokeOptions & {overshoot?: number}): void {
      strokes.addPolyline(
        pts.map(p => [X(p[0]), p[1], Z(p[2])] as Vec3),
        opts,
      );
    },
  };
}

export type Pen = ReturnType<typeof createPen>;

/** Lot-local, then world-scaled helper for animators. */
export function worldXZ(ctx: LotContext, x: number, z: number, s: number): [number, number] {
  return [(ctx.lotX + x) * s, (ctx.lotZ + z) * s];
}

/** Tinted lot plate (health tier colour) with a painted tier-coloured frame. */
export function addLotGround(ctx: LotContext, pen: Pen): void {
  const tier = healthTier(ctx.cell.health);
  const tint = mixHex(GOUACHE.meadow, tier.fill, 0.42);
  pen.flat(new THREE.BoxGeometry(LOT_HALF * 2, 0.02, LOT_HALF * 2), 0, GROUND_Y - 0.01, 0, tint, 0.2);
  const h = LOT_HALF;
  pen.line(
    [
      [-h, 0.075, -h],
      [h, 0.075, -h],
      [h, 0.075, h],
      [-h, 0.075, h],
      [-h, 0.075, -h],
    ],
    {color: tier.trim, width: 0.06, minPx: 1.2, maxPx: 3.2, opacity: 0.7, overshoot: 0.04},
  );
}

/**
 * Shared neglect clutter (signal b): weed clumps and litter scraps at the lot edge, more of
 * them as neglectLevel rises. Nothing is placed on a healthy lot.
 */
export function addGroundClutter(ctx: LotContext, pen: Pen, n: number, keepOut: Rect[]): void {
  const {rng} = ctx;
  const keep = [...keepOut, ...GLOBAL_KEEP];
  const free = (): [number, number] | null => {
    for (let i = 0; i < 14; i++) {
      const x = (rng() * 2 - 1) * (LOT_HALF - 0.35);
      const z = (rng() * 2 - 1) * (LOT_HALF - 0.35);
      if (!blocked(x, z, keep)) return [x, z];
    }
    return null;
  };

  const weeds = Math.round(n * 7);
  for (let i = 0; i < weeds; i++) {
    const p = free();
    if (!p) break;
    plantNeglectedScrub(ctx.parent, ctx.mats, ctx.strokes, ctx.lotX + p[0], GROUND_Y, ctx.lotZ + p[1], n > 0.6, rng);
  }

  const scraps = Math.round(n * 16);
  const scrapColors = ["#fbf8f2", "#f3b62a", "#cfe4f3", "#9c9282", "#c44536"];
  for (let i = 0; i < scraps; i++) {
    const p = free();
    if (!p) break;
    const a = rng() * Math.PI;
    const len = 0.16 + rng() * 0.1;
    const dx = (Math.cos(a) * len) / 2;
    const dz = (Math.sin(a) * len) / 2;
    pen.seg([p[0] - dx, 0.08, p[1] - dz], [p[0] + dx, 0.08, p[1] + dz], {
      color: pick(scrapColors, rng),
      width: 0.07,
      minPx: 1.2,
      maxPx: 3,
      opacity: 0.9,
    });
  }
}
