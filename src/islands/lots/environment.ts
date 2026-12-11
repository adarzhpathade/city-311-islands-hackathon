// Themed lot: DEP Environmental Protection. A water and sewer works: a pump house with a blue
// water tower, a valve on a main, an outfall fountain, a noise meter on a pole and a manhole crew.
// Neglect shows the service falling behind: a spreading puddle, an open manhole with cones, a burst
// main, a noise meter lamp turning red with sound waves, a backup stain, a drooping air flag and a
// pile of notices that nobody has answered.

import * as THREE from "three";
import {addHullMesh} from "../floraProps";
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
  type Vec3,
} from "../lotKit";

function noticeStack(pen: Pen, rng: () => number, x: number, z: number, sheets: number): void {
  let y = GROUND_Y;
  for (let i = 0; i < sheets; i++) {
    const color = i % 2 ? "#fbf8f2" : "#eedcbf";
    pen.box(0.5, 0.03, 0.38, x + (rng() - 0.5) * 0.06, y + 0.015, z + (rng() - 0.5) * 0.06, color, (rng() - 0.5) * 0.6);
    y += 0.03;
  }
}

export const buildEnvironmentLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng, mats, parent} = ctx;
  const sc = volumeScale(ctx.cell.total);
  const X = (x: number) => ctx.lotX + x;
  const Z = (z: number) => ctx.lotZ + z;

  // Layout (lot-local metres).
  const bw = 2.6 * sc; // pump house
  const bh = 1.1;
  const bd = 1.7 * sc;
  const bx = -0.7;
  const bz = -0.9;
  const fz = bz + bd / 2;
  const tx = 1.5; // water tower
  const tz = -1.5;
  const pipeY = GROUND_Y + 0.32;
  const fountainX = -2.4; // outfall fountain
  const fountainZ = 0.9;
  const mx = -1.6; // noise meter
  const mz = 1.4;
  const hx = -0.1; // manhole
  const hz = 1.2;
  const wx = -0.95; // crew worker
  const wz = 1.5;
  const hyX = -2.6; // hydrant
  const hyZ = -0.4;
  const fpX = -2.85; // flagpole
  const fpZ = -2.7;
  const pdX = 1.0; // puddle under the main
  const pdZ = -1.1;
  const gaugeX = bx + 0.75;

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.15, bx + bw / 2 + 0.15, bz - bd / 2 - 0.15, fz + 0.5],
    [tx - 0.6, tx + 0.6, tz - 0.6, tz + 0.6],
    [0.5, 1.3, -1.8, -1.2],
    [fountainX - 0.6, fountainX + 0.6, fountainZ - 0.6, fountainZ + 0.6],
    [mx - 0.4, mx + 0.4, mz - 0.4, mz + 0.4],
    [hx - 0.6, hx + 0.6, hz - 0.6, hz + 0.9],
    [wx - 0.4, wx + 0.4, wz - 0.4, wz + 0.4],
    [hyX - 0.4, hyX + 0.4, hyZ - 0.4, hyZ + 0.4],
    [fpX - 0.4, fpX + 0.4, fpZ - 0.4, fpZ + 0.4],
  ]);

  // Pump house: cream walls, blue roof slab with navy cornice, door, a round pressure gauge, sign.
  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, "#eedcbf");
  pen.box(bw + 0.16, 0.12, bd + 0.16, bx, GROUND_Y + bh + 0.06, bz, "#2f6fbe");
  pen.box(bw + 0.26, 0.07, bd + 0.26, bx, GROUND_Y + bh + 0.16, bz, "#2c4174");
  pen.box(0.5, 0.7, 0.06, bx - 0.45, GROUND_Y + 0.35, fz + 0.03, "#2c4174");
  pen.box(0.42, 0.3, 0.05, bx + 0.05, GROUND_Y + 0.75, fz + 0.03, "#cfe4f3");
  pen.box(1.2, 0.2, 0.05, bx - 0.45, GROUND_Y + 0.98, fz + 0.03, "#f3b62a");

  const gaugeGeo = pen.geo("dep:gauge", () => {
    const g = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12);
    g.rotateX(Math.PI / 2); // axis along z, face toward the camera
    return g;
  });
  pen.solid(gaugeGeo, gaugeX, GROUND_Y + 0.7, fz + 0.03, "#fbf8f2", {hullPx: 0});
  // Needle pivots at the dial centre; its geometry is shifted so the pivot sits at the origin.
  const needleGeo = pen.geo("dep:needle", () => new THREE.BoxGeometry(0.025, 0.16, 0.02).translate(0, 0.08, 0));
  const needle = pen.solid(needleGeo, gaugeX, GROUND_Y + 0.7, fz + 0.06, "#c44536", {hullPx: 0});

  // Water tower: four legs, a blue tank and a navy cone roof.
  const legGeo = pen.geo("dep:leg", () => new THREE.CylinderGeometry(0.04, 0.05, 1.5, 6));
  for (const [dx, dz] of [
    [-0.3, -0.3],
    [0.3, -0.3],
    [-0.3, 0.3],
    [0.3, 0.3],
  ]) {
    pen.solid(legGeo, tx + dx, GROUND_Y + 0.78, tz + dz, "#4a3528", {hullPx: 0});
  }
  pen.solid(pen.geo("dep:tank", () => new THREE.CylinderGeometry(0.4, 0.4, 0.6, 14)), tx, GROUND_Y + 1.85, tz, "#2f6fbe");
  pen.solid(pen.geo("dep:tankroof", () => new THREE.ConeGeometry(0.46, 0.28, 14)), tx, GROUND_Y + 2.29, tz, "#2c4174");

  // Main from the pump house to the tower, with a handwheel valve on it.
  pen.solid(
    pen.geo("dep:pipe", () => {
      const g = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8);
      g.rotateZ(Math.PI / 2);
      return g;
    }),
    0.9,
    pipeY,
    -1.5,
    "#5d5a54",
    {hullPx: 0.9},
  );
  // Wheel group: pivot sits on the pipe axis, so spinning the group turns the wheel about the pipe.
  const valve = new THREE.Group();
  valve.position.set(X(0.85), pipeY, Z(-1.5));
  parent.add(valve);
  const wheelGeo = pen.geo("dep:wheel", () => {
    const g = new THREE.TorusGeometry(0.12, 0.02, 6, 14);
    g.rotateY(Math.PI / 2); // ring lies across the pipe
    return g;
  });
  addHullMesh(valve, wheelGeo, mats, "#c44536", {hullPx: 0.8});
  addHullMesh(valve, pen.geo("dep:spokeV", () => new THREE.BoxGeometry(0.03, 0.22, 0.03)), mats, "#c44536", {hullPx: 0});
  addHullMesh(valve, pen.geo("dep:spokeH", () => new THREE.BoxGeometry(0.03, 0.03, 0.22)), mats, "#c44536", {hullPx: 0});

  // Outfall fountain: stone basin, blue water, a short spout.
  pen.solid(pen.geo("dep:basin", () => new THREE.CylinderGeometry(0.46, 0.5, 0.1, 16)), fountainX, GROUND_Y + 0.05, fountainZ, "#ddd6cb", {hullPx: 0});
  pen.flat(pen.geo("dep:water", () => new THREE.CylinderGeometry(0.4, 0.4, 0.012, 16)), fountainX, GROUND_Y + 0.106, fountainZ, "#5aaee8", 0.1);
  pen.solid(pen.geo("dep:spout", () => new THREE.CylinderGeometry(0.04, 0.04, 0.5, 7)), fountainX, GROUND_Y + 0.36, fountainZ, "#5d5a54", {hullPx: 0});

  // Fire hydrant: red barrel, yellow cap, two side nozzles.
  pen.solid(pen.geo("dep:hyBody", () => new THREE.CylinderGeometry(0.09, 0.1, 0.42, 9)), hyX, GROUND_Y + 0.21, hyZ, "#c44536", {hullPx: 0.9});
  pen.solid(
    pen.geo("dep:hyCap", () => new THREE.SphereGeometry(0.1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2)),
    hyX,
    GROUND_Y + 0.42,
    hyZ,
    "#f3b62a",
    {hullPx: 0},
  );
  const nozzleGeo = pen.geo("dep:nozzle", () => {
    const g = new THREE.CylinderGeometry(0.035, 0.035, 0.16, 6);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  for (const sgn of [-1, 1]) {
    pen.solid(nozzleGeo, hyX + sgn * 0.13, GROUND_Y + 0.27, hyZ, "#c44536", {hullPx: 0});
  }

  // Noise meter on a pole: blue housing, round dial, a lamp that is green while the works is quiet.
  pen.solid(pen.geo("dep:mpole", () => new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6)), mx, GROUND_Y + 0.75, mz, "#4a3528", {hullPx: 0});
  pen.box(0.36, 0.3, 0.14, mx, GROUND_Y + 1.6, mz, "#2c4174");
  pen.solid(
    pen.geo("dep:mdial", () => {
      const g = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    mx,
    GROUND_Y + 1.6,
    mz + 0.08,
    "#fbf8f2",
    {hullPx: 0},
  );
  pen.solid(pen.geo("dep:lamp", () => new THREE.SphereGeometry(0.05, 7, 5)), mx, GROUND_Y + 1.8, mz, n >= 0.3 ? "#c44536" : "#8ce05a", {hullPx: 0});

  // Crew worker beside the manhole: gold vest, white hard hat.
  pen.solid(pen.geo("dep:wleg", () => new THREE.CylinderGeometry(0.05, 0.045, 0.46, 7)), wx - 0.08, GROUND_Y + 0.23, wz, "#2c4174", {hullPx: 0});
  pen.solid(pen.geo("dep:wleg", () => new THREE.CylinderGeometry(0.05, 0.045, 0.46, 7)), wx + 0.08, GROUND_Y + 0.23, wz, "#2c4174", {hullPx: 0});
  pen.solid(pen.geo("dep:wtorso", () => new THREE.CylinderGeometry(0.13, 0.16, 0.46, 9)), wx, GROUND_Y + 0.69, wz, "#f3b62a", {hullPx: 0.9});
  pen.solid(pen.geo("dep:whead", () => new THREE.SphereGeometry(0.15, 9, 7)), wx, GROUND_Y + 1.1, wz, "#d9a07a", {hullPx: 0.9});
  pen.solid(pen.geo("dep:what", () => new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12)), wx, GROUND_Y + 1.22, wz, "#fbf8f2", {hullPx: 0});
  pen.solid(
    pen.geo("dep:whatDome", () => new THREE.SphereGeometry(0.16, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2)),
    wx,
    GROUND_Y + 1.24,
    wz,
    "#fbf8f2",
    {hullPx: 0.9},
  );

  // Puddle under the main: it spreads as the service falls behind (grows with n).
  if (n >= 0.12) {
    const pr = 0.15 + 0.42 * n;
    pen.flat(pen.geo(`dep:puddle:${pr.toFixed(2)}`, () => new THREE.CylinderGeometry(pr, pr, 0.012, 16)), pdX, GROUND_Y + 0.006, pdZ, "#5aaee8", 0.1);
    pen.seg([pdX - pr * 0.4, GROUND_Y + 0.02, pdZ - pr * 0.3], [pdX - pr * 0.1, GROUND_Y + 0.02, pdZ - pr * 0.3], {
      color: "#cfe4f3",
      width: 0.05,
      minPx: 1,
      maxPx: 2.2,
    });
  }

  // Manhole: closed cover while healthy; open hole with the lid leaning and cones once it is neglected.
  const coverGeo = pen.geo("dep:cover", () => new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12));
  if (n < 0.25) {
    pen.solid(coverGeo, hx, GROUND_Y + 0.015, hz, "#5d5a54", {hullPx: 0.9});
  } else {
    pen.flat(pen.geo("dep:hole", () => new THREE.CylinderGeometry(0.2, 0.2, 0.012, 14)), hx, GROUND_Y + 0.006, hz, "#2b2a27", 0.5);
    pen.solid(coverGeo, hx + 0.5, GROUND_Y + 0.18, hz, "#5d5a54", {rz: 1.2, hullPx: 0.9});
    const coneGeo = pen.geo("dep:cone", () => new THREE.ConeGeometry(0.12, 0.36, 8));
    pen.solid(coneGeo, hx - 0.35, GROUND_Y + 0.18, hz - 0.35, "#d9623b", {hullPx: 0});
    if (n >= 0.4) pen.solid(coneGeo, hx + 0.05, GROUND_Y + 0.18, hz - 0.5, "#d9623b", {hullPx: 0});
  }

  // Sewer backup stain spreading out from the manhole.
  if (n >= 0.55) {
    pen.flat(pen.geo("dep:stain", () => new THREE.CylinderGeometry(0.6, 0.6, 0.006, 16)), hx, GROUND_Y + 0.003, hz, "#b98a55", 0.2);
  }

  // Air-quality flag: flies flat while healthy, droops from the tip as the backlog grows.
  pen.solid(pen.geo("dep:fpole", () => new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6)), fpX, GROUND_Y + 1.15, fpZ, "#4a3528", {hullPx: 0});
  const flagGeo = pen.geo("dep:flag", () => new THREE.BoxGeometry(0.6, 0.36, 0.02).translate(0.3, 0, 0));
  const droop = THREE.MathUtils.clamp((n - 0.55) / 0.35, 0, 1);
  const flag = pen.solid(flagGeo, fpX + 0.03, GROUND_Y + 2.1, fpZ, "#2f6fbe", {hullPx: 0});
  flag.rotation.z = -1.25 * droop;

  // Unanswered notices piling at the pump-house door.
  if (n >= 0.7) noticeStack(pen, rng, bx - 0.45, fz + 0.42, 4);

  // Dynamic pass: always returned (the valve and the fountain run on every lot).
  return (t, dyn, s) => {
    // Calm: handwheel turns, gauge needle wobbles, fountain drops fall into the basin.
    valve.rotation.x = t * 0.5;
    needle.rotation.z = -0.7 + 1.3 * n + 0.07 * Math.sin(t * 1.7);
    flag.rotation.y = 0.12 * Math.sin(t * 2.6) * (1 - droop);

    for (let k = 0; k < 3; k++) {
      const p = (t * 0.9 + k / 3) % 1;
      const y = GROUND_Y + 0.1 + 0.55 * (1 - p) * (1 - p);
      const [dx, dz] = worldXZ(ctx, fountainX, fountainZ, s);
      dyn.addSegment([dx, y, dz], [dx, y + 0.07, dz], {color: "#5aaee8", width: 0.05, minPx: 1.4, maxPx: 3, opacity: 0.9, taper: 0.1});
    }
    for (let k = 0; k < 2; k++) {
      const f = (t * 0.45 + k / 2) % 1;
      const r = 0.08 + 0.3 * f;
      const ring: Vec3[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const [px, pz] = worldXZ(ctx, fountainX + Math.cos(a) * r, fountainZ + Math.sin(a) * r, s);
        ring.push([px, GROUND_Y + 0.12, pz]);
      }
      dyn.addPolyline(ring, {color: "#cfe4f3", width: 0.03, minPx: 1, maxPx: 2, opacity: 0.8 * (1 - f)});
    }

    if (n < 0.4) return;

    // Noise: sound-wave squiggles spreading out in front of the meter.
    for (let k = 0; k < 3; k++) {
      const f = (t * 0.7 + k / 3) % 1;
      const r = 0.2 + 0.7 * f;
      const op = 0.9 * (1 - f);
      let prev: Vec3 | null = null;
      for (let i = 0; i <= 6; i++) {
        const a = -0.8 + (i / 6) * 1.6;
        const rr = r + 0.04 * Math.sin(i * 3 + t * 5);
        const [px, pz] = worldXZ(ctx, mx + Math.sin(a) * rr, mz + 0.1 + Math.cos(a) * rr, s);
        const cur: Vec3 = [px, GROUND_Y + 1.45, pz];
        if (prev) dyn.addSegment(prev, cur, {color: "#2b2a27", width: 0.04, minPx: 1, maxPx: 2.4, opacity: op});
        prev = cur;
      }
    }

    // Burst main: a jet of water spraying from the pipe beside the valve and landing in the puddle.
    for (let k = 0; k < 4; k++) {
      const p = (t * 1.3 + k / 4) % 1;
      const side = k % 2 ? 1 : -1;
      const spread = 0.25 * (0.5 + 0.25 * k);
      const px = 1.0 + side * spread * p;
      const py = GROUND_Y + 0.3 + 0.9 * p - 1.2 * p * p;
      const pz = -1.5;
      const vx = side * spread;
      const vy = 0.9 - 2.4 * p;
      const [sx0, sz0] = worldXZ(ctx, px, pz, s);
      dyn.addSegment([sx0, py, sz0], [sx0 + vx * 0.05 * s, py + vy * 0.05, sz0], {
        color: "#5aaee8",
        width: 0.05,
        minPx: 1.4,
        maxPx: 3.2,
        opacity: 0.95,
        taper: 0.2,
      });
    }
  };
};
