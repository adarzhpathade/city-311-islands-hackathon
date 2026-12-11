// Themed lot: TLC Taxi & Limousine. A yellow cab loops out of the rank and back, a dark for-hire
// car waits by the kerb, a dispatcher waves from the stand and the roof TAXI light blinks.
//
// TLC requests in our data are mostly For Hire Vehicle complaints, Lost Property and Taxi
// complaints, so neglect shows as a service falling behind: a rider queue with no cab, complaint
// tickets piling at the kiosk window, the lost-property shelf spilling onto the ground, the
// kiosk shutter coming down half way, and finally the cab left at the kerb with its emergency
// flashers on and a flat tyre.

import * as THREE from "three";
import {addHullMesh, createInspectorFigure} from "../floraProps";
import {
  GROUND_Y,
  addGroundClutter,
  addLotGround,
  createPen,
  local,
  neglectLevel,
  volumeScale,
  worldXZ,
  type LotBuilder,
} from "../lotKit";

// Lot-local layout (metres from the lot centre).
const CAB = {x: 0.9, z: -0.35}; // parked spot on the rank; the cab loops around it
const KIOSK = {x: -1.5, z: -1.6}; // TLC office, back-left
const SIGN = {x: -2.75, z: -0.5}; // taxi rank sign
const FHV = {x: 2.05, z: -1.55}; // dark for-hire car, back-right of the rank
const RACK = {x: -1.9, z: 1.05}; // lost-property shelf back panel, front-left
const DISPATCH = {x: -0.35, z: -0.2}; // dispatcher on the stand, clear of the kiosk window

// Rider queue: position, threshold on neglectLevel, coat colour.
const RIDERS: Array<[number, number, number, string]> = [
  [-2.1, -0.4, 0.12, "#c44536"],
  [-1.8, -0.05, 0.24, "#2c4174"],
  [-2.2, 0.25, 0.36, "#86b04e"],
  [-1.55, 0.2, 0.5, "#dca865"],
];

const smooth = (t: number) => {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

export const buildTaxiLot: LotBuilder = ctx => {
  const n = neglectLevel(ctx.cell.health);
  const pen = createPen(ctx);
  const {parent, mats, rng} = ctx;
  const sc = volumeScale(ctx.cell.total);

  const kw = 1.5 * sc;
  const kd = 1.1 * sc;
  const fz = KIOSK.z + kd / 2; // kiosk window front

  addLotGround(ctx, pen);
  addGroundClutter(ctx, pen, n, [
    [KIOSK.x - kw / 2 - 0.2, KIOSK.x + kw / 2 + 0.2, KIOSK.z - kd / 2 - 0.2, fz + 0.5],
    [SIGN.x - 0.4, SIGN.x + 0.4, SIGN.z - 0.4, SIGN.z + 0.4],
    [CAB.x - 1.2, CAB.x + 1.2, CAB.z - 0.7, CAB.z + 1.0],
    [FHV.x - 1.0, FHV.x + 1.0, FHV.z - 0.6, FHV.z + 0.6],
    [RACK.x - 0.9, RACK.x + 0.9, RACK.z - 0.2, RACK.z + 0.95],
    [-2.4, -1.2, -0.7, 0.3],
    [DISPATCH.x - 0.35, DISPATCH.x + 0.35, DISPATCH.z - 0.35, DISPATCH.z + 0.35],
  ]);

  // Yellow painted kerb line along the rank.
  pen.line(
    [
      [-0.25, GROUND_Y + 0.012, -0.85],
      [2.2, GROUND_Y + 0.012, -0.85],
    ],
    {color: "#f3b62a", width: 0.06, minPx: 1.2, maxPx: 2.6, opacity: 0.9},
  );

  /* TLC office kiosk: cream walls, navy roof, checkered stripe, service window, door. */
  pen.box(kw, 1.1, kd, KIOSK.x, GROUND_Y + 0.55, KIOSK.z, "#fbf8f2");
  pen.box(kw + 0.12, 0.1, kd + 0.12, KIOSK.x, GROUND_Y + 1.15, KIOSK.z, "#2c4174");
  pen.box(kw, 0.1, 0.02, KIOSK.x, GROUND_Y + 0.86, fz + 0.012, "#f3b62a");
  for (let i = 0; i < 14; i += 2) {
    const x0 = KIOSK.x - kw / 2 + 0.06 + i * 0.1;
    pen.seg([x0, GROUND_Y + 0.86, fz + 0.03], [x0 + 0.1, GROUND_Y + 0.86, fz + 0.03], {
      color: "#2b2a27",
      width: 0.08,
      minPx: 1.4,
      maxPx: 3,
      opacity: 0.95,
    });
  }
  pen.box(0.92, 0.42, 0.04, KIOSK.x, GROUND_Y + 0.6, fz + 0.02, "#cfe4f3");
  pen.box(1.0, 0.03, 0.2, KIOSK.x, GROUND_Y + 0.4, fz + 0.1, "#dca865");
  pen.box(0.26, 0.7, 0.04, KIOSK.x + 0.5, GROUND_Y + 0.35, fz + 0.02, "#2f6fbe");
  // Service window, unbroken on the healthy lot.
  pen.seg([KIOSK.x - 0.5, GROUND_Y + 0.62, fz + 0.045], [KIOSK.x + 0.5, GROUND_Y + 0.62, fz + 0.045], {
    color: "#2b2a27",
    width: 0.03,
    minPx: 1,
    maxPx: 2,
    opacity: 0.7,
  });

  // Complaint tickets: a pile on the sill that grows step by step, then spills onto the ground.
  const ticketSteps = [0.2, 0.3, 0.4, 0.5, 0.6];
  ticketSteps.forEach((at, i) => {
    if (n < at) return;
    const col = i % 2 ? "#fbf8f2" : "#eedcbf";
    pen.box(0.4, 0.03, 0.3, KIOSK.x - 0.18 + (i % 2) * 0.05, GROUND_Y + 0.43 + i * 0.03, fz + 0.14, col, (rng() - 0.5) * 0.5);
  });
  if (n >= 0.62) {
    pen.box(0.46, 0.02, 0.34, KIOSK.x + 0.05, GROUND_Y + 0.02, fz + 0.5, "#fbf8f2", 0.2);
    pen.box(0.44, 0.02, 0.32, KIOSK.x - 0.2, GROUND_Y + 0.022, fz + 0.62, "#eedcbf", -0.3);
  }

  // Roll-down shutter, half way: it covers the top half of the window opening (neglect: closed early).
  if (n >= 0.7) {
    pen.box(0.92, 0.21, 0.05, KIOSK.x, GROUND_Y + 0.705, fz + 0.035, "#dca865", 0, "#7a4e25");
    for (const yy of [0.64, 0.69, 0.74]) {
      pen.seg([KIOSK.x - 0.42, GROUND_Y + yy, fz + 0.065], [KIOSK.x + 0.42, GROUND_Y + yy, fz + 0.065], {
        color: "#7a4e25",
        width: 0.03,
        minPx: 1,
        maxPx: 2,
        opacity: 0.9,
      });
    }
  }

  /* Taxi rank sign with a ticking fare counter. */
  const signPole = pen.geo("tlc:sign-pole", () => new THREE.CylinderGeometry(0.035, 0.035, 2.1, 6));
  pen.solid(signPole, SIGN.x, GROUND_Y + 1.05, SIGN.z, "#4a3528");
  pen.box(0.6, 0.5, 0.05, SIGN.x, GROUND_Y + 1.85, SIGN.z, "#f3b62a");
  pen.seg([SIGN.x - 0.2, GROUND_Y + 1.9, SIGN.z + 0.04], [SIGN.x + 0.2, GROUND_Y + 1.9, SIGN.z + 0.04], {
    color: "#2b2a27",
    width: 0.06,
    minPx: 1.2,
    maxPx: 2.6,
  });
  pen.seg([SIGN.x - 0.2, GROUND_Y + 1.8, SIGN.z + 0.04], [SIGN.x + 0.12, GROUND_Y + 1.8, SIGN.z + 0.04], {
    color: "#2b2a27",
    width: 0.06,
    minPx: 1.2,
    maxPx: 2.6,
  });
  pen.box(0.42, 0.22, 0.05, SIGN.x, GROUND_Y + 1.3, SIGN.z + 0.03, "#fbf8f2");

  /* Yellow cab: a group so it can loop around the rank. Local +x is the direction of travel. */
  const cab = new THREE.Group();
  cab.rotation.order = "YXZ"; // yaw last, so the small sag is a side lean in the cab's own frame
  cab.position.set(ctx.lotX + CAB.x, GROUND_Y, ctx.lotZ + CAB.z);
  parent.add(cab);
  const dead = n >= 0.4;
  addHullMesh(cab, pen.geo("tlc:cab-body", () => new THREE.BoxGeometry(1.5, 0.26, 0.72)), mats, "#f3b62a", {
    y: 0.23,
    hullPx: 1.3,
  });
  addHullMesh(cab, pen.geo("tlc:cab-cabin", () => new THREE.BoxGeometry(0.8, 0.26, 0.62)), mats, "#e0a020", {
    x: -0.12,
    y: 0.49,
    hullPx: 1.2,
  });
  addHullMesh(cab, pen.geo("tlc:cab-roof", () => new THREE.BoxGeometry(0.28, 0.1, 0.22)), mats, dead ? "#5d5a54" : "#fbf8f2", {
    x: -0.12,
    y: 0.66,
    hullPx: 1.1,
  });
  const wheelGeo = pen.geo("tlc:wheel", () => {
    const g = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const flatGeo = pen.geo("tlc:wheel-flat", () => {
    const g = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10);
    g.rotateX(Math.PI / 2);
    g.scale(1, 0.55, 1);
    return g;
  });
  for (const u of [-0.5, 0.5]) {
    for (const v of [-0.36, 0.36]) {
      const flat = n >= 0.55 && u > 0 && v > 0; // front-left tyre flat on the parked cab
      addHullMesh(cab, flat ? flatGeo : wheelGeo, mats, "#2b2a27", {x: u, y: flat ? 0.09 : 0.15, z: v, hullPx: 1});
    }
  }

  /* Dark for-hire car, parked square to the kerb and unlit. */
  pen.box(1.5, 0.26, 0.72, FHV.x, GROUND_Y + 0.23, FHV.z, "#3b3a38");
  pen.box(0.8, 0.26, 0.62, FHV.x - 0.12, GROUND_Y + 0.49, FHV.z, "#4a4a4a");
  pen.box(0.28, 0.1, 0.22, FHV.x - 0.12, GROUND_Y + 0.66, FHV.z, "#5d5a54");
  for (const u of [-0.5, 0.5]) {
    for (const v of [-0.36, 0.36]) {
      pen.solid(wheelGeo, FHV.x + u, GROUND_Y + 0.15, FHV.z + v, "#2b2a27");
    }
  }

  /* Dispatcher on the stand, in a navy jacket and yellow cap. */
  const fig = createInspectorFigure(mats, "#2c4174", "#f3b62a", [[DISPATCH.x, DISPATCH.z]], 1000 + Math.floor(rng() * 9000));
  fig.group.position.set(ctx.lotX + DISPATCH.x, GROUND_Y, ctx.lotZ + DISPATCH.z);
  parent.add(fig.group);

  /* Rider queue at the kiosk: riders join as the service falls behind; there is no cab for them. */
  const riderBody = pen.geo("tlc:rider-body", () => new THREE.CylinderGeometry(0.09, 0.11, 0.5, 8));
  const riderHead = pen.geo("tlc:rider-head", () => new THREE.SphereGeometry(0.1, 8, 6));
  for (const [rx, rz, at, coat] of RIDERS) {
    if (n < at) continue;
    pen.solid(riderBody, rx, GROUND_Y + 0.25, rz, coat);
    pen.solid(riderHead, rx, GROUND_Y + 0.6, rz, "#d9a07a");
  }

  /* Lost-property shelf: back panel, two shelves, and the top shelf items. */
  pen.box(1.5, 1.25, 0.05, RACK.x, GROUND_Y + 0.625, RACK.z, "#d8d2c6");
  pen.box(1.5, 0.04, 0.42, RACK.x, GROUND_Y + 0.45, RACK.z + 0.23, "#dca865");
  pen.box(1.5, 0.04, 0.42, RACK.x, GROUND_Y + 0.92, RACK.z + 0.23, "#dca865");
  const umbHandle = pen.geo("tlc:umb-handle", () => new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5));
  const umbCanopy = pen.geo("tlc:umb-canopy", () => new THREE.SphereGeometry(0.14, 8, 5));
  pen.solid(umbHandle, RACK.x + 0.55, GROUND_Y + 1.1, RACK.z + 0.25, "#2b2a27");
  pen.solid(umbCanopy, RACK.x + 0.55, GROUND_Y + 1.28, RACK.z + 0.25, "#2c4174", {sy: 0.45});
  pen.box(0.28, 0.2, 0.14, RACK.x + 0.12, GROUND_Y + 1.03, RACK.z + 0.25, "#c44536");
  pen.box(0.08, 0.14, 0.02, RACK.x - 0.45, GROUND_Y + 1.0, RACK.z + 0.3, "#2b2a27");
  pen.box(0.36, 0.22, 0.2, RACK.x - 0.3, GROUND_Y + 0.56, RACK.z + 0.25, "#2c4174");
  pen.box(0.3, 0.2, 0.2, RACK.x + 0.3, GROUND_Y + 0.55, RACK.z + 0.25, "#eedcbf");

  // Overflow onto the ground in front of the shelf (neglect).
  const spill = pen.geo("tlc:umb-spill", () => new THREE.SphereGeometry(0.16, 8, 5));
  if (n >= 0.4) pen.solid(spill, RACK.x - 0.7, GROUND_Y + 0.05, RACK.z + 0.78, "#c44536", {sy: 0.4, ry: 0.4});
  if (n >= 0.5) pen.solid(spill, RACK.x - 0.2, GROUND_Y + 0.05, RACK.z + 0.92, "#2c4174", {sy: 0.4, ry: -0.3});
  if (n >= 0.6) pen.box(0.42, 0.24, 0.26, RACK.x - 0.5, GROUND_Y + 0.12, RACK.z + 1.25, "#4a3528", 0.3);

  /* Animator: calm motion when healthy, emergency flashers and a waving dispatcher. */
  const roofY = GROUND_Y + 0.72;
  const sagAmount = smooth((n - 0.5) / 0.2) * 0.05;
  return (t, dyn, s) => {
    // The cab pulls out of the rank and back, eased at each end; it stops for good as neglect rises.
    const amp = 1 - smooth((n - 0.25) / 0.3);
    const a = t * 0.35;
    const cx = CAB.x + 0.8 * amp * (1 - Math.cos(a)) * 0.5;
    const cz = CAB.z;
    cab.position.set(ctx.lotX + cx, GROUND_Y, ctx.lotZ + cz);
    cab.rotation.set(sagAmount, 0, 0);

    // A ticket lifts and settles on the complaint pile (neglect, drawn as a short stroke).
    if (n >= 0.25) {
      const [tx, tz] = worldXZ(ctx, KIOSK.x - 0.1, fz + 0.14, s);
      const lift = 0.5 + 0.5 * Math.sin(t * 2.3);
      dyn.addSegment([tx - 0.06 * s, GROUND_Y + 0.6 + 0.04 * lift, tz], [tx + 0.06 * s, GROUND_Y + 0.62 + 0.1 * lift, tz], {
        color: "#fbf8f2",
        width: 0.05,
        minPx: 1.2,
        maxPx: 2.6,
        opacity: 0.95,
      });
    }

    // TAXI roof light blinks slowly, with short rays, while the lot is healthy.
    if (n < 0.4 && Math.floor(t * 1.6) % 2 === 0) {
      const [gx, gz] = worldXZ(ctx, cx - 0.12, cz, s);
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        const c = Math.cos(ang);
        const si = Math.sin(ang);
        dyn.addSegment([gx + c * 0.12 * s, roofY + 0.04, gz + si * 0.12 * s], [gx + c * 0.26 * s, roofY + 0.07, gz + si * 0.26 * s], {
          color: "#f3b62a",
          width: 0.07,
          minPx: 2,
          maxPx: 4,
          opacity: 0.95,
          taper: 0.2,
        });
      }
    }

    // Dispatcher waves; the wave stops as the lot neglects.
    const wave = THREE.MathUtils.clamp(1 - n * 1.3, 0, 1);
    fig.armR.rotation.z = wave * (2.4 + 0.35 * Math.sin(t * 5.5));

    // Fare counter on the rank sign ticks every half second.
    if (n < 0.5) {
      const step = Math.floor(t * 2) % 8;
      const len = 0.05 + step * 0.035;
      const [mx, mz] = worldXZ(ctx, SIGN.x - 0.15, SIGN.z + 0.06, s);
      dyn.addSegment([mx, GROUND_Y + 1.3, mz], [mx + len * s, GROUND_Y + 1.3, mz], {
        color: "#4f6a33",
        width: 0.05,
        minPx: 1.2,
        maxPx: 2.6,
        opacity: 0.95,
      });
    }

    // Emergency flashers on the parked, broken-down cab (neglect only).
    if (n >= 0.55 && Math.floor(t * 2.4) % 2 === 0) {
      for (const sgn of [-1, 1]) {
        const [fx, fz2] = worldXZ(ctx, CAB.x + 0.76, CAB.z + sgn * 0.3, s);
        dyn.addSegment([fx, GROUND_Y + 0.3, fz2], [fx, GROUND_Y + 0.46, fz2], {
          color: "#f3a52a",
          width: 0.1,
          minPx: 2,
          maxPx: 4.5,
          opacity: 1,
          taper: 0,
        });
      }
    }
  };
};
