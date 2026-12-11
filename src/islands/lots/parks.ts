// Themed lot: Parks (DPR). A small neighbourhood park: fountain plaza, four trees, a bench,
// a flower bed and a swing set, with a ranger walking the plaza and a child on the swing.
//
// Most Parks requests in our data are about trees (damaged, overgrown, dead or dying), so
// neglect is told mainly through the trees: crowns yellow, reported trees get a red tag,
// branches overgrow the path, a limb breaks and hangs, then falls, and one tree dies.
// The fountain weakens to a dribble and then runs dry; the swing breaks.

import * as THREE from "three";
import {
  addHullMesh,
  addFallenTreeBranch,
  buildParkBench,
  plantHealthyBloom,
  plantNeglectedScrub,
  createInspectorFigure,
} from "../floraProps";
import {
  addGroundClutter,
  addLotGround,
  createPen,
  GROUND_Y,
  mixHex,
  neglectLevel,
  worldXZ,
  type LotContext,
  type LotBuilder,
  type Pen,
  type Rect,
} from "../lotKit";

type TreeKind = "oak" | "blossom" | "birch";

interface TreeSpec {
  kind: TreeKind;
  x: number;
  z: number;
  scale: number;
  /** Neglect level at which this tree is tagged as reported (red band on the trunk). */
  tagAt: number;
}

const PLAZA = {x: 0.35, z: -0.15, r: 1.2};
const FOUNTAIN_R = 0.55;
const SWING = {x: 2.55, z: 0.35};
const BED = {x: -1.25, z: 2.45};

const TREES: TreeSpec[] = [
  {kind: "oak", x: -2.35, z: -2.25, scale: 0.62, tagAt: 0.12},
  {kind: "birch", x: 2.55, z: -1.05, scale: 0.56, tagAt: 0.3},
  {kind: "oak", x: -2.6, z: 1.45, scale: 0.56, tagAt: 0.5},
  {kind: "blossom", x: -0.55, z: -2.6, scale: 0.52, tagAt: 0.7},
];
/** Index into TREES of the tree that dies at high neglect, and of the one that loses a limb. */
const DYING_TREE = 3;
const LIMB_TREE = 1;

const CROWNS: Record<TreeKind, {main: string; alt: string; hull: string; bark: string}> = {
  oak: {main: "#6cb350", alt: "#86b04e", hull: "#36632a", bark: "#825636"},
  birch: {main: "#8cc45a", alt: "#86b04e", hull: "#36632a", bark: "#efeae0"},
  blossom: {main: "#f4aab8", alt: "#f8c8d2", hull: "#9e3f5c", bark: "#825636"},
};

/** Healthy green to autumn olive to rust, as neglect rises. */
function witherColor(base: string, w: number): string {
  if (w <= 0) return base;
  if (w < 0.5) return mixHex(base, "#b5a03e", w * 2);
  return mixHex("#b5a03e", "#b4612f", (w - 0.5) * 2);
}

/**
 * One park tree. `wither` (0..1) yellows and thins the crown; `dead` draws bare branches only.
 */
function parkTree(ctx: LotContext, pen: Pen, t: TreeSpec, wither: number, dead: boolean): number {
  const {parent, mats, lotX, lotZ} = ctx;
  const s = t.scale;
  const c = CROWNS[t.kind];
  const trunkH = (t.kind === "birch" ? 2.3 : 1.85) * s;
  const trunkGeo = pen.geo(`dpr:trunk:${t.kind}:${s}`, () => new THREE.CylinderGeometry(0.11 * s, 0.21 * s, trunkH, 8));
  addHullMesh(parent, trunkGeo, mats, dead ? "#6e5540" : c.bark, {x: lotX + t.x, y: GROUND_Y + trunkH / 2, z: lotZ + t.z, hullPx: 1.3});

  if (t.kind === "birch") {
    for (let m = 0; m < 3; m++) {
      const my = GROUND_Y + (0.45 + m * 0.42) * s;
      pen.seg([t.x - 0.09 * s, my, t.z + 0.15 * s], [t.x + 0.07 * s, my, t.z + 0.15 * s], {
        color: "#4a3528",
        width: 0.04,
        minPx: 1,
        maxPx: 2.4,
      });
    }
  }

  const top = GROUND_Y + trunkH;
  if (dead) {
    // Bare, crooked branches: the "dead or dying tree" request.
    const arms: Array<[number, number, number]> = [
      [0.75, 0.55, 0.1],
      [-0.7, 0.5, 0.25],
      [0.2, 0.85, -0.45],
      [-0.25, 0.7, -0.5],
      [0.05, 1.0, 0.4],
    ];
    for (const [ax, ay, az] of arms) {
      pen.line(
        [
          [t.x, top - 0.25 * s, t.z],
          [t.x + ax * 0.55 * s, top + ay * 0.6 * s, t.z + az * 0.55 * s],
          [t.x + ax * s, top + ay * s, t.z + az * s],
        ],
        {color: "#5c3920", width: 0.1 * s + 0.03, minPx: 1.8, maxPx: 4.6, taper: 0.8, sway: 0.08},
      );
    }
    return top;
  }

  const clumps: Array<[number, number, number, number, boolean]> = [
    [0, 2.55, 0, 1.02, true],
    [0.18, 3.15, -0.12, 0.74, false],
    [-0.62, 2.35, 0.35, 0.66, false],
    [0.65, 2.32, 0.28, 0.64, true],
    [0.05, 2.42, -0.66, 0.62, true],
  ];
  // A withered crown thins out: the top and one side clump drop away.
  const keep = wither > 0.75 ? 3 : wither > 0.45 ? 4 : 5;
  clumps.slice(0, keep).forEach(([ox, oy, oz, r, isMain], k) => {
    const col = witherColor(isMain ? c.main : c.alt, THREE.MathUtils.clamp(wither + (k % 2 ? 0.08 : -0.04), 0, 1));
    const g = pen.geo(`dpr:clump:${r}:${s}`, () => new THREE.SphereGeometry(r * s, 12, 9));
    addHullMesh(parent, g, mats, col, {
      x: lotX + t.x + ox * s,
      y: GROUND_Y + (oy - 0.1) * s,
      z: lotZ + t.z + oz * s,
      sy: 0.86,
      hullPx: 1.35,
      hullColor: wither > 0.5 ? "#6b4a22" : c.hull,
      swayAmp: 0.32,
      swayBaseY: 0,
    });
  });

  // Leaf dabs on the sun side; they turn with the crown.
  for (let d = 0; d < 7; d++) {
    const a = (ctx.rng() - 0.5) * 2.4 + Math.PI * 0.25;
    const rad = (0.85 + ctx.rng() * 0.35) * s;
    const px = t.x + Math.cos(a) * rad;
    const pz = t.z + Math.sin(a) * rad;
    const py = GROUND_Y + (2.1 + ctx.rng() * 1.0) * s;
    const healthy = t.kind === "blossom" ? (d % 2 ? "#ffffff" : "#cf4a7f") : d % 2 ? "#3f7f45" : "#a7d96c";
    pen.seg([px - 0.06, py, pz + 0.04], [px + 0.06, py + 0.05, pz - 0.04], {
      color: wither > 0.3 ? pick2(d, "#d9a441", "#b4612f") : healthy,
      width: 0.13 * s,
      minPx: 1.8,
      maxPx: 6,
      sway: 0.35,
      taper: 0.5,
    });
  }
  return top;
}

function pick2(i: number, a: string, b: string): string {
  return i % 2 ? a : b;
}

/** Red "reported" band around a trunk, with a small paper tag hanging from it. */
function treeTag(pen: Pen, t: TreeSpec): void {
  const y = GROUND_Y + 0.8 * t.scale + 0.1;
  const r = 0.18 * t.scale + 0.03;
  pen.solid(pen.geo(`dpr:band:${r}`, () => new THREE.CylinderGeometry(r, r, 0.16, 10)), t.x, y, t.z, "#c44536", {hullPx: 1.2});
  // Two ribbon tails so the mark reads from the overview distance.
  for (const dx of [-0.07, 0.07]) {
    pen.seg([t.x + dx, y, t.z + r], [t.x + dx * 2.2, y - 0.32, t.z + r + 0.06], {color: "#c44536", width: 0.07, minPx: 1.6, maxPx: 3.6, taper: 0.3});
  }
  pen.box(0.18, 0.22, 0.02, t.x + 0.02, y - 0.2, t.z + r + 0.03, "#fbf8f2");
}

export const buildParksLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {parent, mats, strokes, rng, lotX, lotZ} = ctx;

  const keepOut: Rect[] = [
    [PLAZA.x - PLAZA.r - 0.1, PLAZA.x + PLAZA.r + 0.1, PLAZA.z - PLAZA.r - 0.1, PLAZA.z + PLAZA.r + 0.1],
    [-3.5, PLAZA.x, PLAZA.z - 0.45, PLAZA.z + 0.45], // west path
    [0.6, 2.0, 0.4, 2.0], // path to the stepping stones
    [SWING.x - 0.55, SWING.x + 0.55, SWING.z - 0.95, SWING.z + 0.95],
    [BED.x - 1.0, BED.x + 1.0, BED.z - 0.45, BED.z + 0.45],
    [-2.4, -0.6, 0.3, 1.0], // bench + bin
    ...TREES.map(t => [t.x - 0.4, t.x + 0.4, t.z - 0.4, t.z + 0.4] as Rect),
  ];

  addLotGround(ctx, pen);

  // Grass grows long and dry beside the paths when nobody mows (before clutter, so it sits under it).
  const grassBlades = Math.round(Math.max(0, n - 0.2) * 40);
  for (let i = 0; i < grassBlades; i++) {
    const side = rng() < 0.5;
    const gx = side ? -3.3 + rng() * (PLAZA.x - PLAZA.r + 3.2) : 0.7 + rng() * 1.2;
    const gz = side ? PLAZA.z + (rng() < 0.5 ? -0.46 : 0.46) + (rng() - 0.5) * 0.12 : 0.55 + (gx - 0.7) + (rng() < 0.5 ? -0.42 : 0.42);
    pen.seg([gx, GROUND_Y, gz], [gx + (rng() - 0.5) * 0.12, GROUND_Y + 0.28 + rng() * 0.22, gz], {
      color: rng() < 0.5 ? "#b5a03e" : "#8a9946",
      width: 0.04,
      minPx: 1,
      maxPx: 2.4,
      sway: 0.5,
      taper: 0.8,
    });
  }

  addGroundClutter(ctx, pen, n, keepOut);

  // Plaza and paths: sandy gravel, the west path running off the lot edge, one to the stones.
  const sand = mixHex("#ead9b2", "#cdbb93", n * 0.6);
  pen.flat(pen.geo("dpr:plaza", () => new THREE.CylinderGeometry(PLAZA.r, PLAZA.r, 0.02, 28)), PLAZA.x, GROUND_Y + 0.005, PLAZA.z, sand, 0.2);
  pen.flat(new THREE.BoxGeometry(3.6, 0.02, 0.7), -1.6, GROUND_Y + 0.004, PLAZA.z, sand, 0.2);
  const toStones = pen.flat(new THREE.BoxGeometry(2.1, 0.02, 0.62), 1.2, GROUND_Y + 0.004, 0.95, sand, 0.2);
  toStones.rotation.y = -Math.PI / 4;
  const ring: Array<[number, number, number]> = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    ring.push([PLAZA.x + Math.cos(a) * PLAZA.r, GROUND_Y + 0.02, PLAZA.z + Math.sin(a) * PLAZA.r]);
  }
  pen.line(ring, {color: "#b89a6a", width: 0.05, minPx: 1, maxPx: 2.4, opacity: 0.8});

  // Fountain: stone basin, water disc, column and a small upper bowl.
  const fx = PLAZA.x;
  const fz = PLAZA.z;
  const dry = n >= 0.7;
  pen.solid(pen.geo("dpr:basin", () => new THREE.CylinderGeometry(FOUNTAIN_R, FOUNTAIN_R + 0.05, 0.26, 20)), fx, GROUND_Y + 0.13, fz, "#d8d2c6");
  pen.flat(
    pen.geo("dpr:water", () => new THREE.CylinderGeometry(FOUNTAIN_R - 0.07, FOUNTAIN_R - 0.07, 0.02, 20)),
    fx,
    GROUND_Y + (dry ? 0.12 : 0.24),
    fz,
    dry ? "#a89470" : mixHex("#86d2ea", "#8fae9a", n),
    0.15,
  );
  pen.solid(pen.geo("dpr:column", () => new THREE.CylinderGeometry(0.07, 0.1, 0.55, 8)), fx, GROUND_Y + 0.4, fz, "#cfc8bc");
  pen.solid(pen.geo("dpr:bowl", () => new THREE.CylinderGeometry(0.24, 0.12, 0.1, 14)), fx, GROUND_Y + 0.7, fz, "#d8d2c6");
  if (dry) {
    // Fallen leaves sitting in the empty basin.
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.15 + rng() * 0.3;
      const lx = fx + Math.cos(a) * r;
      const lz = fz + Math.sin(a) * r;
      pen.seg([lx, GROUND_Y + 0.14, lz], [lx + 0.08, GROUND_Y + 0.14, lz + 0.04], {color: pick2(i, "#b4612f", "#d9a441"), width: 0.08, minPx: 1.4, maxPx: 3.4});
    }
  }

  // Trees: each one withers a little behind the next, and the last one dies outright.
  TREES.forEach((t, k) => {
    const wither = THREE.MathUtils.clamp((n - 0.08 - k * 0.07) / 0.7, 0, 1);
    parkTree(ctx, pen, t, wither, k === DYING_TREE && n >= 0.7);
    if (n >= t.tagAt) treeTag(pen, t);
  });

  // Overgrown branches reaching low over the west path from the back-left oak.
  if (n >= 0.4) {
    const g = pen.geo("dpr:overgrowth", () => new THREE.SphereGeometry(0.42, 10, 8));
    const col = witherColor("#6cb350", Math.min(1, n));
    addHullMesh(parent, g, mats, col, {x: lotX - 1.75, y: GROUND_Y + 1.05, z: lotZ - 1.15, sx: 1.7, sy: 0.7, hullPx: 1.3, hullColor: "#6b4a22", swayAmp: 0.3});
    pen.line(
      [
        [-2.3, GROUND_Y + 1.1, -2.1],
        [-2.0, GROUND_Y + 1.15, -1.6],
        [-1.45, GROUND_Y + 1.0, -1.1],
      ],
      {color: "#5c3920", width: 0.08, minPx: 1.4, maxPx: 3.6, taper: 0.7},
    );
  }

  // Bench beside the west path, facing it, and a bin that overflows.
  buildParkBench(parent, mats, strokes, lotX - 1.55, lotZ + 0.7, Math.PI);
  const binX = -0.72;
  const binZ = 0.62;
  pen.solid(pen.geo("dpr:bin", () => new THREE.CylinderGeometry(0.2, 0.17, 0.5, 10)), binX, GROUND_Y + 0.25, binZ, "#3f7f45");
  if (n >= 0.3) {
    const pile = pen.geo("dpr:binpile", () => new THREE.SphereGeometry(0.2, 8, 6));
    pen.solid(pile, binX, GROUND_Y + 0.52, binZ, "#eedcbf", {sy: 0.6, hullPx: 1.1});
    for (let i = 0; i < 5; i++) {
      const px = binX + (rng() - 0.5) * 0.8;
      const pz = binZ + 0.2 + rng() * 0.4;
      pen.seg([px, GROUND_Y + 0.03, pz], [px + 0.14, GROUND_Y + 0.03, pz + 0.06], {color: pick2(i, "#fbf8f2", "#f3b62a"), width: 0.07, minPx: 1.2, maxPx: 3});
    }
  }

  // Flower bed: blooms wilt one by one into scrub.
  pen.flat(new THREE.BoxGeometry(1.8, 0.05, 0.7), BED.x, GROUND_Y + 0.02, BED.z, "#7a5236", 0.35);
  pen.line(
    [
      [BED.x - 0.92, GROUND_Y + 0.06, BED.z - 0.37],
      [BED.x + 0.92, GROUND_Y + 0.06, BED.z - 0.37],
      [BED.x + 0.92, GROUND_Y + 0.06, BED.z + 0.37],
      [BED.x - 0.92, GROUND_Y + 0.06, BED.z + 0.37],
      [BED.x - 0.92, GROUND_Y + 0.06, BED.z - 0.37],
    ],
    {color: "#4a3528", width: 0.05, minPx: 1, maxPx: 2.4, overshoot: 0.03},
  );
  const flowerHeads: Array<[number, number, number]> = [];
  for (let k = 0; k < 5; k++) {
    const x = lotX + BED.x - 0.7 + k * 0.35;
    const z = lotZ + BED.z + (k % 2 ? 0.12 : -0.12);
    if (n >= 0.15 + k * 0.12) {
      plantNeglectedScrub(parent, mats, strokes, x, GROUND_Y + 0.04, z, n > 0.6, rng);
    } else {
      flowerHeads.push(plantHealthyBloom(parent, mats, strokes, x, GROUND_Y + 0.04, z, k, rng));
    }
  }

  // Swing set: A-frame legs and top bar along z; the seat swings in x around the bar.
  const barY = GROUND_Y + 1.45;
  for (const dz of [-0.75, 0.75]) {
    for (const dx of [-0.38, 0.38]) {
      pen.seg([SWING.x + dx, GROUND_Y, SWING.z + dz], [SWING.x, barY, SWING.z + dz], {color: "#2f6fbe", width: 0.07, minPx: 1.6, maxPx: 3.8, taper: 0});
    }
  }
  pen.solid(
    pen.geo("dpr:bar", () => {
      const g = new THREE.CylinderGeometry(0.045, 0.045, 1.6, 8);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    SWING.x,
    barY,
    SWING.z,
    "#2f6fbe",
  );
  const swingBroken = n >= 0.7;
  const pivot = new THREE.Group();
  pivot.position.set(lotX + SWING.x, barY, lotZ + SWING.z);
  parent.add(pivot);
  const ropeGeo = pen.geo("dpr:rope", () => new THREE.CylinderGeometry(0.018, 0.018, 1.05, 5));
  const seatGeo = pen.geo("dpr:seat", () => new THREE.BoxGeometry(0.42, 0.05, 0.3));
  if (swingBroken) {
    // One rope snapped: the seat hangs from the other, tilted and still.
    addHullMesh(pivot, ropeGeo, mats, "#4a3528", {y: -0.52, z: -0.13, hullPx: 0.9});
    addHullMesh(pivot, seatGeo, mats, "#c44536", {y: -1.0, z: -0.05, rx: 1.0, hullPx: 1.1});
  } else {
    for (const dz of [-0.13, 0.13]) addHullMesh(pivot, ropeGeo, mats, "#4a3528", {y: -0.52, z: dz, hullPx: 0.9});
    addHullMesh(pivot, seatGeo, mats, "#c44536", {y: -1.06, hullPx: 1.1});
  }
  // A child on the swing (healthy and mid park only).
  let child: THREE.Group | null = null;
  if (n < 0.55) {
    const kid = createInspectorFigure(mats, "#f3b62a", "#c44536", [[0, 0]], 911);
    kid.group.scale.setScalar(0.55);
    kid.group.position.set(0, -1.06 - 0.23, 0);
    kid.group.rotation.y = Math.PI / 2;
    kid.legL.rotation.x = -1.2;
    kid.legR.rotation.x = -1.2;
    kid.armL.rotation.x = -2.6;
    kid.armR.rotation.x = -2.6;
    pivot.add(kid.group);
    child = kid.group;
  }

  // Park ranger walking the plaza loop (healthy and mid park); in a neglected park nobody's on rounds.
  const ranger = n < 0.55 ? createInspectorFigure(mats, "#4f6a33", "#dca865", [[0, 0]], 733) : null;
  if (ranger) {
    ranger.group.scale.setScalar(0.85);
    parent.add(ranger.group);
  }

  // A broken limb hangs from the birch (swaying), and later a fallen one blocks the west path.
  let limb: THREE.Group | null = null;
  const lt = TREES[LIMB_TREE];
  if (n >= 0.55 && n < 0.85) {
    limb = new THREE.Group();
    // Snapped at a low fork on the plaza side of the trunk, clear of the crown.
    limb.position.set(lotX + lt.x - 0.12, GROUND_Y + 0.95, lotZ + lt.z + 0.12);
    pen.line(
      [
        [lt.x, GROUND_Y + 0.85, lt.z + 0.02],
        [lt.x - 0.12, GROUND_Y + 0.95, lt.z + 0.12],
      ],
      {color: "#7a4e2d", width: 0.07, minPx: 1.4, maxPx: 3.4},
    );
    parent.add(limb);
    const limbGeo = pen.geo("dpr:limb", () => {
      const g = new THREE.CylinderGeometry(0.04, 0.07, 0.8, 6);
      g.translate(0, -0.4, 0);
      return g;
    });
    addHullMesh(limb, limbGeo, mats, "#7a4e2d", {rz: 0.55, rx: 0.3, hullPx: 1.2});
    // A few dead leaves still clinging to the broken end.
    addHullMesh(limb, pen.geo("dpr:limbleaf", () => new THREE.SphereGeometry(0.14, 7, 5)), mats, "#b4612f", {x: 0.3, y: -0.62, z: 0.1, sy: 0.7, hullPx: 1});
  }
  if (n >= 0.55) {
    addFallenTreeBranch(parent, mats, strokes, lotX - 2.15, GROUND_Y, lotZ + PLAZA.z + 0.05, n >= 0.85 ? 2.0 : 1.4, 0.35);
    // Caution tape around it, on two posts behind the path.
    const postGeo = pen.geo("dpr:post", () => new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6));
    for (const px of [-2.95, -1.35]) pen.solid(postGeo, px, GROUND_Y + 0.35, -0.85, "#4a3528");
  }

  const butterflyCount = Math.max(0, Math.round(3 - n * 6));
  const tapeOn = n >= 0.55;

  return (time, dyn, s) => {
    // Fountain: arcs of droplets in a healthy park, a weak dribble when struggling, nothing when dry.
    if (!dry) {
      const jets = n < 0.4 ? 6 : 3;
      const reach = n < 0.4 ? 0.38 : 0.16;
      const lift = n < 0.4 ? 0.32 : 0.1;
      for (let j = 0; j < jets; j++) {
        const a = (j / jets) * Math.PI * 2 + 0.3;
        for (let d = 0; d < 3; d++) {
          const u = (time * 0.9 + d / 3 + j * 0.13) % 1;
          const r = 0.05 + reach * u;
          const y = GROUND_Y + 0.76 + lift * 4 * u * (1 - u) - 0.5 * u * u * (n < 0.4 ? 0.4 : 0.6);
          const [wx, wz] = worldXZ(ctx, fx + Math.cos(a) * r, fz + Math.sin(a) * r, s);
          dyn.addSegment([wx, y, wz], [wx, y - 0.05, wz], {color: d % 2 ? "#ffffff" : "#5aaee8", width: 0.05, minPx: 1.4, maxPx: 3.2, opacity: 0.95, taper: 0.2});
        }
      }
      // Expanding ripple on the basin water.
      const rp = (time * 0.5) % 1;
      const rr = 0.12 + rp * 0.3;
      for (let k = 0; k < 4; k++) {
        const a0 = (k / 4) * Math.PI * 2 + rp;
        const [ax, az] = worldXZ(ctx, fx + Math.cos(a0) * rr, fz + Math.sin(a0) * rr, s);
        const [bx, bz] = worldXZ(ctx, fx + Math.cos(a0 + 0.9) * rr, fz + Math.sin(a0 + 0.9) * rr, s);
        dyn.addSegment([ax, GROUND_Y + 0.26, az], [bx, GROUND_Y + 0.26, bz], {color: "#ffffff", width: 0.03, minPx: 1, maxPx: 2.2, opacity: 0.8 * (1 - rp)});
      }
    }

    // Swing: a calm pendulum with the child; the broken seat stays still.
    if (!swingBroken) pivot.rotation.z = Math.sin(time * 2.1) * (child ? 0.5 : 0.12);

    // Ranger walks the plaza ring with a proper walk cycle.
    if (ranger) {
      const a = time * 0.32;
      const r = PLAZA.r - 0.15;
      const x = PLAZA.x + Math.cos(a) * r;
      const z = PLAZA.z + Math.sin(a) * r;
      const phase = time * 8.5;
      ranger.group.position.set(lotX + x, 0.04 + Math.abs(Math.cos(phase)) * 0.03, lotZ + z);
      ranger.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      const swing = Math.sin(phase) * 0.48;
      ranger.legL.rotation.x = swing;
      ranger.legR.rotation.x = -swing;
      ranger.armL.rotation.x = -swing * 0.7;
      ranger.armR.rotation.x = swing * 0.7;
    }

    // Hanging limb sways in the wind.
    if (limb) limb.rotation.z = Math.sin(time * 1.4) * 0.12;

    // Caution tape flutters between the posts.
    if (tapeOn) {
      for (let k = 0; k < 6; k++) {
        const x0 = -2.95 + (k / 6) * 1.6;
        const x1 = -2.95 + ((k + 1) / 6) * 1.6;
        const sag = (u: number) => -0.12 * Math.sin(u * Math.PI);
        const flap = (u: number) => 0.05 * Math.sin(time * 4 + u * 9);
        const u0 = k / 6;
        const u1 = (k + 1) / 6;
        const [ax, az] = worldXZ(ctx, x0, -0.85 + flap(u0), s);
        const [bx, bz] = worldXZ(ctx, x1, -0.85 + flap(u1), s);
        dyn.addSegment([ax, GROUND_Y + 0.62 + sag(u0), az], [bx, GROUND_Y + 0.62 + sag(u1), bz], {color: k % 2 ? "#2b2a27" : "#f3b62a", width: 0.07, minPx: 1.8, maxPx: 4, opacity: 1, taper: 0});
      }
    }

    // Butterflies over the flower bed in a healthy park.
    for (let b = 0; b < butterflyCount && flowerHeads.length; b++) {
      const home = flowerHeads[b % flowerHeads.length];
      const a = time * (0.9 + b * 0.25) + b * 2.1;
      const bx = home[0] - lotX + Math.cos(a) * 0.35;
      const bz = home[2] - lotZ + Math.sin(a * 1.3) * 0.25;
      const by = home[1] + 0.35 + Math.sin(time * 3 + b) * 0.12;
      const flap = Math.abs(Math.sin(time * 14 + b * 3)) * 0.09 + 0.02;
      const [wx, wz] = worldXZ(ctx, bx, bz, s);
      const col = pick2(b, "#f48ca4", "#f3b62a");
      dyn.addSegment([wx - flap * s, by + 0.03, wz], [wx, by, wz], {color: col, width: 0.07, minPx: 2, maxPx: 5, taper: 0.3});
      dyn.addSegment([wx, by, wz], [wx + flap * s, by + 0.03, wz], {color: col, width: 0.07, minPx: 2, maxPx: 5, taper: 0.3});
    }
  };
};
