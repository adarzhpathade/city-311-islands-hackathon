// Themed lot: DOB Buildings. A half-built tower in a fenced site: scaffold, a small tower crane,
// an exterior hoist shaft with a cage, a site trailer and an inspector on rounds.
// Healthy: crane slews slowly, cage rises and falls, inspector walks the front, crane light blinks.
// Neglect (service falling behind): stop-work notice on the fence, unanswered paperwork at the
// trailer, rubble, a drooping plank, a loose tarp, the hoist stuck out of order, the crane stopped.

import * as THREE from "three";
import {addHullMesh} from "../floraProps";
import {addGroundClutter, addLotGround, createPen, GROUND_Y, neglectLevel, volumeScale, type LotBuilder, type Pen} from "../lotKit";

function paperStack(pen: Pen, rng: () => number, x: number, z: number, sheets: number): void {
  let y = GROUND_Y;
  for (let i = 0; i < sheets; i++) {
    const color = i % 2 ? "#fbf8f2" : "#eedcbf";
    pen.box(0.5, 0.03, 0.38, x + (rng() - 0.5) * 0.06, y + 0.015, z + (rng() - 0.5) * 0.06, color, (rng() - 0.5) * 0.6);
    y += 0.03;
  }
}

const smooth01 = (v: number) => Math.min(1, Math.max(0, v));

/** Site inspector: navy jacket, yellow hard hat, clipboard. Built at the origin, moved by the animator. */
function buildInspector(ctx: Parameters<LotBuilder>[0], pen: Pen) {
  const {parent, mats} = ctx;
  const group = new THREE.Group();
  parent.add(group);

  const legGeo = pen.geo("dob:leg", () => {
    const g = new THREE.CylinderGeometry(0.055, 0.05, 0.4, 7);
    g.translate(0, -0.2, 0); // pivot at the hip
    return g;
  });
  const legL = addHullMesh(group, legGeo, mats, "#2b2a27", {x: -0.075, y: 0.42, hullPx: 1.2});
  const legR = addHullMesh(group, legGeo, mats, "#2b2a27", {x: 0.075, y: 0.42, hullPx: 1.2});
  addHullMesh(group, pen.geo("dob:torso", () => new THREE.CylinderGeometry(0.11, 0.16, 0.52, 9)), mats, "#2c4174", {y: 0.66, hullPx: 1.3});

  const armGeo = pen.geo("dob:arm", () => {
    const g = new THREE.CylinderGeometry(0.042, 0.038, 0.34, 6);
    g.translate(0, -0.17, 0); // pivot at the shoulder
    return g;
  });
  const armL = addHullMesh(group, armGeo, mats, "#2c4174", {x: -0.17, y: 0.86, hullPx: 1.1});
  const armR = addHullMesh(group, armGeo, mats, "#2c4174", {x: 0.17, y: 0.86, hullPx: 1.1, rx: -0.5});
  addHullMesh(armR, pen.geo("dob:clipboard", () => new THREE.BoxGeometry(0.2, 0.26, 0.02)), mats, "#dca865", {x: 0, y: -0.3, z: 0.1, hullPx: 1.0});

  addHullMesh(group, pen.geo("dob:head", () => new THREE.SphereGeometry(0.21, 11, 9)), mats, "#d9a07a", {y: 1.12, hullPx: 1.3});
  addHullMesh(group, pen.geo("dob:hat", () => new THREE.SphereGeometry(0.19, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55)), mats, "#f3b62a", {y: 1.25, hullPx: 1.2});

  return {group, legL, legR, armL};
}

export const buildBuildingsLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng, parent, mats} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Tower: a concrete ground floor, a grey slab, and an unfinished upper frame.
  const bw = 2.5 * sc;
  const bd = 1.5 * sc;
  const bx = -0.9;
  const bz = -1.0;
  const fz = bz + bd / 2; // front face
  const scaffoldZ = fz + 0.12;

  // Elevator hoist shaft beside the tower, and the crane mast.
  const shaftX = 0.7;
  const shaftZ = -0.3;
  const craneX = 1.85;
  const craneZ = -1.2;

  // Site trailer and the fence line in front of the site.
  const trailerX = -2.4;
  const trailerZ = 0.2;
  const fenceZ = 0.75;
  const pathZ = 1.5;

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.2, bx + bw / 2 + 0.2, bz - bd / 2 - 0.2, scaffoldZ + 0.3],
    [shaftX - 0.4, shaftX + 0.4, shaftZ - 0.3, shaftZ + 0.3],
    [craneX - 0.5, craneX + 0.5, craneZ - 0.5, craneZ + 0.5],
    [-2.9, 0.4, 0.0, fenceZ + 0.2],
    [-2.9, 1.3, pathZ - 0.3, pathZ + 0.3],
  ]);

  // Concrete ground floor, grey slab, partial upper slab and corner columns.
  pen.box(bw, 1.0, bd, bx, GROUND_Y + 0.5, bz, "#eedcbf");
  pen.box(bw + 0.12, 0.08, bd + 0.12, bx, GROUND_Y + 1.04, bz, "#d8d2c6");
  pen.box(bw + 0.12, 0.08, bd * 0.5, bx, GROUND_Y + 1.64, bz - bd * 0.25, "#d8d2c6");
  for (const cx of [-bw / 2, bw / 2]) {
    for (const cz of [-bd / 2, bd / 2]) {
      pen.seg([bx + cx, GROUND_Y + 1.04, bz + cz], [bx + cx, GROUND_Y + 2.0, bz + cz], {
        color: "#5d5a54",
        width: 0.07,
        minPx: 1.4,
        maxPx: 3,
        opacity: 0.95,
      });
    }
  }
  pen.box(0.7, 0.55, 0.05, bx + 0.6, GROUND_Y + 0.3, fz + 0.03, "#2c4174");

  // Scaffold wrapped round the front face: poles and ledgers as lines, planks as boards.
  const poleXs = [-2.15, -1.6, -1.05, -0.5, 0.05];
  for (const px of poleXs) {
    pen.seg([px, GROUND_Y, scaffoldZ], [px, GROUND_Y + 2.2, scaffoldZ], {color: "#5d5a54", width: 0.05, minPx: 1, maxPx: 2.4, opacity: 0.95});
  }
  for (const ly of [0.82, 1.52, 2.2]) {
    pen.seg([-2.15, GROUND_Y + ly, scaffoldZ], [0.05, GROUND_Y + ly, scaffoldZ], {color: "#5d5a54", width: 0.045, minPx: 1, maxPx: 2.2, opacity: 0.9});
  }
  for (let k = 0; k < poleXs.length - 1; k++) {
    pen.seg([poleXs[k], GROUND_Y + 0.82, scaffoldZ], [poleXs[k + 1], GROUND_Y + 1.52, scaffoldZ], {color: "#5d5a54", width: 0.03, minPx: 0.9, maxPx: 2, opacity: 0.8});
  }
  pen.box(2.6, 0.05, 0.3, -0.9, GROUND_Y + 0.82, scaffoldZ + 0.02, "#dca865");
  pen.box(1.3, 0.05, 0.3, -1.5, GROUND_Y + 1.52, scaffoldZ + 0.02, "#dca865");
  if (n < 0.32) {
    pen.box(1.2, 0.05, 0.3, -0.2, GROUND_Y + 1.52, scaffoldZ + 0.02, "#dca865");
  } else {
    // Missing plank: the far board has slipped and hangs off one ledger.
    pen.solid(pen.geo("dob:plank", () => new THREE.BoxGeometry(1.2, 0.05, 0.3)), -0.25, GROUND_Y + 1.46, scaffoldZ + 0.02, "#dca865", {rz: 0.35});
  }

  // Blue tarp hung from the top ledge. It sways on the animator, more as neglect rises.
  const tarpGroup = new THREE.Group();
  tarpGroup.position.set(ctx.lotX - 1.25, GROUND_Y + 2.15, ctx.lotZ + scaffoldZ + 0.08);
  parent.add(tarpGroup);
  if (n >= 0.12) {
    addHullMesh(tarpGroup, pen.geo("dob:tarp", () => new THREE.BoxGeometry(0.9, 0.7, 0.02)), mats, "#2f6fbe", {y: -0.35, hullPx: 1.1});
  }

  // Elevator hoist shaft: four posts, a pale back panel, a pulley box on top and the cage.
  const shaftW = 0.46;
  const shaftD = 0.4;
  pen.box(shaftW, 2.2, 0.03, shaftX, GROUND_Y + 1.1, shaftZ - shaftD / 2, "#cfe4f3");
  for (const sx of [-shaftW / 2, shaftW / 2]) {
    for (const sz of [-shaftD / 2, shaftD / 2]) {
      pen.seg([shaftX + sx, GROUND_Y, shaftZ + sz], [shaftX + sx, GROUND_Y + 2.2, shaftZ + sz], {
        color: "#5d5a54",
        width: 0.05,
        minPx: 1.2,
        maxPx: 2.6,
        opacity: 0.95,
      });
    }
  }
  pen.box(0.5, 0.25, 0.42, shaftX, GROUND_Y + 2.32, shaftZ, "#4a3528");
  const cageGeo = pen.geo("dob:cage", () => new THREE.BoxGeometry(0.36, 0.42, 0.34));
  const cage = pen.solid(cageGeo, shaftX, GROUND_Y + 0.5, shaftZ, "#2f6fbe");

  // Out-of-order sign on the shaft door, pinned from the first neglect step that stops the cage.
  if (n >= 0.62) {
    pen.box(0.44, 0.32, 0.03, shaftX, GROUND_Y + 0.95, shaftZ + shaftD / 2 + 0.03, "#f3b62a");
    pen.box(0.44, 0.1, 0.035, shaftX, GROUND_Y + 1.1, shaftZ + shaftD / 2 + 0.05, "#c44536");
  }

  // Site trailer with a striped roof, a window and steps.
  pen.box(0.9, 0.55, 0.6, trailerX, GROUND_Y + 0.275, trailerZ, "#fbf8f2");
  pen.box(0.92, 0.05, 0.62, trailerX, GROUND_Y + 0.575, trailerZ, "#2f6fbe");
  pen.box(0.3, 0.2, 0.02, trailerX, GROUND_Y + 0.4, trailerZ + 0.31, "#cfe4f3");
  pen.box(0.3, 0.15, 0.2, trailerX, GROUND_Y + 0.075, trailerZ + 0.4, "#8c7a5c");

  // Site fence along the front with a stop-work notice pinned to it.
  for (let fx = -2.9; fx <= 0.1; fx += 0.5) {
    pen.seg([fx, GROUND_Y, fenceZ], [fx, GROUND_Y + 0.9, fenceZ], {color: "#4a3528", width: 0.04, minPx: 1, maxPx: 2.2, opacity: 0.9});
  }
  for (const ry of [0.35, 0.8]) {
    pen.seg([-2.9, GROUND_Y + ry, fenceZ], [0.1, GROUND_Y + ry, fenceZ], {color: "#e0a020", width: 0.05, minPx: 1.2, maxPx: 2.6, opacity: 0.95});
  }
  if (n >= 0.42) {
    const nx = -1.2;
    const nz = fenceZ + 0.07;
    pen.box(0.7, 0.56, 0.02, nx, GROUND_Y + 0.68, nz, "#fbf8f2");
    pen.box(0.7, 0.14, 0.03, nx, GROUND_Y + 0.98, nz + 0.01, "#c44536");
    pen.box(0.7, 0.1, 0.03, nx, GROUND_Y + 0.4, nz + 0.01, "#c44536");
    for (const ty of [0.78, 0.68, 0.58]) {
      pen.seg([nx - 0.26, GROUND_Y + ty, nz + 0.02], [nx + 0.24, GROUND_Y + ty, nz + 0.02], {color: "#2b2a27", width: 0.035, minPx: 1.2, maxPx: 2.4, opacity: 0.9});
    }
  }

  // Tower crane: yellow mast with lattice, then a slewing head group (cab, jib, counter-jib, load).
  pen.box(0.22, 2.6, 0.22, craneX, GROUND_Y + 1.3, craneZ, "#f3b62a");
  for (let k = 0; k < 3; k++) {
    const y0 = GROUND_Y + 0.1 + k * 0.8;
    pen.seg([craneX - 0.11, y0, craneZ - 0.12], [craneX + 0.11, y0 + 0.8, craneZ - 0.12], {color: "#2b2a27", width: 0.025, minPx: 0.9, maxPx: 1.8, opacity: 0.8});
  }
  pen.box(0.5, 0.12, 0.5, craneX, GROUND_Y + 0.06, craneZ, "#2b2a27");

  const head = new THREE.Group();
  head.position.set(ctx.lotX + craneX, GROUND_Y + 2.6, ctx.lotZ + craneZ);
  parent.add(head);
  addHullMesh(head, pen.geo("dob:cab", () => new THREE.BoxGeometry(0.36, 0.26, 0.34)), mats, "#fbf8f2", {x: -0.15, y: 0.1, hullPx: 1.2});
  addHullMesh(head, pen.geo("dob:jib", () => new THREE.BoxGeometry(1.2, 0.12, 0.14)), mats, "#f3b62a", {x: 0.6, y: -0.02, hullPx: 1.1});
  addHullMesh(head, pen.geo("dob:cjib", () => new THREE.BoxGeometry(0.5, 0.12, 0.14)), mats, "#2b2a27", {x: -0.4, y: -0.02, hullPx: 1.1});
  addHullMesh(head, pen.geo("dob:cw", () => new THREE.BoxGeometry(0.28, 0.2, 0.36)), mats, "#2b2a27", {x: -0.62, y: -0.1, hullPx: 1.1});
  const beacon = addHullMesh(head, pen.geo("dob:beacon", () => new THREE.SphereGeometry(0.07, 8, 6)), mats, "#e8473b", {x: -0.15, y: 0.3, hullPx: 0.8});

  // The load hangs from the jib tip on a pivot, so it can swing.
  const load = new THREE.Group();
  load.position.set(1.15, -0.06, 0);
  head.add(load);
  addHullMesh(load, pen.geo("dob:cable", () => new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5)), mats, "#2b2a27", {y: -0.5, hullPx: 0.8});
  addHullMesh(load, pen.geo("dob:hook", () => new THREE.BoxGeometry(0.18, 0.18, 0.18)), mats, "#4a3528", {y: -1.02, hullPx: 1.0});
  addHullMesh(load, pen.geo("dob:brick", () => new THREE.BoxGeometry(0.4, 0.26, 0.4)), mats, "#d9623b", {y: -1.23, hullPx: 1.1});

  // Neglect: rubble, unanswered paperwork at the trailer steps.
  if (n >= 0.22) {
    const stoneGeo = pen.geo("dob:stone", () => new THREE.DodecahedronGeometry(0.14, 0));
    const stones: Array<[number, number, string]> = [
      [-0.85, 0.3, "#9c9282"],
      [-0.7, 0.42, "#5d5a54"],
      [-0.55, 0.28, "#9c9282"],
      [-0.9, 0.5, "#5d5a54"],
    ];
    for (const [sx, sz, c] of stones) pen.solid(stoneGeo, sx, GROUND_Y + 0.07, sz, c, {hullPx: 1.2, ry: sx * 2});
  }
  if (n >= 0.5) {
    const stoneGeo = pen.geo("dob:stone", () => new THREE.DodecahedronGeometry(0.14, 0));
    pen.solid(stoneGeo, -0.35, GROUND_Y + 0.07, 0.5, "#9c9282", {hullPx: 1.2});
    pen.solid(stoneGeo, -0.2, GROUND_Y + 0.07, 0.25, "#5d5a54", {hullPx: 1.2});
  }
  if (n >= 0.5) paperStack(pen, rng, -1.75, 0.38, 2 + Math.round(3 * n));
  if (n >= 0.65) paperStack(pen, rng, -1.45, 0.5, 3);

  const inspector = buildInspector(ctx, pen);

  // Crane and tarp motion. The slew and sway fade out as neglect rises, so the crane stops
  // gradually and the light goes dark at the same point (no snap).
  const stop = smooth01((0.72 - n) / 0.2);
  const cageRun = smooth01((0.66 - n) / 0.12);
  const tarpSway = 0.05 + 0.25 * n;
  const lightOn = n < 0.72;

  return t => {
    head.rotation.y = 0.32 * stop * Math.sin(t * 0.2);
    load.rotation.z = 0.1 * stop * Math.sin(t * 0.9 + 0.4);
    beacon.visible = lightOn && Math.floor(t * 1.2) % 2 === 0;

    const f = 0.5 * (1 - Math.cos(t * 0.45));
    cage.position.y = GROUND_Y + 0.3 + 1.5 * f * cageRun;

    if (n >= 0.12) tarpGroup.rotation.x = tarpSway * Math.sin(t * 2.1);

    // Inspector walks the front of the site on a ping-pong path, clipboard in hand.
    const u = (t * 0.12) % 2;
    const along = u < 1 ? u : 2 - u;
    inspector.group.position.set(ctx.lotX - 2.6 + 3.6 * along, GROUND_Y, ctx.lotZ + pathZ);
    inspector.group.rotation.y = u < 1 ? Math.PI / 2 : -Math.PI / 2;
    const swing = Math.sin(t * 6);
    inspector.legL.rotation.x = 0.4 * swing;
    inspector.legR.rotation.x = -0.4 * swing;
    inspector.armL.rotation.x = -0.3 * swing;
  };
};
