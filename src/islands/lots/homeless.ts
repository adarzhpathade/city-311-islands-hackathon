// Themed lot: DHS Homeless Services. A warm drop-in centre with a lit doorway and a soup-kitchen
// hatch, an outreach van with a red heart, an intake desk, a notice board and a small planter.
// Neglect shows the service stretched, never the people: a longer queue at the door, a FULL sign,
// intake paperwork piling up, a flat tyre, windows going dark, a notice board overflowing.
// People in the lot are waiting for help or doing the work; none of them are drawn as clutter.

import * as THREE from "three";
import {addHullMesh, pick} from "../floraProps";
import {
  GROUND_Y,
  addGroundClutter,
  addLotGround,
  createPen,
  neglectLevel,
  volumeScale,
  worldXZ,
  type LotBuilder,
  type Pen,
  type Rect,
} from "../lotKit";

const SHIRTS = ["#2c4174", "#c44536", "#4f6a33", "#4a3528", "#2f6fbe", "#8a5a2e"];
const SKINS = ["#f1c7a5", "#d9a07a", "#a86f4c", "#7c5238"];
// Neglect thresholds for each queue place: the line grows one person at a time.
const QUEUE_AT = [0.12, 0.2, 0.28, 0.36, 0.45, 0.55];

/** A person standing in line: a body and a head, both static. */
function standingPerson(pen: Pen, x: number, z: number, shirt: string, skin: string): void {
  const body = pen.geo("dhs:body", () => new THREE.CylinderGeometry(0.11, 0.14, 0.62, 8));
  const head = pen.geo("dhs:head", () => new THREE.SphereGeometry(0.095, 8, 6));
  pen.solid(body, x, GROUND_Y + 0.31, z, shirt);
  pen.solid(head, x, GROUND_Y + 0.74, z, skin);
}

/** A small stack of intake forms. Sheet wobble is derived from the index, not the rng. */
function sheetStack(pen: Pen, x: number, y0: number, z: number, count: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const wob = Math.sin(i * 2.3 + seed);
    pen.box(
      0.42,
      0.03,
      0.3,
      x + wob * 0.02,
      y0 + 0.015 + i * 0.03,
      z + Math.cos(i * 1.9 + seed) * 0.02,
      i % 2 ? "#fbf8f2" : "#eedcbf",
      wob * 0.3,
    );
  }
}

/** Points on a gouache-style heart outline, lying flat on the plane z = z. */
function heartPoints(cx: number, cy: number, z: number, k: number): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([cx + hx * k, cy + hy * k, z]);
  }
  return pts;
}

export const buildHomelessLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;
  const sc = volumeScale(ctx.cell.total);
  const lit = "#f3b62a";
  const dark = "#6b4630";

  // Drop-in centre (back-left).
  const bw = 2.6 * sc;
  const bh = 1.2;
  const bd = 1.7 * sc;
  const bx = -0.5;
  const bz = -0.9;
  const fz = bz + bd / 2;
  const doorX = -0.9;
  const hatchX = 0.45;
  const chimX = bx + 0.75;
  const chimZ = bz - 0.35;
  const chimTop = GROUND_Y + bh + 0.55;

  // Fixed spots around the lot.
  const table = {x: -2.25, z: 0.1};
  const board = {x: -2.55, z: -1.2};
  const planter = {x: -2.45, z: -0.6};
  const van = {x: 2.05, z: -0.6};
  const bench = {x: 0.75, z: 1.05};
  const pile = {x: -2.2, z: 0.72};
  const walkA = {x: -0.9, z: 0.7};
  const walkB = {x: 1.1, z: 0.5};
  const queueZ = 1.05;
  const queueX = (i: number) => -0.5 - i * 0.42;

  // Random picks come first, so the people look the same whatever the neglect level.
  const queuers = QUEUE_AT.map((_, i) => ({
    shirt: pick(SHIRTS, rng),
    skin: pick(SKINS, rng),
    z: queueZ + (i % 2) * 0.12,
  }));

  const keep: Rect[] = [
    [bx - bw / 2 - 0.15, bx + bw / 2 + 0.15, bz - bd / 2 - 0.15, fz + 0.45],
    [van.x - 1.0, van.x + 1.0, van.z - 0.5, van.z + 0.5],
    [table.x - 0.7, table.x + 0.7, table.z - 0.4, table.z + 0.9],
    [queueX(QUEUE_AT.length - 1) - 0.3, queueX(0) + 0.3, queueZ - 0.25, queueZ + 0.4],
    [board.x - 0.5, planter.x + 0.5, board.z - 0.25, planter.z + 0.3],
    [bench.x - 0.55, bench.x + 0.55, bench.z - 0.4, bench.z + 0.4],
  ];

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, keep);

  /* Drop-in centre */
  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, "#eedcbf");
  pen.box(bw + 0.2, 0.1, bd + 0.2, bx, GROUND_Y + bh + 0.05, bz, "#2c4174");
  pen.solid(
    pen.geo("dhs:chimney", () => new THREE.CylinderGeometry(0.09, 0.1, 0.45, 8)),
    chimX,
    GROUND_Y + bh + 0.1 + 0.225,
    chimZ,
    "#9c9282",
  );

  // Lit doorway: an amber panel inside a dark frame.
  pen.box(0.5, 0.85, 0.05, doorX, GROUND_Y + 0.425, fz + 0.02, "#4a3528");
  pen.box(0.36, 0.7, 0.06, doorX, GROUND_Y + 0.4, fz + 0.05, lit);
  pen.box(0.9, 0.08, 0.3, doorX, GROUND_Y + 0.04, fz + 0.18, "#ddd6cb");
  if (n >= 0.55) {
    pen.box(0.5, 0.18, 0.05, doorX, GROUND_Y + 1.0, fz + 0.03, "#a3261b");
    pen.seg([doorX - 0.18, GROUND_Y + 1.0, fz + 0.07], [doorX + 0.18, GROUND_Y + 1.0, fz + 0.07], {
      color: "#fbf8f2",
      width: 0.05,
      minPx: 1,
      maxPx: 2.4,
      opacity: 0.95,
    });
  }

  // Front windows: warm, then dark one by one as the staff leave.
  pen.box(0.34, 0.3, 0.04, bx - 0.85, GROUND_Y + 0.82, fz + 0.02, n >= 0.35 ? dark : lit);
  pen.box(0.34, 0.3, 0.04, bx + 0.3, GROUND_Y + 0.82, fz + 0.02, n >= 0.5 ? dark : lit);

  // Soup-kitchen hatch: lit inside, striped awning, counter with a soup pot.
  pen.box(0.7, 0.5, 0.05, hatchX, GROUND_Y + 0.4, fz + 0.03, "#4a3528");
  pen.box(0.58, 0.38, 0.06, hatchX, GROUND_Y + 0.4, fz + 0.05, lit);
  pen.box(0.27, 0.12, 0.3, hatchX - 0.27, GROUND_Y + 0.72, fz + 0.15, "#2f6fbe");
  pen.box(0.27, 0.12, 0.3, hatchX, GROUND_Y + 0.72, fz + 0.15, "#fbf8f2");
  pen.box(0.27, 0.12, 0.3, hatchX + 0.27, GROUND_Y + 0.72, fz + 0.15, "#2f6fbe");
  pen.box(0.8, 0.06, 0.22, hatchX, GROUND_Y + 0.22, fz + 0.2, "#dca865");
  pen.solid(
    pen.geo("dhs:pot", () => new THREE.CylinderGeometry(0.12, 0.12, 0.12, 10)),
    hatchX - 0.2,
    GROUND_Y + 0.31,
    fz + 0.2,
    "#4a3528",
  );
  if (n >= 0.7) pen.box(0.72, 0.18, 0.06, hatchX, GROUND_Y + 0.56, fz + 0.06, "#9c9282"); // shutter half down

  /* Garden planter */
  pen.box(0.8, 0.3, 0.38, planter.x, GROUND_Y + 0.15, planter.z, "#dca865");
  const leafGeo = pen.geo("dhs:leaf", () => new THREE.SphereGeometry(0.2, 8, 6));
  pen.solid(leafGeo, planter.x - 0.2, GROUND_Y + 0.44, planter.z, "#4f6a33");
  pen.solid(leafGeo, planter.x + 0.2, GROUND_Y + 0.46, planter.z, "#4f6a33");

  /* Notice board: neat notes when healthy, overflowing when the notices pile up */
  pen.box(0.06, 1.0, 0.06, board.x - 0.3, GROUND_Y + 0.5, board.z - 0.04, "#4a3528");
  pen.box(0.06, 1.0, 0.06, board.x + 0.3, GROUND_Y + 0.5, board.z - 0.04, "#4a3528");
  pen.box(0.9, 0.6, 0.05, board.x, GROUND_Y + 0.8, board.z, "#eedcbf");
  const noteColors = ["#fbf8f2", "#f3b62a", "#cfe4f3"];
  for (let i = 0; i < 3; i++) {
    pen.box(0.2, 0.16, 0.02, board.x - 0.25 + i * 0.25, GROUND_Y + 0.9, board.z + 0.035, noteColors[i]);
  }
  if (n >= 0.25) {
    pen.box(0.2, 0.16, 0.02, board.x - 0.12, GROUND_Y + 0.42, board.z + 0.035, "#fbf8f2", -0.2);
    pen.box(0.2, 0.16, 0.02, board.x + 0.2, GROUND_Y + 0.42, board.z + 0.035, lit, 0.2);
  }
  if (n >= 0.3) {
    pen.seg([board.x - 0.2, GROUND_Y + 0.08, board.z + 0.35], [board.x + 0.05, GROUND_Y + 0.08, board.z + 0.3], {
      color: "#fbf8f2",
      width: 0.12,
      minPx: 1.4,
      maxPx: 3,
      opacity: 0.95,
    });
  }

  /* Intake desk: forms on the table; the pile on the ground grows when the desk falls behind */
  pen.box(0.95, 0.05, 0.55, table.x, GROUND_Y + 0.72, table.z, "#dca865");
  pen.box(0.06, 0.7, 0.5, table.x - 0.42, GROUND_Y + 0.35, table.z, "#4a3528");
  pen.box(0.06, 0.7, 0.5, table.x + 0.42, GROUND_Y + 0.35, table.z, "#4a3528");
  sheetStack(pen, table.x, GROUND_Y + 0.745, table.z, 2, 1.0);
  if (n >= 0.12) sheetStack(pen, table.x + 0.05, GROUND_Y + 0.805, table.z + 0.03, 2, 2.2);
  if (n >= 0.3) sheetStack(pen, pile.x, GROUND_Y, pile.z, 3, 3.1);

  /* Bench by the hatch */
  pen.box(0.9, 0.06, 0.3, bench.x, GROUND_Y + 0.36, bench.z, "#dca865");
  pen.box(0.9, 0.32, 0.05, bench.x, GROUND_Y + 0.54, bench.z - 0.15, "#dca865");
  for (const sx of [-0.36, 0.36]) {
    pen.box(0.06, 0.33, 0.26, bench.x + sx, GROUND_Y + 0.165, bench.z, "#4a3528");
  }

  /* Queue at the door: one more person each time the line grows */
  QUEUE_AT.forEach((thr, i) => {
    if (n < thr) return;
    const q = queuers[i];
    standingPerson(pen, queueX(i), q.z, q.shirt, q.skin);
  });

  /* Outreach van: cream box, navy cab, blue stripe, red heart; a sliding door on the front */
  pen.box(1.5, 0.62, 0.8, van.x - 0.1, GROUND_Y + 0.41, van.z, "#fbf8f2");
  pen.box(0.45, 0.5, 0.78, van.x + 0.85, GROUND_Y + 0.35, van.z, "#fbf8f2");
  pen.seg([van.x - 0.75, GROUND_Y + 0.66, van.z + 0.41], [van.x + 0.55, GROUND_Y + 0.66, van.z + 0.41], {
    color: "#2f6fbe",
    width: 0.07,
    minPx: 1.5,
    maxPx: 3.5,
    opacity: 0.95,
  });
  pen.line(heartPoints(van.x + 0.23, GROUND_Y + 0.4, van.z + 0.41, 0.0075), {
    color: "#c44536",
    width: 0.05,
    minPx: 1.4,
    maxPx: 3,
    opacity: 0.95,
  });

  const doorGroup = new THREE.Group();
  doorGroup.position.set(ctx.lotX + van.x - 0.75, GROUND_Y + 0.15, ctx.lotZ + van.z + 0.4);
  ctx.parent.add(doorGroup);
  addHullMesh(
    doorGroup,
    pen.geo("dhs:vandoor", () => new THREE.BoxGeometry(0.6, 0.45, 0.03)),
    ctx.mats,
    "#2c4174",
    {x: 0.3, y: 0.225, z: 0.01},
  );

  const wheelGeo = pen.geo("dhs:wheel", () => {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10);
    g.rotateX(Math.PI / 2); // axis across the van
    return g;
  });
  for (const wx of [van.x - 0.5, van.x + 0.4]) {
    for (const wz of [van.z - 0.4, van.z + 0.4]) {
      // The front-right tyre goes flat once the van is left waiting.
      const flat = n >= 0.25 && wx > van.x && wz > van.z;
      if (flat) pen.solid(wheelGeo, wx, GROUND_Y + 0.07, wz, "#2b2a27", {sy: 0.5});
      else pen.solid(wheelGeo, wx, GROUND_Y + 0.13, wz, "#2b2a27");
    }
  }

  /* Worker carrying blankets between the hatch door and the van */
  const worker = new THREE.Group();
  worker.position.set(ctx.lotX + walkA.x, GROUND_Y, ctx.lotZ + walkA.z);
  ctx.parent.add(worker);
  addHullMesh(
    worker,
    pen.geo("dhs:workerBody", () => new THREE.CylinderGeometry(0.11, 0.14, 0.62, 8)),
    ctx.mats,
    "#2f6fbe",
    {y: 0.31},
  );
  addHullMesh(
    worker,
    pen.geo("dhs:workerHead", () => new THREE.SphereGeometry(0.095, 8, 6)),
    ctx.mats,
    "#a86f4c",
    {y: 0.74},
  );
  const blanketGeo = pen.geo("dhs:blanket", () => new THREE.BoxGeometry(0.34, 0.1, 0.26));
  addHullMesh(worker, blanketGeo, ctx.mats, lit, {y: 0.5, z: 0.16});
  addHullMesh(worker, blanketGeo, ctx.mats, "#c44536", {y: 0.6, z: 0.16});

  const dirX = walkB.x - walkA.x;
  const dirZ = walkB.z - walkA.z;
  const yawAB = Math.atan2(dirX, dirZ);
  const cyclesPerSec = 0.09 * (1 - 0.5 * n); // slows as the service is stretched
  const doorOpenness = 1 - THREE.MathUtils.clamp((n - 0.3) / 0.3, 0, 1);
  const soupOn = n < 0.7;
  const flutter = n >= 0.55;

  return (t, dyn, s) => {
    // Worker walks there and back; the van door swings open as they arrive.
    const ph = 2 * Math.PI * cyclesPerSec * t;
    const u = (1 - Math.cos(ph)) / 2;
    worker.position.set(
      ctx.lotX + walkA.x + dirX * u,
      GROUND_Y + 0.02 * Math.abs(Math.sin(ph * 4)),
      ctx.lotZ + walkA.z + dirZ * u,
    );
    worker.rotation.y = Math.sin(ph) >= 0 ? yawAB : yawAB + Math.PI;
    doorGroup.rotation.y = -1.0 * doorOpenness * THREE.MathUtils.clamp((u - 0.55) * 3, 0, 1);

    // Chimney smoke, always.
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.3 + k / 3) % 1;
      const [wx, wz] = worldXZ(ctx, chimX + Math.sin(t * 0.8 + k * 2) * 0.05 * p, chimZ, s);
      const y = chimTop + p * 0.55;
      dyn.addSegment([wx, y, wz], [wx, y + 0.07, wz], {
        color: "#9c9282",
        width: 0.09,
        minPx: 1.6,
        maxPx: 3.6,
        opacity: 0.55,
        taper: 0.4,
      });
    }

    // Soup steam from the pot, until the kitchen has to stop cooking.
    if (soupOn) {
      for (let k = 0; k < 2; k++) {
        const p = (t * 0.5 + k / 2) % 1;
        const [wx, wz] = worldXZ(ctx, hatchX - 0.2 + Math.sin(t * 1.1 + k) * 0.03, fz + 0.2, s);
        const y = GROUND_Y + 0.37 + p * 0.35;
        dyn.addSegment([wx, y, wz], [wx, y + 0.06, wz], {
          color: "#9c9282",
          width: 0.07,
          minPx: 1.2,
          maxPx: 3,
          opacity: 0.5,
          taper: 0.4,
        });
      }
    }

    // A form lifts off the pile and drifts back down.
    if (flutter) {
      const sway = Math.sin(t * 2.6);
      const [fx, fz2] = worldXZ(ctx, pile.x + 0.18 * sway, pile.z, s);
      const fy = GROUND_Y + 0.25 + 0.12 * Math.abs(Math.cos(t * 2.6));
      dyn.addSegment([fx, fy, fz2], [fx + 0.1 * s, fy + 0.02, fz2 + 0.03 * s], {
        color: "#5d5a54",
        width: 0.06,
        minPx: 1.2,
        maxPx: 3,
        opacity: 0.8,
      });
    }
  };
};
