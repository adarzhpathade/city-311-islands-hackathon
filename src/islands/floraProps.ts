// Original Miniature Storybook Builders for City 311 Islands:
// Multi-clump gouache trees, multi-petal flowers, overgrown weeds & fallen branches,
// raised wooden beds, cobbled square with bunting & lanterns, pond, shed, well, and
// walking miniature city inspectors.

import * as THREE from "three";
import type {GouacheMaterialLibrary} from "./gouacheMaterials";
import type {StrokeBatch} from "./strokeBatch";

export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export interface InspectorWalker {
  group: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  waypoints: Array<[number, number]>;
  wpIndex: number;
  speed: number;
  pauseTimer: number;
  phase: number;
}

/** Helper: adds a gouache mesh + optional constant-pixel back-face outline hull. */
export function addHullMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mats: GouacheMaterialLibrary,
  color: string,
  opts: {
    x?: number;
    y?: number;
    z?: number;
    rx?: number;
    ry?: number;
    rz?: number;
    sx?: number;
    sy?: number;
    sz?: number;
    flat?: boolean;
    shade?: number;
    hullPx?: number;
    hullColor?: string;
    swayAmp?: number;
    swayBaseY?: number;
  } = {},
): THREE.Mesh {
  const mat = mats.surface({
    color,
    flat: opts.flat ?? false,
    shade: opts.shade ?? 0.58,
    swayAmp: opts.swayAmp ?? 0,
    swayBaseY: opts.swayBaseY ?? 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  if (opts.sx || opts.sy || opts.sz) {
    mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  }

  if ((opts.hullPx ?? 1.35) > 0) {
    const hull = new THREE.Mesh(
      geo,
      mats.outlineHull(
        opts.hullPx ?? 1.35,
        opts.hullColor ?? "#4a3528",
        opts.swayAmp ?? 0,
        opts.swayBaseY ?? 0,
      ),
    );
    hull.layers.set(1); // Do not cast bulky hull into sun shadow map
    mesh.add(hull);
  }

  parent.add(mesh);
  return mesh;
}

/** Helper: adds a flat architectural box/extrusion and rules its crisp edges into the StrokeBatch. */
export function addRuledMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  color: string,
  pos: [number, number, number],
  opts: {
    ry?: number;
    lineColor?: string;
    lineWidth?: number;
    shade?: number;
    thresholdDeg?: number;
    swayAmp?: number;
  } = {},
): THREE.Mesh {
  const mat = mats.surface({
    color,
    flat: true,
    shade: opts.shade ?? 0.65,
    swayAmp: opts.swayAmp ?? 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (opts.ry) mesh.rotation.y = opts.ry;
  parent.add(mesh);

  strokes.addGeometryEdges(geo, pos, {
    color: opts.lineColor ?? "#4a3528",
    width: opts.lineWidth ?? 0.045,
    minPx: 1.05,
    maxPx: 2.4,
    rotY: opts.ry ?? 0,
    thresholdDeg: opts.thresholdDeg ?? 25,
    overshoot: 0.025,
  });
  return mesh;
}

/** Builds a wooden raised garden bed with wood-grain hatches, corner posts, and furrowed soil. */
export function buildRaisedBed(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  cx: number,
  cz: number,
  bedW: number,
  rng: () => number,
): {soilY: number} {
  const wallH = 0.36;
  const t = 0.14;

  const nsGeo = new THREE.BoxGeometry(bedW, wallH, t);
  const ewGeo = new THREE.BoxGeometry(t, wallH, bedW - t * 2);

  addRuledMesh(parent, nsGeo, mats, strokes, "#dca865", [cx, wallH / 2, cz - bedW / 2 + t / 2], {
    lineColor: "#7a4e25",
  });
  addRuledMesh(parent, nsGeo, mats, strokes, "#dca865", [cx, wallH / 2, cz + bedW / 2 - t / 2], {
    lineColor: "#7a4e25",
  });
  addRuledMesh(parent, ewGeo, mats, strokes, "#d49c57", [cx - bedW / 2 + t / 2, wallH / 2, cz], {
    lineColor: "#7a4e25",
  });
  addRuledMesh(parent, ewGeo, mats, strokes, "#d49c57", [cx + bedW / 2 - t / 2, wallH / 2, cz], {
    lineColor: "#7a4e25",
  });

  // Wood-grain strokes along the front-facing plank boards
  for (const sideZ of [cz + bedW / 2 + 0.008]) {
    for (let k = 0; k < 3; k++) {
      const y = 0.09 + k * 0.1;
      const x0 = cx - bedW * 0.42 + rng() * 0.2;
      const x1 = cx + bedW * 0.42 - rng() * 0.2;
      strokes.addSegment([x0, y, sideZ], [x1, y, sideZ], {
        color: "#9e6936",
        width: 0.03,
        minPx: 0.9,
        maxPx: 2.0,
        opacity: 0.65,
      });
    }
  }

  // 4 sturdy corner posts
  const postGeo = new THREE.BoxGeometry(0.18, wallH + 0.11, 0.18);
  const off = bedW / 2 - 0.05;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addRuledMesh(
        parent,
        postGeo,
        mats,
        strokes,
        "#c48849",
        [cx + sx * off, (wallH + 0.11) / 2, cz + sz * off],
        {lineColor: "#6e431e"},
      );
    }
  }

  // Dark tilled soil + subtle furrow rows
  const inner = bedW - t * 1.9;
  const soilY = wallH - 0.04;
  const soilGeo = new THREE.BoxGeometry(inner, 0.06, inner);
  const soilMesh = new THREE.Mesh(
    soilGeo,
    mats.surface({color: "#6b4630", flat: true, shade: 0.35}),
  );
  soilMesh.position.set(cx, soilY - 0.03, cz);
  parent.add(soilMesh);

  for (let r = -2; r <= 2; r++) {
    const zRow = cz + (r / 2.6) * (inner * 0.44);
    strokes.addSegment(
      [cx - inner * 0.42, soilY + 0.015, zRow],
      [cx + inner * 0.42, soilY + 0.015, zRow],
      {color: "#4a2d1c", width: 0.045, minPx: 0.9, maxPx: 2.2, opacity: 0.65, seed: rng() * 50},
    );
  }

  return {soilY};
}

const PETAL_PALETTE = [
  "#f46c48", // coral
  "#ffd640", // butter
  "#e8466f", // rose
  "#4fb2ee", // sky
  "#b590ec", // lilac
  "#ff9e1c", // marigold
  "#4fcfac", // mint
  "#f79cb3", // blush
  "#ee3a2b", // poppy
  "#fff4d8", // cream
];

/** Plants a rich gouache flower or shrub at (x, y, z) inside a healthy bed! */
export function plantHealthyBloom(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  x: number,
  y: number,
  z: number,
  kindIdx: number,
  rng: () => number,
): [number, number, number] {
  const petalCol = PETAL_PALETTE[(kindIdx + Math.floor(rng() * PETAL_PALETTE.length)) % PETAL_PALETTE.length];
  const leanX = (rng() - 0.5) * 0.14;
  const leanZ = (rng() - 0.5) * 0.14;
  const kind = kindIdx % 5;

  if (kind === 0) {
    // Tall Golden Sunflower with radial petals & espresso seed disc
    const h = 0.85 + rng() * 0.32;
    const top: [number, number, number] = [x + leanX, y + h, z + leanZ];
    strokes.addPolyline(
      [
        [x, y, z],
        [x + leanX * 0.45, y + h * 0.5, z + leanZ * 0.45],
        top,
      ],
      {color: "#468232", width: 0.065, minPx: 1.5, maxPx: 4.5, sway: 0.55, taper: 0.2, seed: rng() * 90},
    );
    // Broad leaves
    for (const dir of [-1, 1]) {
      strokes.addSegment(
        [x + leanX * 0.3, y + h * 0.38, z + leanZ * 0.3],
        [x + dir * 0.24, y + h * 0.48, z + dir * 0.12],
        {color: "#6db046", width: 0.12, minPx: 2.0, maxPx: 6.5, sway: 0.45, taper: 0.75},
      );
    }
    // Radial sunflower petals
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * Math.PI * 2;
      const px = Math.cos(a) * 0.24;
      const py = Math.sin(a) * 0.18;
      strokes.addSegment(
        top,
        [top[0] + px, top[1] + py * 0.55 + 0.04, top[2] - px * 0.35],
        {color: "#ffd640", width: 0.11, minPx: 1.8, maxPx: 6.0, sway: 0.65, taper: 0.65},
        0.95,
      );
    }
    // Seed centre
    const discGeo = new THREE.SphereGeometry(0.11, 8, 7);
    addHullMesh(parent, discGeo, mats, "#5e3820", {
      x: top[0],
      y: top[1] + 0.02,
      z: top[2],
      sy: 0.75,
      hullPx: 1.1,
      swayAmp: 0.65,
      swayBaseY: y,
    });
    return top;
  }

  if (kind === 1) {
    // Lush Hydrangea / Rose Bush with clustered blooms
    const r = 0.28 + rng() * 0.09;
    const bushGeo = new THREE.SphereGeometry(r, 10, 8);
    addHullMesh(parent, bushGeo, mats, "#6cb350", {
      x,
      y: y + r * 0.68,
      z,
      sy: 0.82,
      hullPx: 1.25,
      hullColor: "#3a6629",
      swayAmp: 0.35,
      swayBaseY: y,
    });
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + rng();
      const bx = x + Math.cos(a) * r * 0.68;
      const bz = z + Math.sin(a) * r * 0.68;
      const by = y + r * (0.85 + rng() * 0.45);
      strokes.addSegment(
        [bx - 0.05, by, bz + 0.03],
        [bx + 0.05, by + 0.04, bz - 0.03],
        {color: petalCol, width: 0.13, minPx: 2.2, maxPx: 7.5, sway: 0.3, taper: 0.4},
        0.5,
      );
    }
    return [x, y + r * 1.2, z];
  }

  if (kind === 2) {
    // Lavender / Foxglove Tall Spikes (3 clustered stems)
    const spikeCol = pick(["#b590ec", "#7b55dc", "#4b80e6", "#e8466f"], rng);
    let topH = 0.6;
    for (let s = 0; s < 3; s++) {
      const ox = (s - 1) * 0.1 + (rng() - 0.5) * 0.06;
      const oz = (rng() - 0.5) * 0.12;
      const h = 0.55 + rng() * 0.28;
      topH = Math.max(topH, h);
      strokes.addSegment([x + ox * 0.4, y, z + oz * 0.4], [x + ox, y + h, z + oz], {
        color: "#4c8a34",
        width: 0.04,
        minPx: 1.1,
        maxPx: 3.0,
        sway: 0.55,
      });
      for (let d = 0; d < 4; d++) {
        const fy = y + h * (0.48 + d * 0.14);
        strokes.addSegment(
          [x + ox - 0.04, fy, z + oz],
          [x + ox + 0.04, fy + 0.04, z + oz],
          {color: spikeCol, width: 0.095, minPx: 1.8, maxPx: 5.5, sway: 0.6, taper: 0.45},
          0.75,
        );
      }
    }
    return [x, y + topH, z];
  }

  // Tulip / Daisy / Cosmos Blossom
  const h = 0.46 + rng() * 0.26;
  const head: [number, number, number] = [x + leanX, y + h, z + leanZ];
  strokes.addSegment([x, y, z], head, {
    color: "#4c8a34",
    width: 0.045,
    minPx: 1.2,
    maxPx: 3.2,
    sway: 0.5,
  });
  strokes.addSegment(
    [x, y + h * 0.25, z],
    [x + (rng() > 0.5 ? 0.16 : -0.16), y + h * 0.45, z + 0.08],
    {color: "#74b546", width: 0.08, minPx: 1.5, maxPx: 4.5, sway: 0.4, taper: 0.8},
  );
  // 5 petals + sunny center dab
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    strokes.addSegment(
      head,
      [head[0] + Math.cos(a) * 0.15, head[1] + 0.05 + Math.sin(a) * 0.06, head[2] + Math.sin(a) * 0.13],
      {color: petalCol, width: 0.105, minPx: 1.9, maxPx: 6.0, sway: 0.55, taper: 0.55},
      0.85,
    );
  }
  strokes.addSegment(
    [head[0] - 0.02, head[1] + 0.06, head[2]],
    [head[0] + 0.02, head[1] + 0.08, head[2]],
    {color: "#ffc928", width: 0.08, minPx: 1.6, maxPx: 4.5, sway: 0.55},
    0.9,
  );
  return head;
}

/** Plants overgrown tangled weeds, wilted stalks, or fallen tree branches in neglected/aging beds! */
export function plantNeglectedScrub(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  x: number,
  y: number,
  z: number,
  severe: boolean,
  rng: () => number,
): void {
  const weedColors = severe
    ? ["#c44536", "#d9623b", "#8f5432", "#a8411f"]
    : ["#e0a020", "#c98b27", "#8a9946", "#b8792c"];

  // Tangled crooked bramble stalks
  const blades = severe ? 5 : 3;
  for (let b = 0; b < blades; b++) {
    const ang = rng() * Math.PI * 2;
    const reach = 0.22 + rng() * 0.24;
    const h = 0.28 + rng() * 0.34;
    const mid: [number, number, number] = [
      x + Math.cos(ang) * reach * 0.55,
      y + h * 0.72,
      z + Math.sin(ang) * reach * 0.55,
    ];
    // Drooping tip bends back downward
    const tip: [number, number, number] = [
      x + Math.cos(ang) * reach,
      y + h * (severe ? 0.38 : 0.85),
      z + Math.sin(ang) * reach,
    ];
    strokes.addPolyline([[x, y, z], mid, tip], {
      color: pick(weedColors, rng),
      width: 0.06,
      minPx: 1.3,
      maxPx: 4.2,
      sway: 0.48,
      taper: 0.85,
      seed: rng() * 100,
    });
  }

  // Occasional wilted dry scrub clump
  if (rng() > 0.45) {
    const lumpGeo = new THREE.DodecahedronGeometry(0.18 + rng() * 0.07, 0);
    addHullMesh(parent, lumpGeo, mats, severe ? "#b85233" : "#d69e2e", {
      x,
      y: y + 0.13,
      z,
      sy: 0.7,
      ry: rng() * 3,
      hullPx: 1.15,
      swayAmp: 0.3,
      swayBaseY: y,
    });
  }
}

/** Builds a fallen broken tree limb across a severely backlogged plot (e.g., Parks 63 damaged/overgrown trees). */
export function addFallenTreeBranch(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  cx: number,
  y: number,
  cz: number,
  len: number,
  rotY: number,
): void {
  const trunkGeo = new THREE.CylinderGeometry(0.075, 0.13, len, 7);
  trunkGeo.rotateZ(Math.PI / 2 - 0.08);
  const mesh = new THREE.Mesh(
    trunkGeo,
    mats.surface({color: "#7a4e2d", flat: false, shade: 0.65}),
  );
  mesh.position.set(cx, y + 0.11, cz);
  mesh.rotation.y = rotY;
  const trunkHull = new THREE.Mesh(trunkGeo, mats.outlineHull(1.3, "#4a3528"));
  trunkHull.layers.set(1);
  mesh.add(trunkHull);
  parent.add(mesh);

  // Broken twig forks sticking up from the fallen log
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  for (const off of [-0.28 * len, 0.18 * len]) {
    const bx = cx + off * c;
    const bz = cz - off * s;
    strokes.addPolyline(
      [
        [bx, y + 0.14, bz],
        [bx + 0.14 * s, y + 0.42, bz + 0.14 * c],
        [bx + 0.25 * s, y + 0.56, bz + 0.25 * c],
      ],
      {color: "#5c3920", width: 0.05, minPx: 1.2, maxPx: 3.4, taper: 0.85, sway: 0.2},
    );
  }
}

/** Multi-clump storybook gouache tree (oak, blossom, pine, or birch). */
export function buildStorybookTree(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  kind: "oak" | "blossom" | "pine" | "birch",
  x: number,
  z: number,
  scale: number,
  rng: () => number,
): void {
  if (kind === "pine") {
    const trunkGeo = new THREE.CylinderGeometry(0.11 * scale, 0.18 * scale, 1.15 * scale, 7);
    addHullMesh(parent, trunkGeo, mats, "#7c5233", {x, y: 0.55 * scale, z, hullPx: 1.25});
    for (let tier = 0; tier < 4; tier++) {
      const t = tier / 3;
      const coneGeo = new THREE.ConeGeometry((1.28 - 0.68 * t) * scale, (1.42 - 0.25 * t) * scale, 10);
      addHullMesh(parent, coneGeo, mats, tier % 2 === 0 ? "#558c42" : "#6ba148", {
        x: x + (rng() - 0.5) * 0.08 * scale,
        y: (1.15 + t * 1.75) * scale,
        z: z + (rng() - 0.5) * 0.08 * scale,
        hullPx: 1.35,
        hullColor: "#335928",
        swayAmp: 0.28,
        swayBaseY: 0,
      });
    }
    return;
  }

  const barkCol = kind === "birch" ? "#efeae0" : "#825636";
  const trunkH = (kind === "birch" ? 2.3 : 1.85) * scale;
  const trunkGeo = new THREE.CylinderGeometry(0.11 * scale, 0.21 * scale, trunkH, 8);
  addHullMesh(parent, trunkGeo, mats, barkCol, {x, y: trunkH / 2, z, hullPx: 1.3});

  if (kind === "birch") {
    for (let m = 0; m < 4; m++) {
      const my = (0.4 + m * 0.42) * scale;
      strokes.addSegment([x - 0.1 * scale, my, z + 0.12 * scale], [x + 0.08 * scale, my, z + 0.12 * scale], {
        color: "#4a3528",
        width: 0.04,
        minPx: 1.0,
        maxPx: 2.5,
      });
    }
  }

  const mainCol = kind === "blossom" ? "#f4aab8" : kind === "birch" ? "#8cc45a" : "#6cb350";
  const altCol = kind === "blossom" ? "#f8c8d2" : "#86b04e";
  const hullCol = kind === "blossom" ? "#9e3f5c" : "#36632a";

  const clumps: Array<[number, number, number, number, string]> = [
    [0, 2.55, 0, 1.02, mainCol],
    [0.18, 3.18, -0.12, 0.74, altCol],
    [-0.62, 2.35, 0.35, 0.66, altCol],
    [0.65, 2.32, 0.28, 0.64, mainCol],
    [0.05, 2.42, -0.66, 0.62, mainCol],
  ];

  for (const [ox, oy, oz, r, col] of clumps) {
    const spGeo = new THREE.SphereGeometry(r * scale, 12, 9);
    addHullMesh(parent, spGeo, mats, col, {
      x: x + ox * scale,
      y: oy * scale,
      z: z + oz * scale,
      sy: 0.86,
      hullPx: 1.35,
      hullColor: hullCol,
      swayAmp: 0.32,
      swayBaseY: 0,
    });
  }

  // Painterly leaf or blossom dabs across the sun-facing side of the crown
  for (let d = 0; d < 10; d++) {
    const a = (rng() - 0.5) * 2.4 + Math.PI * 0.25;
    const rad = (0.85 + rng() * 0.35) * scale;
    const px = x + Math.cos(a) * rad;
    const pz = z + Math.sin(a) * rad;
    const py = (2.15 + rng() * 1.05) * scale;
    strokes.addSegment(
      [px - 0.06, py, pz + 0.04],
      [px + 0.06, py + 0.05, pz - 0.04],
      {
        color: kind === "blossom" ? (d % 2 ? "#ffffff" : "#cf4a7f") : d % 2 ? "#3f7f45" : "#a7d96c",
        width: 0.13 * scale,
        minPx: 1.8,
        maxPx: 6.0,
        sway: 0.35,
        taper: 0.5,
      },
      0.85,
    );
  }
}

/** Wooden park bench + iron legs. */
export function buildParkBench(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  x: number,
  z: number,
  rotY = 0,
): void {
  const seatGeo = new THREE.BoxGeometry(1.55, 0.08, 0.46);
  const backGeo = new THREE.BoxGeometry(1.55, 0.38, 0.07);
  const legGeo = new THREE.BoxGeometry(0.09, 0.42, 0.42);
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);

  addRuledMesh(parent, seatGeo, mats, strokes, "#d69c5c", [x, 0.42, z], {ry: rotY});
  addRuledMesh(parent, backGeo, mats, strokes, "#d69c5c", [x + 0.2 * s, 0.72, z - 0.2 * c], {ry: rotY});
  for (const side of [-0.65, 0.65]) {
    addRuledMesh(
      parent,
      legGeo,
      mats,
      strokes,
      "#4a3528",
      [x + side * c, 0.21, z - side * s],
      {ry: rotY},
    );
  }
}

/** Builds the Grand Central Borough Square: cobbles, giant oak, hanging lanterns, street lamps, bunting, benches, 311 kiosk. */
export function buildBoroughSquare(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  accentHex: string,
  rng: () => number,
): void {
  const sqR = 5.2;
  const plazaGeo = new THREE.CylinderGeometry(sqR, sqR + 0.08, 0.07, 36);
  addRuledMesh(parent, plazaGeo, mats, strokes, "#dfd8cc", [0, 0.035, 0], {
    lineColor: "#8c8275",
    thresholdDeg: 35,
  });

  // Cobblestone dash marks across the circular plaza
  for (let i = 0; i < 65; i++) {
    const a = rng() * Math.PI * 2;
    const r = 1.6 + Math.sqrt(rng()) * (sqR - 1.9);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    strokes.addSegment([cx - 0.14, 0.085, cz], [cx + 0.14, 0.085, cz + 0.04], {
      color: i % 2 ? "#b8afa0" : "#ede7dc",
      width: 0.08,
      minPx: 1.2,
      maxPx: 3.5,
      opacity: 0.75,
    });
  }

  // Grand central landmark tree (scaled 1.55x)
  buildStorybookTree(parent, mats, strokes, "oak", 0, 0, 1.58, rng);

  // Circular bench ring around the central trunk
  const ringSegGeo = new THREE.BoxGeometry(0.72, 0.38, 0.32);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addRuledMesh(
      parent,
      ringSegGeo,
      mats,
      strokes,
      "#dca865",
      [Math.cos(a) * 1.28, 0.22, Math.sin(a) * 1.28],
      {ry: -a + Math.PI / 2, lineColor: "#7a4e25"},
    );
  }

  // 4 Vintage Lamp Posts + Colorful Bunting Pennants strung to the grand tree!
  const lampCoords: Array<[number, number]> = [
    [3.35, 3.35],
    [-3.35, 3.35],
    [3.35, -3.35],
    [-3.35, -3.35],
  ];
  const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.1, 7);
  const bulbGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const flagGeo = new THREE.ConeGeometry(0.14, 0.26, 3);
  flagGeo.rotateX(Math.PI);

  for (const [lx, lz] of lampCoords) {
    addHullMesh(parent, postGeo, mats, "#4a3528", {x: lx, y: 1.55, z: lz, hullPx: 0.9});
    addHullMesh(parent, bulbGeo, mats, "#ffe07d", {x: lx, y: 3.2, z: lz, hullPx: 1.25});

    // Sagging catenary bunting cord from lamp to central tree canopy
    const cordPts: Array<[number, number, number]> = [];
    const tx = lx * 0.38;
    const tz = lz * 0.38;
    const steps = 9;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const px = lx + (tx - lx) * t;
      const pz = lz + (tz - lz) * t;
      const py = 3.05 + (3.85 - 3.05) * t - Math.sin(t * Math.PI) * 0.45;
      cordPts.push([px, py, pz]);

      if (k > 0 && k < steps) {
        addHullMesh(parent, flagGeo, mats, k % 2 === 0 ? accentHex : "#fff4d8", {
          x: px,
          y: py - 0.13,
          z: pz,
          hullPx: 0.9,
          swayAmp: 0.4,
          swayBaseY: 2.5,
        });
      }
    }
    strokes.addPolyline(cordPts, {color: "#4a3528", width: 0.025, minPx: 1.0, maxPx: 2.0, sway: 0.22});
  }

  // Hanging glowing lanterns under the tree branches
  const lanternGeo = new THREE.SphereGeometry(0.16, 9, 7);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const lx = Math.cos(a) * 2.15;
    const lz = Math.sin(a) * 2.15;
    strokes.addSegment([lx, 3.45, lz], [lx, 2.95, lz], {
      color: "#4a3528",
      width: 0.02,
      minPx: 0.9,
      maxPx: 1.8,
    });
    addHullMesh(parent, lanternGeo, mats, i % 2 === 0 ? accentHex : "#ffd640", {
      x: lx,
      y: 2.82,
      z: lz,
      sy: 1.18,
      hullPx: 1.15,
      swayAmp: 0.35,
      swayBaseY: 2.4,
    });
  }

  // Park benches & NYC 311 blue/jade call kiosk
  buildParkBench(parent, mats, strokes, 4.05, 0, Math.PI / 2);
  buildParkBench(parent, mats, strokes, 0, 4.05, 0);

  const kioskBody = new THREE.CylinderGeometry(0.26, 0.26, 1.08, 12);
  const kioskCap = new THREE.SphereGeometry(0.27, 12, 8);
  addHullMesh(parent, kioskBody, mats, "#2f6fbe", {x: 2.25, y: 0.54, z: 3.85, hullPx: 1.25});
  addHullMesh(parent, kioskCap, mats, "#2f6fbe", {x: 2.25, y: 1.08, z: 3.85, sy: 0.55, hullPx: 1.25});
}

/** Compact central plaza for all5 islands: cobble circle, moderate oak tree, lamp posts, benches, 311 kiosk. */
export function buildCompactBoroughSquare(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  accentHex: string,
  cobbleHex: string,
  rng: () => number,
): void {
  const sqR = 3.15;
  const plazaGeo = new THREE.CylinderGeometry(sqR, sqR + 0.06, 0.07, 24);
  addRuledMesh(parent, plazaGeo, mats, strokes, cobbleHex, [0, 0.035, 0], {
    lineColor: "#8c8275",
    thresholdDeg: 35,
  });

  // Cobblestone dash marks
  for (let i = 0; i < 28; i++) {
    const a = rng() * Math.PI * 2;
    const r = 1.0 + Math.sqrt(rng()) * (sqR - 1.2);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    strokes.addSegment([cx - 0.11, 0.085, cz], [cx + 0.11, 0.085, cz + 0.03], {
      color: i % 2 ? "#b8afa0" : "#ede7dc",
      width: 0.07,
      minPx: 1.1,
      maxPx: 3.0,
      opacity: 0.72,
    });
  }

  // Scaled central oak landmark so it anchors the plaza without hiding rear lots
  buildStorybookTree(parent, mats, strokes, "oak", 0, 0, 1.08, rng);

  // 4 lamp posts with bunting strung to the oak canopy
  const lampCoords: Array<[number, number]> = [
    [2.1, 2.1],
    [-2.1, 2.1],
    [2.1, -2.1],
    [-2.1, -2.1],
  ];
  const postGeo = new THREE.CylinderGeometry(0.05, 0.07, 2.25, 6);
  const bulbGeo = new THREE.SphereGeometry(0.17, 8, 6);
  const flagGeo = new THREE.ConeGeometry(0.11, 0.2, 3);
  flagGeo.rotateX(Math.PI);

  for (const [lx, lz] of lampCoords) {
    addHullMesh(parent, postGeo, mats, "#4a3528", {x: lx, y: 1.12, z: lz, hullPx: 0.9});
    addHullMesh(parent, bulbGeo, mats, "#ffe07d", {x: lx, y: 2.32, z: lz, hullPx: 1.2});

    const cordPts: Array<[number, number, number]> = [];
    const tx = lx * 0.36;
    const tz = lz * 0.36;
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const px = lx + (tx - lx) * t;
      const pz = lz + (tz - lz) * t;
      const py = 2.2 + (2.75 - 2.2) * t - Math.sin(t * Math.PI) * 0.28;
      cordPts.push([px, py, pz]);
      if (k > 0 && k < steps && k % 2 === 1) {
        addHullMesh(parent, flagGeo, mats, accentHex, {
          x: px,
          y: py - 0.1,
          z: pz,
          hullPx: 0.85,
          swayAmp: 0.35,
          swayBaseY: 1.8,
        });
      }
    }
    strokes.addPolyline(cordPts, {color: "#4a3528", width: 0.022, minPx: 0.9, maxPx: 1.8, sway: 0.2});
  }

  // Two small benches + 311 kiosk
  buildParkBench(parent, mats, strokes, 2.35, 0, Math.PI / 2);
  buildParkBench(parent, mats, strokes, 0, 2.35, 0);

  const kioskBody = new THREE.CylinderGeometry(0.2, 0.2, 0.85, 10);
  const kioskCap = new THREE.SphereGeometry(0.21, 10, 6);
  addHullMesh(parent, kioskBody, mats, accentHex, {x: 1.45, y: 0.42, z: 2.35, hullPx: 1.2});
  addHullMesh(parent, kioskCap, mats, accentHex, {x: 1.45, y: 0.85, z: 2.35, sy: 0.55, hullPx: 1.2});
}

/** Builds a countryside lily-pad pond with river stones & swaying cattail reeds. */
export function buildCountryPond(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  rng: () => number,
): void {
  const pts: THREE.Vector2[] = [];
  const ring3D: Array<[number, number]> = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const wob = 0.88 + 0.12 * Math.sin(a * 3 + 1.2) + 0.06 * Math.cos(a * 5);
    const px = Math.cos(a) * rx * wob;
    const pz = Math.sin(a) * rz * wob;
    pts.push(new THREE.Vector2(px, -pz));
    ring3D.push([cx + px, cz + pz]);
  }
  const shape = new THREE.Shape(pts);
  const waterGeo = new THREE.ExtrudeGeometry(shape, {depth: 0.04, bevelEnabled: false});
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(
    waterGeo,
    mats.surface({color: "#86d2ea", flat: true, shade: 0.15}),
  );
  waterMesh.position.set(cx, 0.02, cz);
  parent.add(waterMesh);

  // Drifting water highlight ripples on the pond
  for (let w = 0; w < 5; w++) {
    const wx = cx + (rng() - 0.5) * rx * 0.9;
    const wz = cz + (rng() - 0.5) * rz * 0.9;
    strokes.addSegment([wx - 0.35, 0.075, wz], [wx + 0.35, 0.075, wz], {
      color: w % 2 ? "#ffffff" : "#4da6db",
      width: 0.055,
      minPx: 1.1,
      maxPx: 3.0,
      sway: -0.14,
      seed: w * 3.1,
    });
  }

  // Smooth river stones & cattail reeds around the back bank
  const stoneGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const padGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.025, 10);
  ring3D.forEach(([px, pz], idx) => {
    if (idx % 2 === 0) {
      addHullMesh(parent, stoneGeo, mats, idx % 4 === 0 ? "#cfc8bc" : "#ddd6cb", {
        x: px,
        y: 0.06,
        z: pz,
        sy: 0.58,
        sx: 0.9 + rng() * 0.35,
        hullPx: 1.0,
      });
    }
    if (idx >= 12 && idx <= 21) {
      const h = 0.85 + rng() * 0.45;
      const rxReed = px + (px - cx) * 0.12;
      const rzReed = pz + (pz - cz) * 0.12;
      strokes.addSegment([rxReed, 0.04, rzReed], [rxReed + 0.06, h, rzReed], {
        color: "#4a7c38",
        width: 0.035,
        minPx: 1.0,
        maxPx: 2.5,
        sway: 0.55,
      });
      strokes.addSegment([rxReed + 0.045, h * 0.72, rzReed], [rxReed + 0.058, h * 0.92, rzReed], {
        color: "#6e4226",
        width: 0.085,
        minPx: 1.6,
        maxPx: 4.5,
        sway: 0.55,
        taper: 0.35,
      });
    }
  });

  // Lily pads + tiny pink lotus bloom
  for (let l = 0; l < 3; l++) {
    const lx = cx + (rng() - 0.5) * rx * 0.8;
    const lz = cz + (rng() - 0.5) * rz * 0.8;
    addHullMesh(parent, padGeo, mats, "#74a847", {x: lx, y: 0.07, z: lz, hullPx: 0.9});
    if (l === 0) {
      strokes.addSegment([lx - 0.03, 0.12, lz], [lx + 0.03, 0.15, lz], {
        color: "#f48ca4",
        width: 0.11,
        minPx: 2.0,
        maxPx: 5.5,
      });
    }
  }
}

/** Cozy gabled garden shed + stone wishing well for countryside corner lots. */
export function buildGardenShed(
  parent: THREE.Object3D,
  mats: GouacheMaterialLibrary,
  strokes: StrokeBatch,
  cx: number,
  cz: number,
): void {
  const walls = new THREE.BoxGeometry(2.3, 1.65, 1.85);
  addRuledMesh(parent, walls, mats, strokes, "#eedcbf", [cx, 0.825, cz]);

  const roofShape = new THREE.Shape([
    new THREE.Vector2(-1.32, 0),
    new THREE.Vector2(1.32, 0),
    new THREE.Vector2(0, 0.82),
  ]);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {depth: 2.1, bevelEnabled: false});
  roofGeo.translate(0, 0, -1.05);
  addRuledMesh(parent, roofGeo, mats, strokes, "#c45f45", [cx, 1.65, cz], {lineColor: "#6e2e1e"});

  const doorGeo = new THREE.BoxGeometry(0.68, 1.22, 0.06);
  addRuledMesh(parent, doorGeo, mats, strokes, "#2f6fbe", [cx + 0.35, 0.61, cz + 0.94]);

  const winGeo = new THREE.BoxGeometry(0.52, 0.45, 0.06);
  addRuledMesh(parent, winGeo, mats, strokes, "#cfe4f3", [cx - 0.55, 1.02, cz + 0.94]);
}

/** Creates a charming miniature walking city inspector / gardener with swinging limbs & umber outline hull! */
export function createInspectorFigure(
  mats: GouacheMaterialLibrary,
  jacketColor: string,
  hatColor: string,
  waypoints: Array<[number, number]>,
  seed: number,
): InspectorWalker {
  const rng = makeRng(seed);
  const group = new THREE.Group();

  const skinColors = ["#f1c7a5", "#d9a07a", "#a86f4c"];
  const skin = pick(skinColors, rng);

  // Legs (pivot at hip y = 0.42)
  const legGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.4, 7);
  legGeo.translate(0, -0.2, 0);
  const legL = addHullMesh(group, legGeo, mats, "#2c4174", {x: -0.075, y: 0.42, z: 0, hullPx: 1.2});
  const legR = addHullMesh(group, legGeo, mats, "#2c4174", {x: 0.075, y: 0.42, z: 0, hullPx: 1.2});

  // Torso coat
  const torsoGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.52, 9);
  addHullMesh(group, torsoGeo, mats, jacketColor, {y: 0.66, hullPx: 1.3});

  // Arms (pivot at shoulder y = 0.86)
  const armGeo = new THREE.CylinderGeometry(0.042, 0.038, 0.34, 6);
  armGeo.translate(0, -0.17, 0);
  const armL = addHullMesh(group, armGeo, mats, jacketColor, {x: -0.17, y: 0.86, z: 0, hullPx: 1.1});
  const armR = addHullMesh(group, armGeo, mats, jacketColor, {x: 0.17, y: 0.86, z: 0, hullPx: 1.1});

  // Friendly storybook head + safety/sun hat
  const headGeo = new THREE.SphereGeometry(0.21, 11, 9);
  addHullMesh(group, headGeo, mats, skin, {y: 1.12, hullPx: 1.3});

  const brimGeo = new THREE.CylinderGeometry(0.28, 0.29, 0.04, 12);
  addHullMesh(group, brimGeo, mats, hatColor, {y: 1.25, hullPx: 1.15});
  const crownGeo = new THREE.SphereGeometry(0.19, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);
  addHullMesh(group, crownGeo, mats, hatColor, {y: 1.25, hullPx: 1.2});

  const start = waypoints[0] ?? [4, 4];
  group.position.set(start[0], 0.04, start[1]);

  return {
    group,
    legL,
    legR,
    armL,
    armR,
    waypoints,
    wpIndex: 1 % Math.max(1, waypoints.length),
    speed: 1.35 + rng() * 0.35,
    pauseTimer: 0,
    phase: rng() * 6.28,
  };
}
