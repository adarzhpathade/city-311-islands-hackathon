import * as THREE from "three";
import {describe, expect, test} from "vitest";
import mock from "../fixtures/summary.sample.json";
import type {Summary} from "../src/contract";
import {createSharedUniforms, GouacheMaterialLibrary} from "../src/islands/gouacheMaterials";
import {BatchedMaterialCache, batchIslandStaticMeshes} from "../src/islands/meshBatch";
import {
  BOROUGH_LAYOUT_EN,
  BOROUGH_SCALE_FLOOR,
  BOROUGH_SCALE_MAX,
  boroughMetricValue,
  COMPACT_MAX_DIAMOND_HALF,
  compactSlotsForCount,
  computeArchipelagoScreenBounds,
  computeBoroughScales,
  computeCameraFit,
  computeCompactIslandPolygon,
  computeFiveIslandLayout,
  computeFreeRect,
  computeMorningFreeInsets,
  eastNorthToWorldXZ,
  isTagInFreeArea,
  worldXZToEastNorth,
} from "../src/islands/layout";

const summary = mock as unknown as Summary;

describe("five-island NYC layout", () => {
  test("eastNorthToWorldXZ roundtrips with worldXZToEastNorth", () => {
    for (const pt of Object.values(BOROUGH_LAYOUT_EN)) {
      const xz = eastNorthToWorldXZ(pt.east, pt.north);
      const back = worldXZToEastNorth(xz.x, xz.z);
      expect(back.east).toBeCloseTo(pt.east, 6);
      expect(back.north).toBeCloseTo(pt.north, 6);
    }
  });

  test("boroughs sit in NYC geographic relation", () => {
    const mn = BOROUGH_LAYOUT_EN.MANHATTAN;
    const bx = BOROUGH_LAYOUT_EN.BRONX;
    const qn = BOROUGH_LAYOUT_EN.QUEENS;
    const bk = BOROUGH_LAYOUT_EN.BROOKLYN;
    const si = BOROUGH_LAYOUT_EN["STATEN ISLAND"];

    // Bronx is north of Manhattan & Queens; northeast overall
    expect(bx.north).toBeGreaterThan(mn.north);
    expect(bx.north).toBeGreaterThan(qn.north);
    expect(bx.east).toBeGreaterThan(mn.east);

    // Queens is east of Manhattan & Brooklyn
    expect(qn.east).toBeGreaterThan(mn.east);
    expect(qn.east).toBeGreaterThan(bk.east);

    // Brooklyn is southeast (south of Queens, east of Staten Island)
    expect(bk.north).toBeLessThan(qn.north);
    expect(bk.east).toBeGreaterThan(si.east);

    // Staten Island is southwest (west of Manhattan, south of Manhattan)
    expect(si.east).toBeLessThan(mn.east);
    expect(si.north).toBeLessThan(mn.north);
  });

  test("compact island diamond footprints never overlap under any size mode", () => {
    const pointInPoly = (x: number, z: number, poly: ReadonlyArray<[number, number]>) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i];
        const [xj, zj] = poly[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) {
          inside = !inside;
        }
      }
      return inside;
    };

    for (const mode of ["raw", "per100k", "noNypd"] as const) {
      const placements = computeFiveIslandLayout(summary.boroughs, mode, summary.cells);
      expect(placements).toHaveLength(5);

      const worldPolys = placements.map(p => {
        const count = summary.cells.filter(c => c.borough === p.borough).length;
        const poly = computeCompactIslandPolygon(compactSlotsForCount(count));
        return poly.map(([x, z]): [number, number] => [p.worldX + x * p.scale, p.worldZ + z * p.scale]);
      });

      for (let i = 0; i < placements.length; i++) {
        for (let j = i + 1; j < placements.length; j++) {
          const a = placements[i];
          const b = placements[j];
          const manhattanDist = Math.abs(a.east - b.east) + Math.abs(a.north - b.north);
          const minRequired = (a.scale + b.scale) * COMPACT_MAX_DIAMOND_HALF;
          expect(manhattanDist).toBeGreaterThan(minRequired);

          for (const [vx, vz] of worldPolys[i]) {
            expect(pointInPoly(vx, vz, worldPolys[j])).toBe(false);
          }
          for (const [vx, vz] of worldPolys[j]) {
            expect(pointInPoly(vx, vz, worldPolys[i])).toBe(false);
          }
        }
      }
    }
  });

  test("compact island slots and footprints scale with department count", () => {
    const polyArea = (poly: ReadonlyArray<[number, number]>) => {
      let sum = 0;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        sum += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
      }
      return Math.abs(sum) / 2;
    };

    const counts = summary.boroughs.map(b => summary.cells.filter(c => c.borough === b.name).length);
    const siCount = summary.cells.filter(c => c.borough === "STATEN ISLAND").length;
    const mnCount = summary.cells.filter(c => c.borough === "MANHATTAN").length;
    expect(mnCount).toBeGreaterThan(siCount);

    for (const count of counts) {
      const slots = compactSlotsForCount(count);
      expect(slots).toHaveLength(count);
      const unique = new Set(slots.map(s => `${s.a},${s.b}`));
      expect(unique.size).toBe(count);
      expect(unique.has("0,0")).toBe(false);

      const poly = computeCompactIslandPolygon(slots);
      expect(poly.length).toBeGreaterThanOrEqual(24);
    }

    const siArea = polyArea(computeCompactIslandPolygon(compactSlotsForCount(siCount)));
    const mnArea = polyArea(computeCompactIslandPolygon(compactSlotsForCount(mnCount)));
    expect(mnArea).toBeGreaterThan(siArea);
  });

  test("size modes rescale boroughs consistently", () => {
    const raw = computeBoroughScales(summary.boroughs, "raw");
    const per100k = computeBoroughScales(summary.boroughs, "per100k");
    const noNypd = computeBoroughScales(summary.boroughs, "noNypd");

    // Raw: Brooklyn is largest, Staten Island is smallest
    expect(raw.BROOKLYN).toBeGreaterThan(raw["STATEN ISLAND"]);
    // Per 100k: Bronx is largest
    expect(per100k.BRONX).toBeGreaterThan(per100k.BROOKLYN);
    // Excluding NYPD: Manhattan is largest
    expect(noNypd.MANHATTAN).toBeGreaterThan(noNypd.QUEENS);
  });

  test("island scale is monotonic in the metric, peaks at BOROUGH_SCALE_MAX, and respects the floor", () => {
    const modes = ["raw", "per100k", "noNypd"] as const;
    const floorScale = BOROUGH_SCALE_MAX * BOROUGH_SCALE_FLOOR;
    for (const mode of modes) {
      const scales = computeBoroughScales(summary.boroughs, mode);
      const ordered = summary.boroughs
        .map(b => ({value: boroughMetricValue(b, mode), scale: scales[b.name]}))
        .sort((p, q) => p.value - q.value);

      // Monotonic: more requests never gives a smaller island
      for (let i = 1; i < ordered.length; i++) {
        expect(ordered[i].scale).toBeGreaterThanOrEqual(ordered[i - 1].scale);
      }

      // Largest metric gets exactly SMAX
      const top = ordered[ordered.length - 1];
      expect(top.scale).toBeCloseTo(BOROUGH_SCALE_MAX, 10);

      // Floor: nothing goes below SMAX * FLOOR
      for (const {scale} of ordered) {
        expect(scale).toBeGreaterThanOrEqual(floorScale - 1e-12);
      }
    }
    expect(BOROUGH_SCALE_MAX).toBeCloseTo(1.1, 10);
    expect(BOROUGH_SCALE_FLOOR).toBeCloseTo(0.5, 10);
  });

  test("above the floor, island area is proportional to the metric (scale squared ~ value ratio)", () => {
    const scales = computeBoroughScales(summary.boroughs, "raw");
    const maxBorough = summary.boroughs.reduce((a, b) => (b.total > a.total ? b : a));
    const maxScale = scales[maxBorough.name];
    for (const b of summary.boroughs) {
      const valueRatio = b.total / maxBorough.total;
      // Only check islands above the floor, where the sqrt rule is not clamped
      if (valueRatio < BOROUGH_SCALE_FLOOR ** 2) continue;
      const areaRatio = (scales[b.name] / maxScale) ** 2;
      expect(areaRatio).toBeCloseTo(valueRatio, 6);
    }
  });

  test("raw mode gives Brooklyn a visibly larger island than Staten Island", () => {
    const raw = computeBoroughScales(summary.boroughs, "raw");
    // Staten Island is ~11% of Brooklyn's requests; with the floor its area is still well below half
    expect(raw["STATEN ISLAND"] / raw.BROOKLYN).toBeLessThan(0.6);
  });

  test("fitAll frames archipelago inside the free area across target viewports", () => {
    const placements = computeFiveIslandLayout(summary.boroughs, "per100k", summary.cells);
    const bounds = computeArchipelagoScreenBounds(placements);

    for (const [w, h] of [
      [1440, 900],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      for (const railOpen of [true, false]) {
        const insets = computeMorningFreeInsets(w, h, railOpen);
        const free = computeFreeRect(w, h, insets);
        const fit = computeCameraFit(bounds, free, w, h, 2, 36);

        const targetEN = worldXZToEastNorth(fit.targetX, fit.targetZ);
        const boundsCenterEast = (bounds.minEast + bounds.maxEast) / 2;
        const boundsCenterNorthScreen = (bounds.minNorthScreen + bounds.maxNorthScreen) / 2;

        // Verify projected center of archipelago lands on free.centerX / free.centerY
        const projX = w / 2 + (boundsCenterEast - targetEN.east) * fit.zoom;
        const projY =
          h / 2 - (boundsCenterNorthScreen - targetEN.north * Math.sin((34 * Math.PI) / 180)) * fit.zoom;

        expect(projX).toBeCloseTo(free.centerX, 3);
        expect(projY).toBeCloseTo(free.centerY, 3);

        // Verify archipelago width & height fit within free rect
        const archW = (bounds.maxEast - bounds.minEast) * fit.zoom;
        const archH = (bounds.maxNorthScreen - bounds.minNorthScreen) * fit.zoom;
        expect(archW).toBeLessThanOrEqual(free.width);
        expect(archH).toBeLessThanOrEqual(free.height);
      }
    }
  });

  test("the free area clears the bottom-left zoom controls and borough pills", () => {
    for (const [w, h] of [
      [1440, 900],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      const free = computeFreeRect(w, h, computeMorningFreeInsets(w, h, true));
      // Zoom controls end at x = 236; the free rect must start to their right
      expect(free.left).toBeGreaterThanOrEqual(236);
    }
  });

  test("isTagInFreeArea rejects tags overlapping rail, dock, legend, or masthead", () => {
    expect(isTagInFreeArea(600, 450, 1440, 900, true)).toBe(true);
    // Inside right rail
    expect(isTagInFreeArea(1200, 450, 1440, 900, true)).toBe(false);
    // Clear when rail is folded
    expect(isTagInFreeArea(1200, 450, 1440, 900, false)).toBe(true);
    // Inside bottom dock
    expect(isTagInFreeArea(600, 860, 1440, 900, true)).toBe(false);
    // Inside bottom-left legend
    expect(isTagInFreeArea(200, 820, 1440, 900, true)).toBe(false);
    // Inside top-left borough pills
    expect(isTagInFreeArea(100, 260, 1440, 900, true)).toBe(false);
    // Respects explicit rightInset=0 even if railOpen=true (during intro)
    expect(isTagInFreeArea(1200, 450, 1440, 900, true, 64, 36, 0)).toBe(true);
  });

  test("batchIslandStaticMeshes merges static gouache meshes while preserving dynamic and hit meshes", () => {
    const shared = createSharedUniforms();
    const mats = new GouacheMaterialLibrary(shared);
    const batchMats = new BatchedMaterialCache(shared);
    const group = new THREE.Group();

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const m1 = new THREE.Mesh(boxGeo, mats.surface({color: "#d9623b", flat: true, shade: 0.6}));
    const m2 = new THREE.Mesh(boxGeo, mats.surface({color: "#2f6fbe", flat: true, shade: 0.6}));
    m2.position.set(2, 0, 0);
    const hull = new THREE.Mesh(boxGeo, mats.outlineHull(1.35, "#4a3528"));
    m2.add(hull);

    const dynMesh = new THREE.Mesh(boxGeo, mats.surface({color: "#f3b62a", flat: true, shade: 0.6}));
    dynMesh.userData.isDynamic = true;

    const animGroup = new THREE.Group();
    animGroup.add(new THREE.Mesh(boxGeo, mats.surface({color: "#6cb350"})));

    const hitMesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({visible: false}));

    group.add(m1, m2, dynMesh, animGroup, hitMesh);

    const created = batchIslandStaticMeshes(group, batchMats);
    expect(created.length).toBe(2); // 1 surface batch + 1 hull batch
    // Remaining children: dynMesh, animGroup, hitMesh, batchedSurface, batchedHull
    expect(group.children).toHaveLength(5);
    expect(group.children).toContain(dynMesh);
    expect(group.children).toContain(animGroup);
    expect(group.children).toContain(hitMesh);

    for (const g of created) g.dispose();
    boxGeo.dispose();
    (hitMesh.material as THREE.Material).dispose();
    batchMats.dispose();
    mats.dispose();
  });
});
