// Themed lot: generic civic office, used for every agency without its own lot.
// A small city-hall-style building (columns, pediment, clock, porch and steps) with a flagpole,
// a mailbox, a letter tray, a bench and a planter. Nothing here is agency-specific.

import * as THREE from "three";
import {addHullMesh, buildParkBench} from "../floraProps";
import {
  GROUND_Y,
  addGroundClutter,
  addLotGround,
  createPen,
  mixHex,
  neglectLevel,
  volumeScale,
  worldXZ,
  type LotBuilder,
  type Pen,
} from "../lotKit";

const CREAM = "#fbf8f2";
const PAPER = "#eedcbf";
const UMBER = "#4a3528";
const STONE = "#d8d2c6";
const WOOD = "#dca865";
const DARK_WOOD = "#8a5a2e";
const GLASS = "#cfe4f3";
const DARK_GLASS = "#3d4650";
const POLE = "#5d5a54";
const NAVY = "#2c4174";
const BLUE = "#2f6fbe";
const RED = "#c44536";

const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** A loose pile of letters: thin paper sheets, each a little turned and offset. */
function letterStack(pen: Pen, rng: () => number, x: number, y0: number, z: number, sheets: number, w = 0.3, d = 0.22): void {
  for (let i = 0; i < sheets; i++) {
    pen.box(
      w,
      0.012,
      d,
      x + (rng() - 0.5) * 0.05,
      y0 + 0.006 + i * 0.012,
      z + (rng() - 0.5) * 0.05,
      i % 2 ? CREAM : PAPER,
      (rng() - 0.5) * 0.6,
    );
  }
}

export const buildCivicLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Office building, back-left of the lot. Front face is at z = fz.
  const bw = 2.5 * sc;
  const bh = 1.15;
  const bd = 1.5 * sc;
  const bx = -0.5;
  const bz = -0.9;
  const fz = bz + bd / 2;
  const chimX = bx - 0.8;
  const chimZ = bz - 0.3;
  const chimTop = GROUND_Y + bh + 0.6;
  const clockY = GROUND_Y + bh + 0.24;
  const clockZ = fz + 0.14;

  // Street furniture and the staff area.
  const trayX = bx + 1.6;
  const trayZ = fz + 0.3;
  const mailX = -2.05;
  const mailZ = 0.85;
  const flagX = 1.5;
  const flagZ = -1.6;
  const poleTop = GROUND_Y + 0.12 + 2.3;

  // Clerk walks between the steps (A) and the mailbox (B).
  const pathA: [number, number] = [bx + 0.2, 0.8];
  const pathB: [number, number] = [mailX + 0.35, 1.05];

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.2, bx + bw / 2 + 0.2, bz - bd / 2 - 0.2, fz + 0.75],
    [trayX - 0.45, trayX + 0.45, trayZ - 0.45, trayZ + 0.45],
    [mailX - 0.45, mailX + 0.45, mailZ - 0.45, mailZ + 0.45],
    [flagX - 0.45, flagX + 0.45, flagZ - 0.45, flagZ + 0.45],
    [-2.85, -2.25, -1.6, 0.1],
    [-2.95, -2.05, -2.7, -2.1],
    [0.4, 1.1, 0.3, 1.6],
  ]);

  // Building: cream walls on a stone plinth, umber cornice, stone porch with two steps.
  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, PAPER);
  pen.box(bw + 0.08, 0.1, bd + 0.08, bx, GROUND_Y + 0.05, bz, STONE);
  pen.box(bw + 0.2, 0.1, bd + 0.2, bx, GROUND_Y + bh + 0.05, bz, UMBER);
  pen.box(1.4, 0.14, 0.4, bx, GROUND_Y + 0.07, fz + 0.2, STONE);
  pen.box(1.7, 0.08, 0.3, bx, GROUND_Y + 0.04, fz + 0.55, STONE);

  // Pediment: a triangular gable over the front, with a clock face set in it.
  const pedimentGeo = pen.geo(`civic:pediment:${bw.toFixed(2)}`, () => {
    const hw = bw / 2 + 0.06;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(0, 0.42);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {depth: 0.12, bevelEnabled: false});
    g.translate(0, 0, -0.06);
    return g;
  });
  pen.solid(pedimentGeo, bx, GROUND_Y + bh + 0.1, fz + 0.06, CREAM);
  const clockGeo = pen.geo("civic:clock", () => {
    const g = new THREE.CylinderGeometry(0.12, 0.12, 0.03, 14);
    g.rotateX(Math.PI / 2); // disc faces the camera (+z)
    return g;
  });
  pen.solid(clockGeo, bx, clockY, clockZ, CREAM, {hullPx: 1.2});

  // Four columns on the porch, and the door between the two middle ones.
  const colGeo = pen.geo("civic:col", () => new THREE.CylinderGeometry(0.06, 0.07, bh - 0.14, 9));
  for (const dx of [-0.9, -0.3, 0.3, 0.9]) {
    pen.solid(colGeo, bx + dx, GROUND_Y + (bh + 0.14) / 2, fz + 0.12, CREAM);
  }
  pen.box(0.36, 0.7, 0.05, bx, GROUND_Y + 0.14 + 0.35, fz + 0.03, UMBER);

  // Two side-by-side windows between the columns. Neglect darkens the glass.
  const glass = mixHex(GLASS, DARK_GLASS, smooth(0.2, 0.5, n));
  for (const dx of [-0.6, 0.6]) {
    pen.box(0.36, 0.42, 0.05, bx + dx, GROUND_Y + 0.62, fz + 0.025, glass, 0, UMBER);
  }

  // Chimney on the back-left roof.
  pen.box(0.24, 0.5, 0.24, chimX, GROUND_Y + bh + 0.35, chimZ, "#9c9282");

  // Flagpole with a gold finial and a stone plinth. The flag drops to half-mast as neglect rises.
  pen.box(0.28, 0.12, 0.28, flagX, GROUND_Y + 0.06, flagZ, STONE);
  pen.solid(pen.geo("civic:pole", () => new THREE.CylinderGeometry(0.035, 0.035, 2.3, 7)), flagX, GROUND_Y + 0.12 + 1.15, flagZ, POLE);
  pen.solid(pen.geo("civic:finial", () => new THREE.SphereGeometry(0.06, 8, 6)), flagX, poleTop + 0.03, flagZ, "#f3b62a");
  const droop = smooth(0.3, 0.7, n);
  const flagW = 0.8;
  const flagH = 0.5;
  const flagTop = poleTop - 0.12 - droop * 0.85;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 10, 3);
  flagGeo.translate(flagW / 2, 0, 0); // hinge on the pole, flying out to +x
  pen.solid(flagGeo, flagX + 0.035, flagTop - flagH / 2, flagZ, NAVY, {hullPx: 0});
  const flagPos = flagGeo.getAttribute("position") as THREE.BufferAttribute;
  const flagBase = (flagPos.array as Float32Array).slice();

  // Mailbox on a post: flag up while the box is kept, flag down when it is not.
  pen.solid(pen.geo("civic:post", () => new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6)), mailX, GROUND_Y + 0.35, mailZ, UMBER);
  pen.box(0.34, 0.2, 0.46, mailX, GROUND_Y + 0.8, mailZ, BLUE);
  if (n < 0.5) {
    pen.box(0.04, 0.14, 0.04, mailX + 0.19, GROUND_Y + 0.92, mailZ - 0.12, RED);
  }

  // Letter tray on a wooden stand, beside the steps. Letters pile up as service falls behind.
  pen.box(0.42, 0.42, 0.34, trayX, GROUND_Y + 0.21, trayZ, WOOD);
  pen.box(0.48, 0.04, 0.4, trayX, GROUND_Y + 0.44, trayZ, DARK_WOOD);
  letterStack(pen, rng, trayX, GROUND_Y + 0.46, trayZ, n >= 0.12 ? 2 + Math.round(4 * n) : 1, 0.3, 0.24);
  if (n >= 0.4) letterStack(pen, rng, trayX + 0.4, GROUND_Y, trayZ + 0.3, 3, 0.3, 0.22);

  // Neglect: letters on the steps, a "back soon" sign on the door, mail spilling from the mailbox.
  if (n >= 0.12) letterStack(pen, rng, bx - 0.45, GROUND_Y + 0.08, fz + 0.55, 2 + Math.round(2 * n), 0.3, 0.22);
  if (n >= 0.25) {
    pen.box(0.3, 0.2, 0.02, bx, GROUND_Y + 0.55, fz + 0.075, CREAM);
    pen.box(0.3, 0.05, 0.03, bx, GROUND_Y + 0.45, fz + 0.08, RED);
    pen.seg([bx - 0.1, GROUND_Y + 0.6, fz + 0.09], [bx + 0.1, GROUND_Y + 0.6, fz + 0.09], {color: UMBER, width: 0.03, minPx: 1, maxPx: 2});
  }
  if (n >= 0.7) letterStack(pen, rng, mailX + 0.35, GROUND_Y, mailZ + 0.1, 3, 0.3, 0.22);

  // Bench and planter on the left side. Planter greenery goes dry with neglect.
  buildParkBench(ctx.parent, ctx.mats, ctx.strokes, ctx.lotX - 2.55, ctx.lotZ - 0.75, Math.PI / 2);
  pen.box(0.9, 0.32, 0.46, -2.5, GROUND_Y + 0.16, -2.4, DARK_WOOD);
  const bushGeo = pen.geo("civic:bush", () => new THREE.SphereGeometry(0.2, 8, 6));
  const bushColor = mixHex("#4f6a33", "#9c7a3c", smooth(0.3, 0.8, n));
  for (const dx of [-0.3, 0, 0.3]) {
    pen.solid(bushGeo, -2.5 + dx, GROUND_Y + 0.45, -2.4, bushColor, {sy: 0.85});
  }

  // People in the queue at the steps: one at n 0.5, a second at 0.65, a third at 0.8.
  const queue: Array<{x: number; z: number; at: number; coat: string}> = [
    {x: 0.75, z: 0.55, at: 0.5, coat: RED},
    {x: 0.75, z: 0.95, at: 0.65, coat: "#4f6a33"},
    {x: 0.75, z: 1.35, at: 0.8, coat: "#9c7a3c"},
  ];
  const bodyGeo = pen.geo("civic:body", () => new THREE.CylinderGeometry(0.1, 0.11, 0.5, 9));
  const headGeo = pen.geo("civic:head", () => new THREE.SphereGeometry(0.09, 8, 6));
  for (const q of queue) {
    if (n < q.at) continue;
    pen.solid(bodyGeo, q.x, GROUND_Y + 0.25, q.z, q.coat);
    pen.solid(headGeo, q.x, GROUND_Y + 0.6, q.z, PAPER);
  }

  // The clerk: a small group that walks between the two points on the dynamic pass.
  const clerk = new THREE.Group();
  ctx.parent.add(clerk);
  addHullMesh(clerk, bodyGeo, ctx.mats, NAVY, {y: GROUND_Y + 0.25});
  addHullMesh(clerk, headGeo, ctx.mats, PAPER, {y: GROUND_Y + 0.6});

  return (t, dyn, s) => {
    // Flag: ripples along its length. It ripples less and slower when drooping.
    const amp = 0.1 * (1 - 0.6 * droop);
    const speed = 4.5 - 2 * droop;
    const arr = flagPos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const u = flagBase[i] / flagW;
      arr[i + 2] = amp * u * Math.sin(u * 6 - t * speed);
    }
    flagPos.needsUpdate = true;

    // Clerk: smooth back-and-forth between the steps and the mailbox.
    const k = (1 - Math.cos(t * 0.5)) / 2;
    clerk.position.set(
      ctx.lotX + pathA[0] + (pathB[0] - pathA[0]) * k,
      0,
      ctx.lotZ + pathA[1] + (pathB[1] - pathA[1]) * k,
    );

    // Chimney steam: puffs rise and fade. Fewer when the heating is run down.
    const puffs = n >= 0.6 ? 1 : 3;
    for (let i = 0; i < puffs; i++) {
      const ph = (t * 0.2 + i / puffs) % 1;
      const [px, pz] = worldXZ(ctx, chimX + Math.sin(t * 0.7 + i * 2) * 0.05 + ph * 0.1, chimZ + ph * 0.04, s);
      const py = chimTop + ph * 0.7;
      dyn.addSegment([px, py, pz], [px + 0.03 * s, py + 0.08, pz + 0.01 * s], {
        color: "#e8e4dc",
        width: 0.12,
        minPx: 2,
        maxPx: 6,
        opacity: (1 - ph) * 0.8 * (1 - 0.4 * n),
        taper: 0,
      });
    }

    // Clock hands on the pediment. They stop at the neglect threshold.
    const stopped = n >= 0.55;
    const minute = stopped ? 1.3 : t * 0.5;
    const hour = stopped ? 0.5 : t * 0.04;
    const [hx, hz] = worldXZ(ctx, bx, clockZ + 0.03, s);
    dyn.addSegment([hx, clockY, hz], [hx + Math.sin(minute) * 0.1 * s, clockY + Math.cos(minute) * 0.1, hz], {
      color: UMBER,
      width: 0.035,
      minPx: 1.2,
      maxPx: 2.4,
      opacity: 1,
      taper: 0,
    });
    dyn.addSegment([hx, clockY, hz], [hx + Math.sin(hour) * 0.07 * s, clockY + Math.cos(hour) * 0.07, hz], {
      color: UMBER,
      width: 0.045,
      minPx: 1.4,
      maxPx: 2.8,
      opacity: 1,
      taper: 0,
    });
  };
};
