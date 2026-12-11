// Themed lot: DOHMH Health. A health-inspected cafe on the corner, with a striped awning, a grade
// card in the window, a roof vent that steams and a flag. Neglect is the inspection queue falling
// behind: the grade card slips from A to B to C to pending, pigeons gather on the roof, rubbish
// builds up at the back door, rats come out, a bait station goes in, smoke drifts from the front
// door, and the walked dog gets loose.

import * as THREE from "three";
import {
  GROUND_Y,
  addGroundClutter,
  addLotGround,
  createPen,
  lotSeed,
  neglectLevel,
  volumeScale,
  worldXZ,
  type LotBuilder,
  type Vec3,
} from "../lotKit";
import {addHullMesh, buildParkBench, createInspectorFigure, pick} from "../floraProps";

// Grade letters as simple stroke shapes on the card (u across, v up, in metres).
const LETTERS: Record<"A" | "B" | "C", Array<Array<[number, number]>>> = {
  A: [
    [
      [-0.09, -0.12],
      [0, 0.12],
      [0.09, -0.12],
    ],
    [
      [-0.05, -0.02],
      [0.05, -0.02],
    ],
  ],
  B: [
    [
      [-0.07, -0.12],
      [-0.07, 0.12],
    ],
    [
      [-0.07, 0.12],
      [0.05, 0.12],
      [0.07, 0.07],
      [0.05, 0.01],
      [-0.07, 0.01],
    ],
    [
      [-0.07, 0.01],
      [0.06, 0.0],
      [0.08, -0.06],
      [0.05, -0.12],
      [-0.07, -0.12],
    ],
  ],
  C: [
    [
      [0.08, 0.1],
      [0.03, 0.12],
      [-0.05, 0.11],
      [-0.08, 0.04],
      [-0.08, -0.04],
      [-0.05, -0.11],
      [0.03, -0.12],
      [0.08, -0.1],
    ],
  ],
};

const GRADE_COLORS = {A: "#4f6a33", B: "#e0a020", C: "#c44536"} as const;

export const buildHealthLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {rng, mats} = ctx;
  const sc = volumeScale(ctx.cell.total);

  // Cafe building: cream walls, moss plinth and cornice, umber roof.
  const bw = 2.7 * sc;
  const bh = 1.25;
  const bd = 1.8 * sc;
  const bx = -0.6;
  const bz = -0.7;
  const fz = bz + bd / 2; // front wall
  const sideX = bx + bw / 2; // side wall with the back door
  const roofTop = GROUND_Y + bh + 0.2;

  const doorX = bx + 0.2;
  const ventX = bx + 0.55;
  const ventZ = bz - 0.35;
  const flagX = bx - 1.1;
  const flagZ = bz - 0.6;
  const cardX = bx - 0.8;
  const cardY = GROUND_Y + 0.7;
  const cardZ = fz + 0.075;
  const binX = sideX + 0.5;
  const binZ = bz + 0.6;
  const baitX = sideX + 0.45;
  const baitZ = bz - 0.6;
  const benchX = -2.45;
  const benchZ = 0.85;

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [bx - bw / 2 - 0.15, sideX + 0.15, bz - bd / 2 - 0.15, fz + 0.6],
    [benchX - 0.5, benchX + 0.5, benchZ - 0.4, benchZ + 0.4],
    [binX - 0.6, binX + 0.6, binZ - 0.5, binZ + 0.9],
    [-3.1, 2.2, 1.3, 1.85],
    [-3.1, 0.3, 2.45, 3.1],
  ]);

  pen.box(bw, bh, bd, bx, GROUND_Y + bh / 2, bz, "#fbf8f2");
  pen.box(bw + 0.04, 0.14, bd + 0.04, bx, GROUND_Y + 0.07, bz, "#4f6a33");
  pen.box(bw + 0.16, 0.12, bd + 0.16, bx, GROUND_Y + bh + 0.06, bz, "#4f6a33");
  pen.box(bw + 0.26, 0.08, bd + 0.26, bx, GROUND_Y + bh + 0.16, bz, "#4a3528");

  // Door, two shop windows, and a striped awning across the front.
  pen.box(0.46, 0.8, 0.06, doorX, GROUND_Y + 0.4, fz + 0.03, "#2c4174");
  pen.box(0.8, 0.5, 0.05, cardX, GROUND_Y + 0.7, fz + 0.03, "#cfe4f3");
  pen.box(0.6, 0.5, 0.05, bx + 0.95, GROUND_Y + 0.7, fz + 0.03, "#cfe4f3");
  const awnW = 2.4;
  const stripeW = awnW / 4;
  for (let k = 0; k < 4; k++) {
    pen.box(stripeW, 0.1, 0.42, bx - awnW / 2 + stripeW * (k + 0.5), GROUND_Y + 1.02, fz + 0.2, k % 2 ? "#fbf8f2" : "#c44536");
  }

  // Grade card in the left window. It slips A, B, C, then "pending" as the queue grows.
  pen.box(0.44, 0.46, 0.02, cardX, cardY, cardZ, "#fbf8f2");
  const letterZ = cardZ + 0.02;
  const K = 1.4; // letter scale, so the grade reads from across the plate
  const grade: "A" | "B" | "C" | "P" = n >= 0.7 ? "P" : n >= 0.45 ? "C" : n >= 0.2 ? "B" : "A";
  if (grade === "P") {
    for (const dy of [0.11, 0, -0.11]) {
      pen.seg([cardX - 0.13, cardY + dy, letterZ], [cardX + 0.13, cardY + dy, letterZ], {
        color: "#9c9282",
        width: 0.045,
        minPx: 1.4,
        maxPx: 3,
        opacity: 0.95,
      });
    }
  } else {
    for (const stroke of LETTERS[grade]) {
      pen.line(
        stroke.map(([u, v]) => [cardX + u * K, cardY + v * K, letterZ] as Vec3),
        {color: GRADE_COLORS[grade], width: 0.055, minPx: 2, maxPx: 4, opacity: 1},
      );
    }
  }

  // Roof: steam vent and a flag on a pole. The flag sways on the dynamic pass.
  pen.box(0.2, 0.4, 0.2, ventX, roofTop + 0.2, ventZ, "#9c9282");
  pen.solid(pen.geo("dohmh:pole", () => new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6)), flagX, roofTop + 0.35, flagZ, "#4a3528", {
    hullPx: 0,
  });
  const flag = pen.solid(
    pen.geo("dohmh:flag", () => {
      const g = new THREE.BoxGeometry(0.32, 0.2, 0.012);
      g.translate(0.16, 0, 0); // pivot on the pole
      return g;
    }),
    flagX,
    roofTop + 0.58,
    flagZ,
    "#4f6a33",
    {hullPx: 0},
  );

  // Pigeon flock on the roof: one more bird at each step of neglect.
  const pigeonGeo = pen.geo("dohmh:pigeon", () => new THREE.SphereGeometry(0.085, 8, 6));
  const flockSpots: Array<[number, number, number]> = [
    [bx - 0.9, bz + 0.25, 0.12],
    [bx - 0.2, bz + 0.4, 0.3],
    [bx - 0.45, bz - 0.45, 0.42],
    [bx + 0.2, bz + 0.05, 0.6],
  ];
  for (const [px, pz, at] of flockSpots) {
    if (n >= at) pen.solid(pigeonGeo, px, roofTop + 0.07, pz, "#9c9282", {sy: 0.85, hullPx: 0});
  }

  // Back door on the side wall, with a green bin beside it. The bin tips over when neglected.
  pen.box(0.05, 0.78, 0.4, sideX + 0.025, GROUND_Y + 0.39, bz + 0.25, "#4f6a33");
  const binGeo = pen.geo("dohmh:bin", () => new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10));
  const binTipped = n >= 0.5;
  pen.solid(binGeo, binX, GROUND_Y + (binTipped ? 0.24 : 0.31), binZ, "#3f7f45", {
    rz: binTipped ? -0.5 : 0,
    hullPx: 1.2,
  });

  // Rubbish piles up around the bin, then spills out with food scraps.
  const bagGeo = pen.geo("dohmh:bag", () => new THREE.SphereGeometry(0.16, 7, 5));
  const bagSpots: Array<[number, number, number]> = [
    [binX + 0.5, binZ + 0.2, 0.25],
    [binX + 0.25, binZ + 0.45, 0.25],
    [binX + 0.6, binZ - 0.25, 0.4],
    [binX - 0.1, binZ + 0.6, 0.4],
  ];
  for (const [bagX, bagZ, at] of bagSpots) {
    if (n < at) continue;
    pen.solid(bagGeo, bagX, GROUND_Y + 0.12, bagZ, pick(["#2b2a27", "#3a4a2a", "#4a3528"], rng), {sy: 0.8, hullPx: 0});
  }
  if (n >= 0.4) {
    for (let i = 0; i < 5; i++) {
      const sx = binX - 0.2 + (rng() - 0.5) * 1.2;
      const sz = binZ + 0.3 + rng() * 0.5;
      pen.seg([sx, GROUND_Y + 0.05, sz], [sx + 0.14, GROUND_Y + 0.06, sz + 0.05], {
        color: pick(["#86b04e", "#c99872", "#8f5432"], rng),
        width: 0.06,
        minPx: 1.2,
        maxPx: 3,
        opacity: 0.95,
      });
    }
  }

  // Rodent bait station with a yellow sign, once the rats are out.
  if (n >= 0.6) {
    pen.box(0.34, 0.14, 0.2, baitX, GROUND_Y + 0.07, baitZ, "#2b2a27");
    pen.solid(pen.geo("dohmh:stake", () => new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6)), baitX + 0.3, GROUND_Y + 0.45, baitZ, "#4a3528", {
      hullPx: 0,
    });
    pen.box(0.34, 0.26, 0.04, baitX + 0.3, GROUND_Y + 0.82, baitZ, "#f3b62a");
    pen.box(0.34, 0.05, 0.05, baitX + 0.3, GROUND_Y + 0.7, baitZ, "#c44536");
  }

  // Bench on the pavement, shared with the other lots.
  buildParkBench(ctx.parent, mats, ctx.strokes, ctx.lotX + benchX, ctx.lotZ + benchZ, 0);

  // Healthy pigeon pecking at crumbs on the pavement.
  const pigeonBody = pen.solid(pigeonGeo, -0.95, GROUND_Y + 0.065, 1.1, "#9c9282", {sy: 0.85, hullPx: 0});
  const pigeonHead = addHullMesh(
    pigeonBody,
    pen.geo("dohmh:pigeonHead", () => new THREE.SphereGeometry(0.045, 7, 5)),
    mats,
    "#5d5a54",
    {x: 0.08, y: 0.06, z: 0, hullPx: 0},
  );

  // Rats: small storybook shapes that scurry along the kerb by the bins once neglect sets in.
  const ratGeo = pen.geo("dohmh:rat", () => {
    const g = new THREE.SphereGeometry(0.1, 8, 6);
    g.scale(1.3, 0.75, 0.8);
    return g;
  });
  const ratHeadGeo = pen.geo("dohmh:ratHead", () => new THREE.SphereGeometry(0.05, 7, 5));
  const ratSpecs: Array<[number, number]> = [
    [0.5, 0.5],
    [0.5, 0.74],
    [0.65, 0.98],
  ];
  const rats: Array<{mesh: THREE.Mesh; z: number}> = [];
  for (const [at, rz] of ratSpecs) {
    if (n < at) continue;
    const body = pen.solid(ratGeo, 1.0, GROUND_Y + 0.07, rz, "#8c7b6b", {hullPx: 0});
    addHullMesh(body, ratHeadGeo, mats, "#8c7b6b", {x: 0.12, y: 0.02, z: 0, hullPx: 0});
    rats.push({mesh: body, z: rz});
  }

  // Health inspector walking the front pavement (walk cycle on the animator).
  const inspector = createInspectorFigure(mats, "#4f6a33", "#fbf8f2", [[0, 0]], lotSeed(ctx.cell) + 7);
  ctx.parent.add(inspector.group);

  // Pedestrian walking a dog on the far front pavement. The leash goes once the lot is neglected.
  const person = pen.solid(
    pen.geo("dohmh:person", () => {
      const g = new THREE.CylinderGeometry(0.11, 0.15, 0.62, 8);
      g.translate(0, 0.31, 0);
      return g;
    }),
    -2.2,
    GROUND_Y,
    2.75,
    "#c44536",
    {hullPx: 0},
  );
  addHullMesh(person, pen.geo("dohmh:personHead", () => new THREE.SphereGeometry(0.13, 9, 7)), mats, "#f1c7a5", {
    y: 0.72,
    hullPx: 0,
  });
  const dog = pen.solid(
    pen.geo("dohmh:dog", () => {
      const g = new THREE.SphereGeometry(0.14, 8, 6);
      g.scale(1.35, 0.85, 0.9);
      return g;
    }),
    -3.0,
    GROUND_Y + 0.12,
    2.75,
    "#8f5432",
    {hullPx: 0},
  );
  addHullMesh(dog, pen.geo("dohmh:dogHead", () => new THREE.SphereGeometry(0.08, 7, 5)), mats, "#8f5432", {
    x: 0.2,
    y: 0.05,
    z: 0,
    hullPx: 0,
  });

  const loose = n >= 0.6;
  const doorFrontX = doorX + 0.5;

  return (t, dyn, s) => {
    const at = (x: number, z: number) => worldXZ(ctx, x, z, s);

    // Inspector: walks the front pavement back and forth, legs and arms swinging.
    const ix = -2.7 + 4.6 * (0.5 - 0.5 * Math.cos(t * 0.32));
    const idir = Math.sin(t * 0.32) >= 0 ? 1 : -1;
    inspector.group.position.set(ctx.lotX + ix, GROUND_Y, ctx.lotZ + 1.55);
    inspector.group.rotation.y = idir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const swing = Math.sin(t * 5.2) * 0.35;
    inspector.legL.rotation.x = swing;
    inspector.legR.rotation.x = -swing;
    inspector.armL.rotation.x = -swing * 0.6;
    inspector.armR.rotation.x = swing * 0.6;

    // Pedestrian and dog. The dog trails on the leash, or wanders off once it is loose.
    const px = -2.2 + 2.4 * (0.5 - 0.5 * Math.cos(t * 0.26));
    const pdir = Math.sin(t * 0.26) >= 0 ? 1 : -1;
    const pz = 2.75;
    person.position.set(ctx.lotX + px, GROUND_Y + 0.02 * Math.abs(Math.sin(t * 4)), ctx.lotZ + pz);
    const lag = loose ? 0.9 + 0.3 * Math.sin(t * 1.1) : 0.42;
    const dogZ = loose ? pz + 0.35 * Math.sin(t * 0.9) : pz + 0.12;
    const dogX = px - pdir * lag;
    dog.position.set(ctx.lotX + dogX, GROUND_Y + 0.12, ctx.lotZ + dogZ);
    dog.rotation.y = pdir > 0 ? 0 : Math.PI;
    if (!loose) {
      const [hx, hz] = at(px, pz);
      const [dx, dz] = at(dogX + pdir * 0.2, dogZ);
      dyn.addSegment([hx, GROUND_Y + 0.55, hz], [dx, GROUND_Y + 0.22, dz], {
        color: "#4a3528",
        width: 0.025,
        minPx: 1,
        maxPx: 2,
        opacity: 0.8,
      });
    }

    // Flag sways gently on the roof.
    flag.rotation.y = 0.16 * Math.sin(t * 2.1) + 0.06 * Math.sin(t * 5.3);

    // Pigeon pecks at the pavement now and then.
    const peck = Math.pow(Math.max(0, Math.sin(t * 1.3)), 10);
    pigeonHead.position.set(0.08 + 0.05 * peck, 0.06 - 0.09 * peck, 0);

    // Rats scurry back and forth along the kerb, with tails trailing behind.
    rats.forEach((r, k) => {
      const w = 1.1 + 0.2 * k;
      const phase = k * 2.1;
      const u = 0.5 - 0.5 * Math.cos(t * w + phase);
      const rx = 1.0 + 1.5 * u;
      const dir = Math.sin(t * w + phase) >= 0 ? 1 : -1;
      r.mesh.position.set(ctx.lotX + rx, GROUND_Y + 0.07 + Math.abs(Math.sin(t * w * 2)) * 0.02, ctx.lotZ + r.z);
      r.mesh.rotation.y = dir > 0 ? 0 : Math.PI;
      const [t0x, t0z] = at(rx - dir * 0.12, r.z);
      const [t1x, t1z] = at(rx - dir * 0.27, r.z);
      dyn.addSegment([t0x, GROUND_Y + 0.08, t0z], [t1x, GROUND_Y + 0.11, t1z], {
        color: "#8c7b6b",
        width: 0.03,
        minPx: 1,
        maxPx: 2,
        opacity: 0.9,
      });
    });

    // Steam rises from the roof vent in calm white puffs.
    for (let k = 0; k < 5; k++) {
      const ph = (t * 0.45 + k / 5) % 1;
      const y = roofTop + 0.42 + ph * 0.7;
      const x = ventX + Math.sin(t * 1.3 + k * 1.9) * 0.05 * (0.5 + ph);
      const [sx, sz] = at(x, ventZ);
      dyn.addSegment([sx, y, sz], [sx + 0.01 * s, y + 0.07, sz], {
        color: "#8f9aa0",
        width: 0.07,
        minPx: 1.6,
        maxPx: 3.6,
        opacity: 0.5 * (1 - ph),
        taper: 0.3,
      });
    }

    // Once neglect sets in, a grey haze drifts up from the front door.
    if (n >= 0.55) {
      for (let k = 0; k < 6; k++) {
        const ph = (t * 0.3 + k / 6) % 1;
        const y = GROUND_Y + 0.25 + ph * 1.0;
        const x = doorFrontX + Math.sin(t * 0.8 + k * 2.3) * 0.25 * (0.3 + ph);
        const z = fz + 0.5 + ph * 0.3;
        const [sx, sz] = at(x, z);
        dyn.addSegment([sx, y, sz], [sx + 0.02 * s, y + 0.09, sz], {
          color: "#5d5a54",
          width: 0.12,
          minPx: 3,
          maxPx: 7,
          opacity: 0.4 * (1 - ph),
          taper: 0.2,
        });
      }
    }
  };
};
