// Themed city lots for the island showcase (Police, Sanitation, Transportation, Housing here;
// the other agencies each live in their own file in ./lots/).
//
// Shared helpers (pen, ground plate, neglect clutter, neglectLevel) are in lotKit.ts.

import * as THREE from "three";
import {addRuledMesh, pick} from "./floraProps";
import {
  GROUND_Y,
  addGroundClutter,
  addLotGround,
  createPen,
  local,
  mixHex,
  neglectLevel,
  volumeScale,
  worldXZ,
  type LotBuilder,
  type Pen,
  type Vec3,
} from "./lotKit";
import {buildParksLot} from "./lots/parks";
import {buildEnvironmentLot} from "./lots/environment";
import {buildBuildingsLot} from "./lots/buildings";
import {buildHealthLot} from "./lots/health";
import {buildHomelessLot} from "./lots/homeless";
import {buildTaxiLot} from "./lots/taxi";
import {buildCivicLot} from "./lots/civic";

export {lotSeed, neglectLevel, type LotAnimator, type LotBuilder, type LotContext} from "./lotKit";

/* ------------------------------------------------------------------ NYPD: precinct */

function paperStack(pen: Pen, rng: () => number, x: number, z: number, sheets: number): void {
  let y = GROUND_Y;
  for (let i = 0; i < sheets; i++) {
    const color = i % 2 ? "#fbf8f2" : "#eedcbf";
    pen.box(0.58, 0.035, 0.44, x + (rng() - 0.5) * 0.08, y + 0.0175, z + (rng() - 0.5) * 0.08, color, (rng() - 0.5) * 0.7);
    y += 0.035;
  }
}

const buildPoliceLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Precinct house: cream walls, blue plinth and cornice, navy roof, blue-trimmed door.
  const bw = 2.9 * sc;
  const bh = 1.2;
  const bd = 1.9 * sc;
  const bx = -0.55;
  const bz = -0.6;
  const fz = bz + bd / 2;

  // Patrol car: healthy is parked square to the kerb, neglected is left at an angle and drifted.
  const car = {x: 2.05 + 0.12 * n, z: -0.35 + 0.35 * n, yaw: 0.5 * n};

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.15, bx + bw / 2 + 0.15, bz - bd / 2 - 0.15, bz + bd / 2 + 0.15],
    [0.2, 3.1, -1.3, 0.9],
  ]);

  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, "#fbf8f2");
  pen.box(bw + 0.04, 0.16, bd + 0.04, bx, GROUND_Y + 0.08, bz, "#2f6fbe");
  pen.box(bw + 0.16, 0.12, bd + 0.16, bx, GROUND_Y + bh + 0.06, bz, "#2f6fbe");
  pen.box(bw + 0.26, 0.08, bd + 0.26, bx, GROUND_Y + bh + 0.16, bz, "#2c4174");
  pen.box(0.5, 0.8, 0.06, bx, GROUND_Y + 0.4, fz + 0.02, "#2c4174");
  pen.box(0.26, 0.28, 0.05, bx, GROUND_Y + 1.02, fz + 0.03, "#f3b62a");
  for (const dx of [-0.98, 0.98]) {
    pen.box(0.42, 0.46, 0.05, bx + dx, GROUND_Y + 0.62, fz + 0.03, "#cfe4f3");
  }

  // Patrol car (white body, navy cabin, red and blue light bar, blue side check).
  const at = (u: number, v: number) => local(car.x, car.z, car.yaw, u, v);
  const [bodyX, bodyZ] = at(0, 0);
  pen.box(1.5, 0.24, 0.72, bodyX, GROUND_Y + 0.18, bodyZ, "#fbf8f2", car.yaw);
  const [cabX, cabZ] = at(-0.12, 0);
  pen.box(0.8, 0.26, 0.62, cabX, GROUND_Y + 0.43, cabZ, "#2c4174", car.yaw);
  const [redX, redZ] = at(-0.19, 0);
  const [blueX, blueZ] = at(-0.05, 0);
  pen.box(0.13, 0.08, 0.2, redX, GROUND_Y + 0.6, redZ, "#c44536", car.yaw);
  pen.box(0.13, 0.08, 0.2, blueX, GROUND_Y + 0.6, blueZ, "#2f6fbe", car.yaw);
  const wheelGeo = pen.geo("wheel:police", () => {
    const g = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10);
    g.rotateX(Math.PI / 2); // axis across the car
    return g;
  });
  for (const u of [-0.5, 0.5]) {
    for (const v of [-0.36, 0.36]) {
      const [wx, wz] = at(u, v);
      pen.solid(wheelGeo, wx, 0.21, wz, "#2b2a27", {ry: car.yaw});
    }
  }
  for (const sgn of [-1, 1]) {
    const [a0, b0] = at(-0.62, sgn * 0.372);
    const [a1, b1] = at(0.62, sgn * 0.372);
    pen.seg([a0, 0.24, b0], [a1, 0.24, b1], {color: "#2f6fbe", width: 0.07, minPx: 1.5, maxPx: 3.5, opacity: 0.95});
  }

  // Neglect: paper piles, caution tape, a roof beacon.
  if (n >= 0.12) paperStack(pen, rng, -2.3, 1.25, 2 + Math.round(3 * n));
  if (n >= 0.4) paperStack(pen, rng, -1.2, 1.6, 2 + Math.round(2 * n));
  if (n >= 0.6) paperStack(pen, rng, 1.0, 1.45, 3);
  if (n >= 0.25) {
    for (let k = 0; k < 6; k++) {
      const px = -2.3 + (rng() - 0.5) * 1.6;
      const pz = 1.25 + (rng() - 0.5) * 1.0;
      pen.seg([px, GROUND_Y + 0.02, pz], [px + 0.25, GROUND_Y + 0.02, pz + 0.12], {
        color: "#eedcbf",
        width: 0.14,
        minPx: 1.4,
        maxPx: 3.4,
        opacity: 0.95,
      });
    }
  }
  if (n >= 0.55) {
    for (const px of [-2.9, 0.55]) {
      pen.solid(pen.geo("post:0.035", () => new THREE.CylinderGeometry(0.035, 0.035, 0.72, 6)), px, GROUND_Y + 0.36, 0.95, "#4a3528");
    }
    pen.line(
      [
        [-2.9, 0.62, 0.95],
        [-1.2, 0.5, 0.95],
        [0.55, 0.62, 0.95],
      ],
      {color: "#f3b62a", width: 0.08, minPx: 2, maxPx: 5, opacity: 1, taper: 0},
    );
  }

  if (n < 0.3) return undefined;

  const domeGeo = pen.geo("dome:0.13", () => new THREE.SphereGeometry(0.13, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2));
  const beaconX = bx + 0.75;
  const beaconZ = bz - 0.2;
  const roofTop = GROUND_Y + bh + 0.16 + 0.04;
  pen.solid(domeGeo, beaconX, roofTop, beaconZ, "#c44536");

  // Flashing beacon: rays alternate on and off on the dynamic stroke pass.
  return (t, dyn, s) => {
    if (Math.floor(t * 3.2) % 2 !== 0) return;
    const [cx0, cz0] = worldXZ(ctx, beaconX, beaconZ, s);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.26;
      dyn.addSegment(
        [cx0 + Math.cos(a) * 0.2 * s, roofTop + 0.12, cz0 + Math.sin(a) * 0.2 * s],
        [cx0 + Math.cos(a) * 0.5 * s, roofTop + 0.16, cz0 + Math.sin(a) * 0.5 * s],
        {color: "#e8473b", width: 0.09, minPx: 2, maxPx: 5, opacity: 0.95, taper: 0.2},
      );
    }
  };
};

/* ------------------------------------------------------------------ DSNY: depot */

const buildSanitationLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Depot shed with moss roof and a roll-up door.
  const dw = 2.7 * sc;
  const dh = 1.0;
  const dd = 1.8 * sc;
  const dx = -0.95;
  const dz = -0.85;
  const fz = dz + dd / 2;

  // Garbage truck (parked along the lot; neglect does not move it).
  const truck = {x: 1.5, z: -0.4, yaw: 0};
  const tAt = (u: number, v: number) => local(truck.x, truck.z, truck.yaw, u, v);

  // Bin row (front of the lot).
  const binZ = 1.55;
  const binXs = [-2.55, -1.85, -1.15, -0.45];

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [dx - dw / 2 - 0.15, dx + dw / 2 + 0.15, dz - dd / 2 - 0.15, dz + dd / 2 + 0.15],
    [0.2, 2.9, -1.2, 0.6],
    [-2.8, -0.2, binZ - 0.6, binZ + 0.6],
  ]);

  pen.box(dw, dh, dd, dx, GROUND_Y + dh / 2, dz, "#eedcbf");
  pen.box(dw + 0.2, 0.1, dd + 0.2, dx, GROUND_Y + dh + 0.05, dz, "#4f6a33");
  pen.box(1.2, 0.7, 0.05, dx, GROUND_Y + 0.35, fz + 0.02, "#3f5a28");
  for (let k = 1; k <= 4; k++) {
    pen.seg([dx - 0.55, GROUND_Y + 0.1 + k * 0.14, fz + 0.05], [dx + 0.55, GROUND_Y + 0.1 + k * 0.14, fz + 0.05], {
      color: "#2b2a27",
      width: 0.03,
      minPx: 0.9,
      maxPx: 2,
      opacity: 0.7,
    });
  }
  pen.box(1.5, 0.22, 0.05, dx, GROUND_Y + 0.9, fz + 0.02, "#fbf8f2");
  pen.seg([dx - 0.6, GROUND_Y + 0.92, fz + 0.06], [dx + 0.6, GROUND_Y + 0.92, fz + 0.06], {
    color: "#4f6a33",
    width: 0.05,
    minPx: 1,
    maxPx: 2.4,
  });

  // Truck: cream compactor body, moss cab, black chassis, four wheels.
  const tyaw = truck.yaw;
  const [chX, chZ] = tAt(0, 0);
  pen.box(2.2, 0.12, 0.82, chX, GROUND_Y + 0.3, chZ, "#2b2a27", tyaw);
  const [cgX, cgZ] = tAt(-0.4, 0);
  pen.box(1.35, 0.8, 0.84, cgX, GROUND_Y + 0.76, cgZ, "#fbf8f2", tyaw);
  const [cbX, cbZ] = tAt(0.74, 0);
  pen.box(0.72, 0.72, 0.82, cbX, GROUND_Y + 0.72, cbZ, "#4f6a33", tyaw);
  const [wsX, wsZ] = tAt(1.11, 0);
  pen.box(0.06, 0.34, 0.7, wsX, GROUND_Y + 0.76, wsZ, "#cfe4f3", tyaw);
  for (const sgn of [-1, 1]) {
    const [a0, b0] = tAt(-1.0, sgn * 0.425);
    const [a1, b1] = tAt(0.05, sgn * 0.425);
    pen.seg([a0, GROUND_Y + 0.6, b0], [a1, GROUND_Y + 0.6, b1], {color: "#4f6a33", width: 0.09, minPx: 1.6, maxPx: 3.4, opacity: 0.9});
  }
  const wheelGeo = pen.geo("wheel:truck", () => {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.16, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  for (const u of [-0.7, 0.7]) {
    for (const v of [-0.44, 0.44]) {
      const [wx, wz] = tAt(u, v);
      pen.solid(wheelGeo, wx, GROUND_Y + 0.2, wz, "#2b2a27", {ry: tyaw});
    }
  }

  // Bin row: healthy is upright with closed lids; neglect opens lids, tips bins, and piles bags.
  const binGeo = pen.geo("bin", () => new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10));
  const lidGeo = pen.geo("lid", () => new THREE.CylinderGeometry(0.27, 0.27, 0.06, 10));
  const bagColors = ["#2b2a27", "#2b2a27", "#3a4a2a", "#4a3528"];
  const bagGeo = pen.geo("bag", () => new THREE.SphereGeometry(0.17, 7, 5));
  binXs.forEach((bxPos, k) => {
    const threshold = 0.35 + k * 0.12;
    const tip = THREE.MathUtils.clamp((n - threshold) * 3, 0, 1);
    const open = THREE.MathUtils.clamp((n - 0.2 - k * 0.08) * 2.5, 0, 1);
    const bxAdj = bxPos + tip * 0.08;
    const byAdj = GROUND_Y + 0.31 - tip * 0.12;
    pen.solid(binGeo, bxAdj, byAdj, binZ, "#3f7f45", {rz: -tip * 0.45});
    if (tip > 0.55) {
      // Tipped bin: lid lies on the grass beside it.
      pen.solid(lidGeo, bxAdj + 0.45, GROUND_Y + 0.03, binZ + 0.2, "#2b2a27", {ry: 0.4 * tip});
    } else {
      pen.solid(lidGeo, bxPos, GROUND_Y + 0.65 + open * 0.1, binZ - open * 0.12, "#2b2a27", {rx: -open * 1.1});
    }
  });

  // Bags spill onto the grass in front of the bins (six at most, to keep the mesh count low).
  const bagCount = Math.round(n * 6);
  for (let b = 0; b < bagCount; b++) {
    const bagX = binXs[b % binXs.length] + (rng() - 0.5) * 0.6;
    const bagZ = binZ + 0.5 + rng() * 0.45;
    pen.solid(bagGeo, bagX, GROUND_Y + 0.13, bagZ, pick(bagColors, rng), {sy: 0.8, hullPx: 1.2, ry: rng() * 3});
  }

  if (n >= 0.4) {
    // Food scraps and peel sticking out of the bags.
    for (let i = 0; i < 7; i++) {
      const px = -1.8 + (rng() - 0.5) * 3.2;
      const pz = binZ + (rng() - 0.3) * 0.9;
      pen.seg([px, GROUND_Y + 0.05, pz], [px + 0.14, GROUND_Y + 0.06, pz + 0.05], {
        color: pick(["#86b04e", "#c99872", "#8f5432"], rng),
        width: 0.06,
        minPx: 1.2,
        maxPx: 3,
        opacity: 0.95,
      });
    }
  }

  if (n < 0.5) return undefined;

  // Flies circling the bags on the dynamic pass.
  const fliesX = (binXs[1] + binXs[2]) / 2;
  return (t, dyn, s) => {
    for (let i = 0; i < 4; i++) {
      const a = t * (2.2 + i * 0.3) + i * 1.7;
      const r = 0.45 + 0.12 * i;
      const [fx, fz] = worldXZ(ctx, fliesX + Math.cos(a) * r, binZ + Math.sin(a) * r * 0.7, s);
      const fy = 0.75 + 0.15 * Math.sin(t * 5 + i);
      dyn.addSegment([fx, fy, fz], [fx + 0.05 * s, fy + 0.01, fz + 0.03 * s], {
        color: "#2b2a27",
        width: 0.05,
        minPx: 1.4,
        maxPx: 3,
        opacity: 0.9,
      });
    }
  };
};

/* ------------------------------------------------------------------ DOT: road segment */

const buildTransitLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;

  const roadZ = -0.55;
  const roadW = 2.0;
  const roadTop = GROUND_Y + 0.03;

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [-3.5, 3.5, roadZ - roadW / 2 - 0.1, roadZ + roadW / 2 + 0.1],
    [-2.7, -0.9, 0.5, 1.4],
    [2.1, 2.8, 0.5, 1.2],
  ]);

  // Asphalt road with a sidewalk strip; both are flat so the lane marks read clearly.
  pen.flat(new THREE.BoxGeometry(6.8, 0.03, roadW), 0, GROUND_Y + 0.015, roadZ, "#77736b", 0.3);
  pen.flat(new THREE.BoxGeometry(6.8, 0.03, 0.62), 0, GROUND_Y + 0.015, 0.76, "#d8d2c6", 0.2);
  pen.line(
    [
      [-3.4, roadTop + 0.005, roadZ - roadW / 2],
      [3.4, roadTop + 0.005, roadZ - roadW / 2],
    ],
    {color: "#4a3528", width: 0.05, minPx: 1.2, maxPx: 2.6, opacity: 0.85},
  );
  pen.line(
    [
      [-3.4, roadTop + 0.005, roadZ + roadW / 2],
      [3.4, roadTop + 0.005, roadZ + roadW / 2],
    ],
    {color: "#4a3528", width: 0.05, minPx: 1.2, maxPx: 2.6, opacity: 0.85},
  );
  for (const off of [-0.035, 0.035]) {
    pen.line(
      [
        [-3.4, roadTop + 0.01, roadZ + off],
        [3.4, roadTop + 0.01, roadZ + off],
      ],
      {color: "#f3b62a", width: 0.06, minPx: 1.2, maxPx: 2.6, opacity: 0.95},
    );
  }
  for (let x = -3.2; x < 3.2; x += 0.9) {
    pen.seg([x, roadTop + 0.01, roadZ - 0.45], [x + 0.45, roadTop + 0.01, roadZ - 0.45], {
      color: "#fbf8f2",
      width: 0.07,
      minPx: 1.2,
      maxPx: 2.6,
      opacity: 0.95,
    });
  }

  // Bus stop shelter on the sidewalk: blue roof, glass back, bench, route sign.
  const sx = -1.9;
  const sz = 0.82;
  for (const px of [-0.8, 0.8]) {
    for (const pz of [-0.3, 0.3]) {
      pen.box(0.06, 1.6, 0.06, sx + px, GROUND_Y + 0.8, sz + pz, "#4a3528");
    }
  }
  pen.box(1.7, 0.08, 0.8, sx, GROUND_Y + 1.64, sz, "#2f6fbe");
  pen.box(1.5, 0.9, 0.03, sx, GROUND_Y + 0.5, sz + 0.3, "#cfe4f3");
  pen.box(1.2, 0.07, 0.3, sx, GROUND_Y + 0.42, sz - 0.05, "#dca865");
  const signX = -0.7;
  pen.solid(pen.geo("sign-pole", () => new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6)), signX, GROUND_Y + 0.95, sz, "#4a3528");
  pen.box(0.34, 0.34, 0.05, signX, GROUND_Y + 1.72, sz, "#2f6fbe");
  pen.seg([signX - 0.1, GROUND_Y + 1.78, sz + 0.03], [signX + 0.1, GROUND_Y + 1.78, sz + 0.03], {color: "#fbf8f2", width: 0.05, minPx: 1, maxPx: 2});
  pen.seg([signX - 0.1, GROUND_Y + 1.66, sz + 0.03], [signX + 0.08, GROUND_Y + 1.66, sz + 0.03], {color: "#fbf8f2", width: 0.05, minPx: 1, maxPx: 2});

  // Working traffic light at the kerb: lit green, red and amber dim.
  const tlX = 2.45;
  const tlZ = 0.76;
  pen.solid(pen.geo("tl-pole", () => new THREE.CylinderGeometry(0.05, 0.05, 2.3, 7)), tlX, GROUND_Y + 1.15, tlZ, "#4a3528");
  pen.box(0.34, 0.9, 0.3, tlX, 1.85, tlZ, "#2b2a27");
  const lampGeo = pen.geo("lamp", () => new THREE.SphereGeometry(0.085, 8, 6));
  pen.flat(lampGeo, tlX, 2.1, tlZ - 0.16, "#b5473a", 0.1);
  pen.flat(lampGeo, tlX, 1.85, tlZ - 0.16, "#e0a020", 0.1);
  pen.flat(lampGeo, tlX, 1.6, tlZ - 0.16, "#8ce05a", 0.1);
  for (const [dx, dy] of [
    [0, 0],
    [0.13, 0.1],
    [-0.13, 0.1],
  ] as const) {
    pen.seg([tlX + dx * 0.4, 1.6 + dy * 0.4, tlZ - 0.26], [tlX + dx * 1.3, 1.6 + dy * 1.1, tlZ - 0.42], {
      color: "#c6f6a0",
      width: 0.05,
      minPx: 1.2,
      maxPx: 2.6,
      opacity: 0.6,
    });
  }

  // Street light at the far end: lit (warm cone of light) while healthy, dead when neglected.
  const lightX = 0.4;
  const lightZ = 0.76;
  pen.solid(pen.geo("sl-pole", () => new THREE.CylinderGeometry(0.045, 0.045, 2.5, 7)), lightX, GROUND_Y + 1.25, lightZ, "#4a3528");
  const dead = n >= 0.35;
  pen.box(0.42, 0.1, 0.24, lightX, 2.6, lightZ, dead ? "#5d5a54" : "#fbe9a0");
  if (!dead) {
    for (const dx of [-0.3, 0, 0.3]) {
      pen.seg([lightX + dx * 0.1, 2.5, lightZ], [lightX + dx, GROUND_Y + 0.12, lightZ + 0.1], {
        color: "#fff4c2",
        width: 0.2,
        minPx: 3,
        maxPx: 9,
        opacity: 0.3,
        taper: 0,
      });
    }
  }

  // Neglect: cracks, potholes, and orange cones.
  if (n >= 0.12) {
    const holes = Math.round(n * 5);
    for (let i = 0; i < holes; i++) {
      const hx = -2.6 + rng() * 5.2;
      const hz = roadZ + (rng() - 0.5) * 1.2;
      if (Math.abs(hx - lightX) < 0.5 && hz > 0.2) continue;
      const r = 0.22 + rng() * 0.16;
      const g = pen.geo(`pothole:${r.toFixed(3)}`, () => new THREE.CylinderGeometry(r, r, 0.02, 10));
      addRuledMesh(ctx.parent, g, ctx.mats, ctx.strokes, "#2b2a27", [ctx.lotX + hx, roadTop + 0.01, ctx.lotZ + hz], {
        lineColor: "#4a3528",
        shade: 0.5,
      });
    }
  }
  if (n >= 0.3) {
    for (let i = 0; i < 4; i++) {
      const cx0 = -2.6 + rng() * 4.4;
      const cz0 = roadZ + (rng() - 0.5) * 1.0;
      const pts: Vec3[] = [];
      for (let k = 0; k < 5; k++) {
        pts.push([cx0 + k * 0.28, roadTop + 0.01, cz0 + (k % 2 ? 0.1 : -0.08) * (0.5 + rng())]);
      }
      pen.line(pts, {color: "#2b2a27", width: 0.03, minPx: 1, maxPx: 2.2, opacity: 0.8});
    }
  }
  const cones = n >= 0.2 ? 1 + Math.round(n * 2) : 0;
  const coneGeo = pen.geo("cone", () => new THREE.ConeGeometry(0.14, 0.42, 8));
  const bandGeo = pen.geo("cone-band", () => new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8));
  for (let i = 0; i < cones; i++) {
    const cxp = -2.2 + i * 1.3 + (rng() - 0.5) * 0.6;
    const czp = roadZ + (rng() - 0.5) * 0.8;
    const tipped = n > 0.6 && i % 2 === 1;
    if (tipped) {
      pen.solid(coneGeo, cxp, roadTop + 0.07, czp, "#d9623b", {rz: Math.PI / 2 - 0.2});
      continue;
    }
    pen.solid(coneGeo, cxp, roadTop + 0.21, czp, "#d9623b");
    pen.solid(bandGeo, cxp, roadTop + 0.22, czp, "#fbf8f2");
    pen.box(0.34, 0.03, 0.34, cxp, roadTop + 0.015, czp, "#2b2a27");
  }

  return undefined;
};

/* ------------------------------------------------------------------ HPD: apartment block */

const buildHousingLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Three-storey block with a flat brown roof, a stoop and a centre door.
  const bw = 3.1 * sc;
  const bh = 1.85;
  const bd = 1.6 * sc;
  const bx = -0.25;
  const bz = -0.6;
  const fz = bz + bd / 2;
  const pipeX = bx + bw / 2 + 0.17;
  const pipeZ = fz - 0.18;

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.15, bx + bw / 2 + 0.15, bz - bd / 2 - 0.15, fz + 0.5],
    [pipeX - 0.5, pipeX + 1.2, pipeZ - 0.3, pipeZ + 1.0],
  ]);

  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, "#eedcbf");
  pen.box(bw + 0.2, 0.12, bd + 0.2, bx, GROUND_Y + bh + 0.06, bz, "#6b4630");
  pen.box(1.0, 0.08, 0.5, bx, GROUND_Y + 0.04, fz + 0.25, "#d8d2c6");
  pen.box(0.55, 0.7, 0.06, bx, GROUND_Y + 0.35, fz + 0.03, "#6b4630");

  const rows = [0.5, 1.0, 1.5];
  const windows = [
    {c: -1, r: 0},
    {c: 1, r: 0},
    {c: -1, r: 1},
    {c: 0, r: 1},
    {c: 1, r: 1},
    {c: -1, r: 2},
    {c: 0, r: 2},
    {c: 1, r: 2},
  ];
  // Healthy: window boxes with a few blooms under the middle floor.
  if (n < 0.5) {
    for (const c of [-1, 1]) {
      const bxw = bx + c * 1.0;
      pen.box(0.56, 0.08, 0.14, bxw, GROUND_Y + rows[1] - 0.22, fz + 0.08, "#6b4630");
      for (let k = 0; k < 4; k++) {
        const fx = bxw - 0.2 + k * 0.13;
        pen.seg([fx, GROUND_Y + rows[1] - 0.14, fz + 0.12], [fx + 0.01, GROUND_Y + rows[1] - 0.1, fz + 0.12], {
          color: pick(["#e0a020", "#f48ca4", "#d9623b", "#fbf8f2"], rng),
          width: 0.09,
          minPx: 2,
          maxPx: 4,
          opacity: 1,
        });
      }
    }
  }
  windows.forEach((w, k) => {
    const wx = bx + w.c * 1.0;
    const wy = GROUND_Y + rows[w.r];
    const wz = fz + 0.025;
    const boarded = n >= 0.22 + 0.09 * k && k < 5;
    if (boarded) {
      pen.box(0.5, 0.36, 0.05, wx, wy, wz, "#dca865", 0, "#7a4e25");
      pen.seg([wx - 0.22, wy - 0.14, wz + 0.03], [wx + 0.22, wy + 0.14, wz + 0.03], {color: "#7a4e25", width: 0.035, minPx: 1, maxPx: 2.2, opacity: 0.9});
      pen.seg([wx + 0.22, wy - 0.14, wz + 0.03], [wx - 0.22, wy + 0.14, wz + 0.03], {color: "#7a4e25", width: 0.035, minPx: 1, maxPx: 2.2, opacity: 0.9});
      return;
    }
    const glass = mixHex("#cfe4f3", "#8f9aa0", n * 0.8);
    pen.box(0.5, 0.36, 0.05, wx, wy, wz, glass);
    if (n >= 0.3) {
      pen.line(
        [
          [wx - 0.2, wy - 0.1, wz + 0.04],
          [wx - 0.05, wy + 0.02, wz + 0.04],
          [wx + 0.02, wy - 0.05, wz + 0.04],
          [wx + 0.2, wy + 0.1, wz + 0.04],
        ],
        {color: "#2b2a27", width: 0.03, minPx: 1, maxPx: 2.2, opacity: 0.85},
      );
    }
  });

  // Leaking pipe down the side wall, a growing puddle at its foot, and drips on the dynamic pass.
  if (n >= 0.4) {
    const pipeGeo = pen.geo("pipe", () => new THREE.CylinderGeometry(0.045, 0.045, 2.25, 8));
    pen.solid(pipeGeo, pipeX, GROUND_Y + 1.13, pipeZ, "#5d5a54");
    const puddleR = 0.22 + 0.45 * n;
    const puddleX = pipeX + 0.12;
    const puddleZ = pipeZ + 0.3;
    pen.flat(pen.geo(`puddle:${puddleR.toFixed(2)}`, () => new THREE.CylinderGeometry(puddleR, puddleR, 0.012, 14)), puddleX, GROUND_Y + 0.006, puddleZ, "#5aaee8", 0.1);
    pen.seg([puddleX - puddleR * 0.4, GROUND_Y + 0.02, puddleZ - 0.05], [puddleX - puddleR * 0.1, GROUND_Y + 0.02, puddleZ - 0.05], {color: "#cfe4f3", width: 0.05, minPx: 1, maxPx: 2.2});
  }
  if (n >= 0.25) {
    // Repair-needed notice on a stake.
    const sx = -2.6;
    const sz = 1.25;
    pen.solid(pen.geo("stake", () => new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6)), sx, GROUND_Y + 0.55, sz, "#4a3528");
    pen.box(0.95, 0.5, 0.05, sx, GROUND_Y + 1.05, sz, "#fbf8f2");
    pen.box(0.95, 0.06, 0.06, sx, GROUND_Y + 1.28, sz, "#c44536");
    pen.box(0.95, 0.06, 0.06, sx, GROUND_Y + 0.84, sz, "#c44536");
    pen.seg([sx - 0.34, GROUND_Y + 1.12, sz + 0.04], [sx + 0.3, GROUND_Y + 1.12, sz + 0.04], {color: "#2b2a27", width: 0.05, minPx: 1, maxPx: 2.4});
    pen.seg([sx - 0.34, GROUND_Y + 1.02, sz + 0.04], [sx + 0.14, GROUND_Y + 1.02, sz + 0.04], {color: "#2b2a27", width: 0.05, minPx: 1, maxPx: 2.4});
    pen.seg([sx - 0.34, GROUND_Y + 0.92, sz + 0.04], [sx + 0.2, GROUND_Y + 0.92, sz + 0.04], {color: "#2b2a27", width: 0.05, minPx: 1, maxPx: 2.4});
  }

  if (n < 0.4) return undefined;

  return (t, dyn, s) => {
    const f = (t * 0.9) % 1;
    const y = GROUND_Y + 0.56 - 0.5 * f;
    const [dropX, dropZ] = worldXZ(ctx, pipeX + 0.05, pipeZ + 0.02, s);
    dyn.addSegment([dropX, y, dropZ], [dropX, y + 0.09, dropZ], {
      color: "#5aaee8",
      width: 0.06,
      minPx: 1.6,
      maxPx: 3.6,
      opacity: 0.95,
      taper: 0.1,
    });
  };
};

/** Registry of themed lots, keyed by agency code. Anything not listed gets CIVIC_LOT. */
export const LOT_BUILDERS: Partial<Record<string, LotBuilder>> = {
  NYPD: buildPoliceLot,
  DSNY: buildSanitationLot,
  DOT: buildTransitLot,
  HPD: buildHousingLot,
  DPR: buildParksLot,
  DEP: buildEnvironmentLot,
  DOB: buildBuildingsLot,
  DOHMH: buildHealthLot,
  DHS: buildHomelessLot,
  TLC: buildTaxiLot,
};

/** Generic civic office for small agencies and any agency code a new file brings in. */
export const CIVIC_LOT: LotBuilder = buildCivicLot;
