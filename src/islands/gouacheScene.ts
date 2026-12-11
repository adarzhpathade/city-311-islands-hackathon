// High-Craft Storybook Gouache Single-Island Showcase (Roadmap A-6.1).
// Renders a complete 5×5 grid floating borough island (defaulting to QUEENS — 98 open requests,
// led by Parks' 41 open tree complaints, plus 11 other agencies) with:
//   - Custom GLSL matte gouache shader + cool-violet sun shadows + constant-px umber hulls
//   - GPU-instanced painterly strokes (grass tufts, ruled edges, flowers, weeds, water ripples)
//   - 90° sandy avenues around a grand cobbled Borough Square (oak tree, bunting, lanterns, benches)
//   - 1 to 4 raised wooden beds per Agency Lot, stepping stones, picket fences, countryside ponds/woods/shed
//   - Living motion: walking inspectors on paths, fluttering butterflies, swirling dry leaves, bird flock,
//     wind gusts, intro radial paint-in reveal, and inertial pan/zoom camera.

import * as THREE from "three";
import gsap from "gsap";
import {AGENCY_NAMES, type Borough, type Cell, type Summary} from "../contract";
import {BOROUGH_COLORS, GOUACHE, healthTier} from "../design/palette";
import {
  createIslandUniforms,
  createSharedUniforms,
  GouacheMaterialLibrary,
  SunShadowPass,
  type GouacheSharedUniforms,
  type IslandUniforms,
} from "./gouacheMaterials";
import {STROKE_LAYER, StrokeBatch} from "./strokeBatch";
import {CIVIC_LOT, LOT_BUILDERS, lotSeed, type LotAnimator} from "./agencyLots";
import {mixHex} from "./lotKit";
import {BatchedMaterialCache, batchIslandStaticMeshes} from "./meshBatch";
import {WaterLayerScene, type WaterIslandSpec} from "./waterScene";
import {
  COMPACT_LOT_STEP,
  COMPACT_SHORELINE,
  ISLAND_HALF_EXTENT,
  SIN_ELEV,
  compactSlotsForCount,
  computeArchipelagoScreenBounds,
  computeBoroughScales,
  computeCameraFit,
  computeCompactIslandPolygon,
  computeFiveIslandLayout,
  computeFreeRect,
  computePlacementScreenBounds,
  computePolygonLocalBounds,
  eastNorthToWorldXZ,
  worldXZToEastNorth,
  type GridSlot,
  type IslandPlacement,
  type ViewportInsets,
} from "./layout";
import {
  addFallenTreeBranch,
  addRuledMesh,
  buildBoroughSquare,
  buildCompactBoroughSquare,
  buildCountryPond,
  buildGardenShed,
  buildParkBench,
  buildRaisedBed,
  buildStorybookTree,
  createInspectorFigure,
  makeRng,
  pick,
  plantHealthyBloom,
  plantNeglectedScrub,
  type InspectorWalker,
} from "./floraProps";

export type SizeMode = "raw" | "per100k" | "noNypd";

export interface PlotHit {
  cell: Cell;
  agencyName: string;
  tierLabel: string;
  tierColor: string;
  screenX: number;
  screenY: number;
}

export interface IslandTagAnchor {
  id: string;
  kind: "borough" | "plot";
  borough: Borough;
  cell?: Cell;
  title: string;
  code?: string;
  subtitle: string;
  color: string;
  urgent?: boolean;
  x: number;
  y: number;
  visible: boolean;
}

export interface IslandsCallbacks {
  onHoverPlot?: (hit: PlotHit | null) => void;
  onSelectPlot?: (cell: Cell) => void;
  onSelectBorough?: (boroughName: string) => void;
  onTagsUpdate?: (tags: IslandTagAnchor[]) => void;
}

export interface GouacheSceneOptions extends IslandsCallbacks {
  /** "single" (default, kit.html showcase) or "all5" (five NYC borough islands). */
  layoutMode?: "single" | "all5";
  /** Transparent WebGL canvas so HTML content behind the canvas shows through. Defaults to false. */
  transparent?: boolean;
  /** Optional canvas element for rendering the painterly water layer below the masthead. */
  waterCanvas?: HTMLCanvasElement;
  /** Optional provider for free-screen viewport insets (CSS px) used by fitAll/focusBorough. */
  getFreeInsets?: () => ViewportInsets;
  /** Optional callback invoked after each render with renderer.info stats. */
  onFrameStats?: (stats: {calls: number; triangles: number}) => void;
  /** Called once when the opening paint-in and look-first pulse finish (all5 mode). */
  onIntroDone?: () => void;
}

interface AgencyLotRecord {
  cell: Cell;
  lotX: number;
  lotZ: number;
  bedCount: number;
  bedCenters: Array<[number, number]>;
  bedWidth: number;
  tagWorldPos: THREE.Vector3;
  hitMesh: THREE.Mesh;
  isLookFirst: boolean;
  island: IslandRecord;
}

interface IslandRecord {
  borough: Borough;
  group: THREE.Group;
  placement: IslandPlacement;
  rimPts: Array<[number, number]>;
  ripples: [string, string, string];
  staticStrokes: StrokeBatch;
  dynamicStrokes: StrokeBatch | null;
  islandUniforms?: IslandUniforms;
  islandMats?: GouacheMaterialLibrary;
  islandBatchMats?: BatchedMaterialCache;
  introRank: number;
  introReveal: number;
  localRadius: number;
  tagVisible: boolean;
  lots: AgencyLotRecord[];
  flowerHeads: Array<[number, number, number]>;
  walkers: InspectorWalker[];
  butterflies: Butterfly[];
  fallingLeaves: FallingLeaf[];
  lotAnimators: LotAnimator[];
}

interface BoroughMood {
  meadow: string;
  meadowDabs: [string, string];
  grassTufts: [string, string, string];
  rimTop: string;
  earth: string;
  strata: string;
  path: string;
  cobble: string;
  ripples: [string, string, string];
  grade: THREE.Vector3;
}

const INTRO_STAGGER_S = 0.20;
const INTRO_ISLAND_DUR_S = 0.65;
const INTRO_PULSE_DUR_S = 0.50;

function boroughMood(name: string): BoroughMood {
  const accent = BOROUGH_COLORS[name] ?? GOUACHE.clay;
  if (name === "BRONX") {
    return {
      meadow: mixHex(mixHex(GOUACHE.meadow, accent, 0.22), "#e5b96b", 0.2),
      meadowDabs: [mixHex("#8fb065", accent, 0.28), mixHex("#9fbd72", "#e0a020", 0.25)],
      grassTufts: [mixHex("#6d9443", accent, 0.28), mixHex("#7fa452", accent, 0.22), mixHex("#93b863", "#e5b96b", 0.28)],
      rimTop: mixHex("#5d7a3a", accent, 0.28),
      earth: mixHex(GOUACHE.cutEarth, accent, 0.19),
      strata: mixHex("#bca98e", accent, 0.28),
      path: mixHex(GOUACHE.gravelPath, accent, 0.12),
      cobble: mixHex("#dfd8cc", accent, 0.08),
      ripples: ["#f0dfd0", "#7fb5d6", "#589ac2"],
      grade: new THREE.Vector3(1.03, 0.99, 0.94),
    };
  }
  if (name === "BROOKLYN") {
    return {
      meadow: mixHex(mixHex(GOUACHE.meadow, accent, 0.24), "#9fd4cf", 0.26),
      meadowDabs: [mixHex("#8fb065", accent, 0.28), mixHex("#9fbd72", "#9fd4cf", 0.35)],
      grassTufts: [mixHex("#6d9443", accent, 0.28), mixHex("#7fa452", "#8ec4d4", 0.25), mixHex("#93b863", "#b8dce0", 0.25)],
      rimTop: mixHex("#5d7a3a", accent, 0.32),
      earth: mixHex(mixHex(GOUACHE.cutEarth, accent, 0.15), "#dce6f0", 0.18),
      strata: mixHex("#bca98e", accent, 0.22),
      path: mixHex(GOUACHE.gravelPath, "#d9e6ec", 0.24),
      cobble: mixHex("#dfd8cc", "#cfdce8", 0.22),
      ripples: ["#dcebf7", "#7cbbe8", "#488dd1"],
      grade: new THREE.Vector3(0.95, 0.98, 1.04),
    };
  }
  if (name === "MANHATTAN") {
    return {
      meadow: mixHex(GOUACHE.meadow, accent, 0.28),
      meadowDabs: [mixHex("#8fb065", accent, 0.3), mixHex("#9fbd72", accent, 0.25)],
      grassTufts: [mixHex("#6d9443", accent, 0.26), mixHex("#7fa452", accent, 0.28), mixHex("#93b863", "#f3c75a", 0.24)],
      rimTop: mixHex("#5d7a3a", accent, 0.24),
      earth: mixHex(GOUACHE.cutEarth, accent, 0.18),
      strata: mixHex("#bca98e", accent, 0.26),
      path: mixHex(GOUACHE.gravelPath, accent, 0.14),
      cobble: mixHex("#dfd8cc", accent, 0.1),
      ripples: ["#f5e8c8", "#8ac5de", "#5aa4d1"],
      grade: new THREE.Vector3(1.04, 1.00, 0.92),
    };
  }
  if (name === "QUEENS") {
    return {
      meadow: mixHex(GOUACHE.meadow, accent, 0.26),
      meadowDabs: [mixHex("#8fb065", accent, 0.3), mixHex("#9fbd72", accent, 0.25)],
      grassTufts: [mixHex("#6d9443", accent, 0.32), mixHex("#7fa452", accent, 0.26), mixHex("#93b863", "#7ed9c0", 0.22)],
      rimTop: mixHex("#5d7a3a", accent, 0.34),
      earth: mixHex(GOUACHE.cutEarth, accent, 0.14),
      strata: mixHex("#bca98e", accent, 0.2),
      path: mixHex(GOUACHE.gravelPath, "#e6f2eb", 0.18),
      cobble: mixHex("#dfd8cc", "#d3e5de", 0.18),
      ripples: ["#d2f0e9", "#69cfbe", "#38ad98"],
      grade: new THREE.Vector3(0.96, 1.02, 0.99),
    };
  }
  // STATEN ISLAND (and any unknown borough)
  return {
    meadow: mixHex(GOUACHE.meadow, accent, 0.34),
    meadowDabs: [mixHex("#8fb065", accent, 0.32), mixHex("#9fbd72", accent, 0.26)],
    grassTufts: [mixHex("#6d9443", accent, 0.38), mixHex("#7fa452", accent, 0.3), mixHex("#93b863", accent, 0.25)],
    rimTop: mixHex("#5d7a3a", accent, 0.42),
    earth: mixHex(GOUACHE.cutEarth, accent, 0.19),
    strata: mixHex("#bca98e", accent, 0.28),
    path: mixHex(GOUACHE.gravelPath, "#d7dcc6", 0.22),
    cobble: mixHex("#dfd8cc", "#ced4c4", 0.2),
    ripples: ["#cde0df", "#6fa8b0", "#457e8a"],
    grade: new THREE.Vector3(0.95, 0.99, 0.95),
  };
}

function pointInPolygonXZ(x: number, z: number, poly: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

interface Butterfly {
  pos: [number, number, number];
  goal: [number, number, number];
  rest: number;
  wingA: string;
  wingB: string;
  phase: number;
  seed: number;
}

interface FallingLeaf {
  origin: [number, number];
  pos: [number, number, number];
  color: string;
  phase: number;
  age: number;
}

const LOT_SIZE = 9.4;
const PATH_W = 1.48;
const GRID_RING = 1; // Inner ring (-1..1) = 8 prime agency lots around (0,0) square
const WILD_RING = 2; // Outer ring (-2..2) = remaining agency lots + scenic countryside
const ISLAND_DEPTH = 1.85;

// Layout offsets for 1, 2, 3, or 4 raised wooden beds inside a single Agency Lot
const BED_W = 3.15;
const BED_OFFSETS: Record<number, Array<[number, number]>> = {
  1: [[-0.45, -0.45]],
  2: [
    [-1.78, -0.35],
    [1.62, -0.35],
  ],
  3: [
    [-1.78, -1.72],
    [1.62, -1.72],
    [-1.78, 1.62],
  ],
  4: [
    [-1.75, -1.75],
    [1.75, -1.75],
    [-1.75, 1.75],
    [1.75, 1.75],
  ],
};

const BUTTERFLY_WINGS: Array<[string, string]> = [
  ["#ffd640", "#d9921e"],
  ["#80b6df", "#366899"],
  ["#f48ca4", "#b83b5e"],
  ["#f8f0dc", "#9c9282"],
  ["#b590ec", "#6b4ca8"],
];

function bedCountForTotal(total: number): number {
  if (total >= 500) return 4;
  if (total >= 160) return 3;
  if (total >= 45) return 2;
  return 1;
}

export class GouacheIslandsScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private callbacks: GouacheSceneOptions;
  private layoutMode: "single" | "all5";
  private transparent: boolean;

  private shared: GouacheSharedUniforms;
  private mats: GouacheMaterialLibrary;
  private batchMats: BatchedMaterialCache;
  private sunShadow: SunShadowPass;
  private waterScene: WaterLayerScene | null = null;

  private root = new THREE.Group();
  private islandsRoot = new THREE.Group();
  private islandGroup = new THREE.Group(); // points to active single island in "single" mode
  private islands: IslandRecord[] = [];
  private staticStrokes: StrokeBatch | null = null;
  private dynamicStrokes: StrokeBatch;
  private batchedGeos: THREE.BufferGeometry[] = [];
  private sharedGeoCache = new Map<string, THREE.BufferGeometry>();
  private sharedHitGeo: THREE.BoxGeometry;
  private sharedHitMat: THREE.MeshBasicMaterial;
  private sharedStoneGeo: THREE.CylinderGeometry;

  private activeBoroughName = "QUEENS";
  private focusedBoroughName: string | null = null;
  private currentSummary: Summary | null = null;
  private activeBorough: Borough | null = null;

  private lots: AgencyLotRecord[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private meshToLot = new Map<THREE.Object3D, AgencyLotRecord>();
  private birdFlock: {t: number; dur: number; from: [number, number]; to: [number, number]} | null = null;
  private nextFlockTimer = 4;

  // Orthographic camera state + inertial velocity
  private target = new THREE.Vector3(0, 0, 1.2);
  private velocity = new THREE.Vector3(0, 0, 0);
  private zoom = 22; // CSS pixels per world metre
  private zoomGoal: {zoom: number; sx: number; sy: number} | null = null;
  private minZoom = 9;
  private maxZoom = 95;
  private panBounds = {minX: -32, maxX: 32, minZ: -32, maxZ: 32};
  private camDist = 180;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private hoveredLot: AgencyLotRecord | null = null;
  private selectedAgency: string | null = null;
  private selectedBorough: string | null = null;
  /** The lot the camera is framing, kept through panel open/close refits. */
  private focusedLot: AgencyLotRecord | null = null;
  /** 0..1: extra glow on the Look here first lot while the camera is on it. */
  private spotlight = 0;

  private sizeMode: SizeMode = "per100k";
  private paused = false;
  private dynamicDirty = true;
  private introProgress = 0;
  private introElapsed = 0;
  private introStarted = false;
  private introFinished = false;
  private lookFirstPulse = 0;
  private disposed = false;
  private rafId = 0;
  private lastFrameTime = performance.now();

  private dragging = false;
  private dragStart = {x: 0, y: 0};
  private dragMoved = false;
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragGroundAnchor = new THREE.Vector3();
  private lastDragTarget = new THREE.Vector3();
  private lastDragTime = 0;

  constructor(canvas: HTMLCanvasElement, options: GouacheSceneOptions = {}) {
    this.canvas = canvas;
    this.callbacks = options;
    this.layoutMode = options.layoutMode ?? "single";
    this.transparent = options.transparent ?? false;
    this.minZoom = this.layoutMode === "all5" ? 2.0 : 9;

    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: this.transparent,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    if (this.transparent) {
      this.renderer.setClearColor(0x000000, 0);
    } else {
      this.renderer.setClearColor(new THREE.Color(GOUACHE.paper), 1);
    }

    this.shared = createSharedUniforms();
    this.mats = new GouacheMaterialLibrary(this.shared);
    this.batchMats = new BatchedMaterialCache(this.shared);
    this.sunShadow = new SunShadowPass(this.shared, this.layoutMode === "all5" ? 1024 : 2048);

    this.scene = new THREE.Scene();
    this.scene.background = this.transparent ? null : new THREE.Color(GOUACHE.paper);
    this.scene.add(this.root);
    this.root.add(this.islandsRoot);

    const lotSpan = (this.layoutMode === "all5" ? COMPACT_LOT_STEP : LOT_SIZE) - PATH_W - 0.2;
    this.sharedHitGeo = new THREE.BoxGeometry(lotSpan, 1.8, lotSpan);
    this.sharedHitMat = new THREE.MeshBasicMaterial({visible: false});
    this.sharedStoneGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.045, 9);

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 360);
    this.camera.layers.enable(0);
    this.camera.layers.enable(STROKE_LAYER);

    this.dynamicStrokes = new StrokeBatch(this.shared, {capacity: 2048, dynamic: true});
    this.root.add(this.dynamicStrokes.buildMesh());

    if (options.waterCanvas) {
      try {
        this.waterScene = new WaterLayerScene(options.waterCanvas, this.shared);
      } catch {
        this.waterScene = null;
      }
    }

    this.bindEvents();
    this.handleResize();
    this.animate();
  }

  /** Switch which borough is displayed ("single") or focused ("all5"). */
  public setBorough(boroughName: string | null, animate = true): void {
    if (!this.currentSummary) return;
    if (this.layoutMode === "all5") {
      if (boroughName === null) {
        this.focusedBoroughName = null;
        this.fitAll(animate);
        return;
      }
      const exists = this.currentSummary.boroughs.some(b => b.name === boroughName);
      if (!exists) return;
      this.focusBorough(boroughName, animate);
      return;
    }
    if (!boroughName) return;
    const exists = this.currentSummary.boroughs.some(b => b.name === boroughName);
    if (!exists) return;
    this.activeBoroughName = boroughName;
    this.rebuildScene(this.currentSummary);
  }

  public getActiveBoroughName(): string {
    return this.layoutMode === "all5" ? (this.focusedBoroughName ?? "ALL") : this.activeBoroughName;
  }

  public setSummary(summary: Summary): void {
    this.currentSummary = summary;
    if (!summary.boroughs.some(b => b.name === this.activeBoroughName) && summary.boroughs.length) {
      this.activeBoroughName = summary.boroughs[0].name;
    }
    this.rebuildScene(summary);
  }

  public getStats(): {calls: number; triangles: number} {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  public getWebGLRendererString(): string {
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      return String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
    }
    return String(gl.getParameter(gl.RENDERER));
  }

  public refreshLayout(animate = false): void {
    if (!this.currentSummary) return;
    if (this.focusedLot && this.lots.includes(this.focusedLot)) {
      this.frameLot(this.focusedLot, animate, this.spotlight > 0);
      return;
    }
    if (this.layoutMode === "all5" && this.focusedBoroughName) {
      this.focusBorough(this.focusedBoroughName, animate);
    } else {
      this.fitAll(animate);
    }
  }

  private rebuildScene(summary: Summary): void {
    // Dispose old islands, batched geometries & static strokes
    for (const isl of this.islands) {
      isl.staticStrokes.dispose();
      isl.dynamicStrokes?.dispose();
      isl.islandBatchMats?.dispose();
      isl.islandMats?.dispose();
    }
    for (const g of this.batchedGeos) g.dispose();
    this.batchedGeos = [];
    while (this.islandsRoot.children.length > 0) {
      this.islandsRoot.remove(this.islandsRoot.children[0]);
    }
    this.staticStrokes?.dispose();
    this.staticStrokes = null;

    this.islands = [];
    this.lots = [];
    this.hitMeshes = [];
    this.meshToLot.clear();
    this.hoveredLot = null;
    this.dynamicDirty = true;

    if (this.layoutMode === "all5") {
      const placements = computeFiveIslandLayout(summary.boroughs, this.sizeMode, summary.cells);
      // Sort southwest-to-northeast for the staggered paint-in intro sweep
      const rankByName = new Map<string, number>();
      [...placements]
        .sort((a, b) => a.east + a.north - (b.east + b.north))
        .forEach((p, idx) => rankByName.set(p.borough, idx));

      const skipIntro = this.introFinished || this.paused;
      if (!this.introStarted) {
        this.introStarted = true;
        this.introElapsed = skipIntro ? 99 : 0;
      }

      for (let i = 0; i < summary.boroughs.length; i++) {
        const borough = summary.boroughs[i];
        const placement = placements[i];
        const rank = rankByName.get(borough.name) ?? i;
        const island = this.buildSingleIsland(borough, summary, placement, true, rank, skipIntro);
        island.group.position.set(placement.worldX, 0, placement.worldZ);
        island.group.scale.set(placement.scale, 1, placement.scale);
        this.islandsRoot.add(island.group);
        this.islands.push(island);
      }
      this.activeBorough = summary.boroughs[0] ?? null;
      this.panBounds = {minX: -115, maxX: 115, minZ: -115, maxZ: 115};

      if (skipIntro) {
        this.finishIntro();
      } else {
        this.syncAll5Intro(0);
      }
    } else {
      const borough =
        summary.boroughs.find(b => b.name === this.activeBoroughName) ?? summary.boroughs[0];
      this.activeBorough = borough;
      const placement: IslandPlacement = {
        borough: borough.name,
        east: 0,
        north: 0,
        worldX: 0,
        worldZ: 0,
        scale: 1,
      };
      const island = this.buildSingleIsland(borough, summary, placement, false, 0, true);
      this.islandGroup = island.group;
      this.islandsRoot.add(island.group);
      this.islands.push(island);
      this.panBounds = {minX: -32, maxX: 32, minZ: -32, maxZ: 32};

      const half = ISLAND_HALF_EXTENT;
      this.introProgress = 0.02;
      this.shared.uReveal.value.set(0, 0, half * 1.15, this.introProgress);
    }

    this.applySizeMode(this.sizeMode, false);
    if (this.waterScene) {
      const waterSpecs: WaterIslandSpec[] = this.islands.map(isl => ({
        boroughName: isl.borough.name,
        rimPts: isl.rimPts,
        worldX: isl.placement.worldX,
        worldZ: isl.placement.worldZ,
        scale: isl.placement.scale,
        islandUniforms: isl.islandUniforms,
        ripples: isl.ripples,
        isAll5: this.layoutMode === "all5",
      }));
      this.waterScene.setIslands(waterSpecs);
    }
    if (this.layoutMode === "all5" && this.focusedBoroughName) {
      this.focusBorough(this.focusedBoroughName, false);
    } else {
      this.fitAll(false);
    }
  }

  private buildSingleIsland(
    borough: Borough,
    summary: Summary,
    placement: IslandPlacement,
    perIslandDynamic: boolean,
    introRank: number,
    skipIntro: boolean,
  ): IslandRecord {
    const isAll5 = this.layoutMode === "all5";
    const mood = isAll5 ? boroughMood(borough.name) : null;
    const islandUniforms = isAll5 ? createIslandUniforms(mood!.grade.clone()) : undefined;
    const mats = isAll5 ? new GouacheMaterialLibrary(this.shared, islandUniforms) : this.mats;
    const batchMats = isAll5 ? new BatchedMaterialCache(this.shared, islandUniforms) : this.batchMats;

    const group = new THREE.Group();
    const strokes = new StrokeBatch(this.shared, {
      capacity: isAll5 ? 12288 : 24576,
      dynamic: false,
      islandUniforms,
    });
    const islandDyn = perIslandDynamic
      ? new StrokeBatch(this.shared, {capacity: 512, dynamic: true, islandUniforms})
      : null;
    if (islandDyn) {
      group.add(islandDyn.buildMesh());
    }

    const boroAccent = BOROUGH_COLORS[borough.name] ?? GOUACHE.clay;
    const lookAgency = summary.lookFirst?.agency ?? null;

    const cells = summary.cells
      .filter(c => c.borough === borough.name)
      .sort((a, b) => {
        // Put LookFirst and high-open backlogs in the front-most prime lots!
        const aLook = a.agency === lookAgency ? 1 : 0;
        const bLook = b.agency === lookAgency ? 1 : 0;
        return bLook - aLook || b.open - a.open || b.total - a.total;
      });

    const rng = makeRng(borough.name.split("").reduce((acc, c) => acc * 31 + c.charCodeAt(0), 7));

    // 1. Floating Earth & Meadow Slab: compact polyomino in all5, 5×5 showcase in single
    const slots: GridSlot[] = isAll5 ? compactSlotsForCount(cells.length) : [];
    const rimPts: Array<[number, number]> = [];
    const shape2D: THREE.Vector2[] = [];
    let half = (WILD_RING + 0.5) * LOT_SIZE + 2.2;

    if (isAll5) {
      const poly = computeCompactIslandPolygon(slots, COMPACT_LOT_STEP, COMPACT_SHORELINE);
      for (const [px, pz] of poly) {
        rimPts.push([px, pz]);
        shape2D.push(new THREE.Vector2(px, -pz));
      }
      if (!placement.localBounds) {
        placement.localBounds = computePolygonLocalBounds(rimPts);
      }
      half = Math.max(12, ...rimPts.map(([px, pz]) => Math.hypot(px, pz)));
    } else {
      const cornerR = 8.4;
      for (let q = 0; q < 4; q++) {
        const cx = (q === 0 || q === 3 ? 1 : -1) * (half - cornerR);
        const cz = (q < 2 ? 1 : -1) * (half - cornerR);
        for (let i = 0; i <= 8; i++) {
          const ang = (q * Math.PI) / 2 + (i / 8) * (Math.PI / 2);
          const wob = 1 + (rng() - 0.5) * 0.04;
          const px = cx + Math.cos(ang) * cornerR * wob;
          const pz = cz + Math.sin(ang) * cornerR * wob;
          rimPts.push([px, pz]);
          shape2D.push(new THREE.Vector2(px, -pz));
        }
      }
    }

    const rippleColors: [string, string, string] = mood?.ripples ?? ["#cfe4f3", "#86d2ea", "#5aaee8"];

    const island: IslandRecord = {
      borough,
      group,
      placement,
      rimPts,
      ripples: rippleColors,
      staticStrokes: strokes,
      dynamicStrokes: islandDyn,
      islandUniforms,
      islandMats: isAll5 ? mats : undefined,
      islandBatchMats: isAll5 ? batchMats : undefined,
      introRank,
      introReveal: skipIntro ? 1 : 0,
      localRadius: isAll5 ? half + 9.0 : half * 1.15,
      tagVisible: skipIntro,
      lots: [],
      flowerHeads: [],
      walkers: [],
      butterflies: [],
      fallingLeaves: [],
      lotAnimators: [],
    };

    const islandShape = new THREE.Shape(shape2D);

    // Cut-earth cliff body
    const earthGeo = new THREE.ExtrudeGeometry(islandShape, {
      depth: ISLAND_DEPTH,
      bevelEnabled: false,
      curveSegments: 6,
    });
    earthGeo.rotateX(-Math.PI / 2);
    earthGeo.translate(0, -ISLAND_DEPTH, 0);
    const earthMesh = new THREE.Mesh(
      earthGeo,
      mats.surface({color: mood?.earth ?? "#e2d8c8", flat: true, shade: 0.58}),
    );
    group.add(earthMesh);

    // Meadow lawn top surface
    const lawnGeo = new THREE.ExtrudeGeometry(islandShape, {
      depth: 0.06,
      bevelEnabled: false,
      curveSegments: 6,
    });
    lawnGeo.rotateX(-Math.PI / 2);
    lawnGeo.translate(0, -0.02, 0);
    const lawnMesh = new THREE.Mesh(
      lawnGeo,
      mats.surface({color: mood?.meadow ?? "#bdd394", flat: true, shade: 0.25}),
    );
    group.add(lawnMesh);

    // Crisp umber outline & earth-strata hatch strokes around the cliff rim
    const topLoop: Array<[number, number, number]> = rimPts.map(([x, z]) => [x, 0.045, z]);
    topLoop.push(topLoop[0]);
    const botLoop: Array<[number, number, number]> = rimPts.map(([x, z]) => [x, -ISLAND_DEPTH, z]);
    botLoop.push(botLoop[0]);
    strokes.addPolyline(topLoop, {color: mood?.rimTop ?? "#5d7a3a", width: 0.07, minPx: 1.2, maxPx: 2.8});
    strokes.addPolyline(botLoop, {color: "#4a3528", width: 0.08, minPx: 1.3, maxPx: 3.0});

    for (let i = 0; i < rimPts.length; i++) {
      const [ax, az] = rimPts[i];
      const [bx, bz] = rimPts[(i + 1) % rimPts.length];
      const dx = bx - ax;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dz) || 1;
      // Outward normal for clockwise rim in (x, z)
      const nx = dz / segLen;
      const nz = -dx / segLen;

      // Strata hatches on visible front-facing cliff faces
      const frontFacing = isAll5 ? nx + nz > -0.15 : ax + az > -4;
      if (frontFacing && (!isAll5 || segLen > 0.7)) {
        const hatchCount = isAll5 ? 1 : 2;
        for (let h = 0; h < hatchCount; h++) {
          const y = -0.5 - h * 0.65 + (rng() - 0.5) * 0.15;
          strokes.addSegment(
            [ax + dx * 0.15, y, az + dz * 0.15],
            [ax + dx * 0.85, y + 0.04, az + dz * 0.85],
            {color: mood?.strata ?? "#bca98e", width: 0.08, minPx: 1.1, maxPx: 3.0, opacity: 0.72},
          );
        }
      }
      // Tall swaying coastal grass tufts along the island rim
      const tufts = isAll5 ? (segLen > 1.2 ? 1 : 0) : Math.max(1, Math.floor(segLen / 2.2));
      for (let k = 0; k < tufts; k++) {
        const t = (k + rng() * 0.7) / Math.max(1, tufts);
        const mx = ax + dx * t;
        const mz = az + dz * t;
        const gx = isAll5 ? mx - nx * 0.55 : mx * 0.94;
        const gz = isAll5 ? mz - nz * 0.55 : mz * 0.94;
        this.addGrassClump(strokes, gx, gz, 0.42 + rng() * 0.25, rng, mood?.grassTufts);
      }
    }

    // Drifting gouache bay water ripples surrounding the floating island.
    // When waterScene is active, ripples live in the water layer below the masthead.
    if (!this.waterScene) {
      if (isAll5) {
        let placed = 0;
        let attempts = 0;
        while (placed < 32 && attempts < 140) {
          attempts++;
          const idx = Math.floor(rng() * rimPts.length);
          const [ax, az] = rimPts[idx];
          const [bx, bz] = rimPts[(idx + 1) % rimPts.length];
          const dx = bx - ax;
          const dz = bz - az;
          const segLen = Math.hypot(dx, dz) || 1;
          const nx = dz / segLen;
          const nz = -dx / segLen;
          const dist = 2.1 + rng() * 6.5;
          const t = rng();
          const wx = ax + dx * t + nx * dist;
          const wz = az + dz * t + nz * dist;
          if (pointInPolygonXZ(wx, wz, rimPts)) continue;
          const len = 0.85 + rng() * 1.0;
          strokes.addSegment(
            [wx - len * 0.5, -ISLAND_DEPTH + 0.05, wz + len * 0.3],
            [wx + len * 0.5, -ISLAND_DEPTH + 0.05, wz - len * 0.3],
            {
              color: placed % 4 === 0 ? rippleColors[0] : placed % 2 === 0 ? rippleColors[1] : rippleColors[2],
              width: 0.11,
              minPx: 1.4,
              maxPx: 4.5,
              opacity: 0.78,
              sway: -0.22,
              taper: 0.65,
              seed: placed * 1.9,
            },
          );
          placed++;
        }
      } else {
        const rippleCount = 95;
        const rippleSpread = 18;
        for (let w = 0; w < rippleCount; w++) {
          const ang = rng() * Math.PI * 2;
          const dist = half + 2.4 + rng() * rippleSpread;
          const wx = Math.cos(ang) * dist;
          const wz = Math.sin(ang) * dist;
          const len = 0.9 + rng() * 1.1;
          strokes.addSegment(
            [wx - len * 0.5, -ISLAND_DEPTH + 0.05, wz + len * 0.3],
            [wx + len * 0.5, -ISLAND_DEPTH + 0.05, wz - len * 0.3],
            {
              color: w % 4 === 0 ? rippleColors[0] : w % 2 === 0 ? rippleColors[1] : rippleColors[2],
              width: 0.11,
              minPx: 1.4,
              maxPx: 4.5,
              opacity: 0.75,
              sway: -0.22,
              taper: 0.65,
              seed: w * 1.9,
            },
          );
        }
      }
    }

    // 2. Crisp 90° Sandy Garden Grid Avenues & Central Square
    if (isAll5) {
      const occupiedSet = new Set<string>(["0,0", ...slots.map(s => `${s.a},${s.b}`)]);
      const allGridCells: GridSlot[] = [{a: 0, b: 0}, ...slots];
      const pMat = mats.surface({color: mood?.path ?? "#f2deac", flat: true, shade: 0.18});
      const segLen = COMPACT_LOT_STEP - PATH_W;
      const segKeyX = `cpathX:${segLen.toFixed(2)}:${PATH_W.toFixed(2)}`;
      const segKeyZ = `cpathZ:${PATH_W.toFixed(2)}:${segLen.toFixed(2)}`;
      const nodeKey = `cnode:${PATH_W.toFixed(2)}`;
      let segGeoX = this.sharedGeoCache.get(segKeyX);
      if (!segGeoX) {
        segGeoX = new THREE.BoxGeometry(segLen, 0.04, PATH_W);
        this.sharedGeoCache.set(segKeyX, segGeoX);
      }
      let segGeoZ = this.sharedGeoCache.get(segKeyZ);
      if (!segGeoZ) {
        segGeoZ = new THREE.BoxGeometry(PATH_W, 0.04, segLen);
        this.sharedGeoCache.set(segKeyZ, segGeoZ);
      }
      let nodeGeo = this.sharedGeoCache.get(nodeKey);
      if (!nodeGeo) {
        nodeGeo = new THREE.BoxGeometry(PATH_W, 0.04, PATH_W);
        this.sharedGeoCache.set(nodeKey, nodeGeo);
      }

      const nodesDone = new Set<string>();
      const addNode = (ux: number, uz: number) => {
        const key = `${ux},${uz}`;
        if (nodesDone.has(key)) return;
        nodesDone.add(key);
        const nm = new THREE.Mesh(nodeGeo!, pMat);
        nm.position.set(ux * COMPACT_LOT_STEP, 0.025, uz * COMPACT_LOT_STEP);
        group.add(nm);
      };

      for (const {a, b} of allGridCells) {
        // Vertical avenue (along Z) between (a, b) and (a+1, b)
        if (occupiedSet.has(`${a + 1},${b}`)) {
          const mx = new THREE.Mesh(segGeoZ, pMat);
          mx.position.set((a + 0.5) * COMPACT_LOT_STEP, 0.025, b * COMPACT_LOT_STEP);
          group.add(mx);
          addNode(a + 0.5, b - 0.5);
          addNode(a + 0.5, b + 0.5);
          for (let p = 0; p < 4; p++) {
            const posZ = b * COMPACT_LOT_STEP + (rng() - 0.5) * (segLen - 0.8);
            const offX = (a + 0.5) * COMPACT_LOT_STEP + (rng() - 0.5) * (PATH_W * 0.65);
            strokes.addSegment([offX, 0.065, posZ - 0.06], [offX + 0.03, 0.065, posZ + 0.06], {
              color: p % 2 ? "#c99872" : "#cfc6b6",
              width: 0.07,
              minPx: 1.1,
              maxPx: 2.8,
              opacity: 0.7,
            });
          }
        }
        // Horizontal avenue (along X) between (a, b) and (a, b+1)
        if (occupiedSet.has(`${a},${b + 1}`)) {
          const mz = new THREE.Mesh(segGeoX, pMat);
          mz.position.set(a * COMPACT_LOT_STEP, 0.025, (b + 0.5) * COMPACT_LOT_STEP);
          group.add(mz);
          addNode(a - 0.5, b + 0.5);
          addNode(a + 0.5, b + 0.5);
          for (let p = 0; p < 4; p++) {
            const posX = a * COMPACT_LOT_STEP + (rng() - 0.5) * (segLen - 0.8);
            const offZ = (b + 0.5) * COMPACT_LOT_STEP + (rng() - 0.5) * (PATH_W * 0.65);
            strokes.addSegment([posX - 0.06, 0.065, offZ], [posX + 0.06, 0.065, offZ + 0.03], {
              color: p % 2 ? "#c99872" : "#cfc6b6",
              width: 0.07,
              minPx: 1.1,
              maxPx: 2.8,
              opacity: 0.7,
            });
          }
        }
      }

      // 3. Compact Central Borough Square at (0, 0)
      buildCompactBoroughSquare(group, mats, strokes, boroAccent, mood!.cobble, rng);

      // 4. Compact Department Lots (zero empty squares, no countryside filler)
      cells.forEach((cell, idx) => {
        const slot = slots[idx];
        if (!slot) return;
        this.populateAgencyLot(
          island,
          cell,
          slot.a * COMPACT_LOT_STEP,
          slot.b * COMPACT_LOT_STEP,
          cell.agency === lookAgency,
          strokes,
          rng,
          mats,
        );
      });

      // Subtle shoreline grass dabs strictly outside lot plates & plaza
      const dabColors = mood?.meadowDabs ?? ["#8fb065", "#9fbd72"];
      for (let g = 0; g < 45; g++) {
        const idx = Math.floor(rng() * rimPts.length);
        const [ax, az] = rimPts[idx];
        const [bx, bz] = rimPts[(idx + 1) % rimPts.length];
        const dx = bx - ax;
        const dz = bz - az;
        const segLenR = Math.hypot(dx, dz) || 1;
        const nx = dz / segLenR;
        const nz = -dx / segLenR;
        const t = rng();
        const inset = 0.4 + rng() * 0.9;
        const gx = ax + dx * t - nx * inset;
        const gz = az + dz * t - nz * inset;
        strokes.addSegment([gx - 0.07, 0.055, gz], [gx + 0.07, 0.13, gz - 0.05], {
          color: g % 2 === 0 ? dabColors[0] : dabColors[1],
          width: 0.05,
          minPx: 1.0,
          maxPx: 2.4,
          sway: 0.25,
        });
      }

      group.add(strokes.buildMesh());

      // 5. Two Miniature Inspectors walking the inner avenue ring around the plaza
      const p1 = 0.5 * COMPACT_LOT_STEP;
      const compactRoutes: Array<{jacket: string; hat: string; pts: Array<[number, number]>}> = [
        {
          jacket: "#d9623b",
          hat: "#ffd640",
          pts: [
            [p1, p1],
            [p1, -p1],
            [-p1, -p1],
            [-p1, p1],
          ],
        },
        {
          jacket: "#2f6fbe",
          hat: "#fbf8f2",
          pts: [
            [-p1, -p1],
            [-p1, p1],
            [p1, p1],
            [p1, -p1],
          ],
        },
      ];
      compactRoutes.forEach((r, idx) => {
        const w = createInspectorFigure(mats, r.jacket, r.hat, r.pts, 300 + idx * 17);
        group.add(w.group);
        island.walkers.push(w);
      });
    } else {
      // Single-island mode (kit.html): preserve original 5×5 layout & countryside exactly
      const innerSpan = (GRID_RING + 0.5) * LOT_SIZE;
      const trackEnd = half - 3.0;
      const avenueCoords = [-1.5 * LOT_SIZE, -0.5 * LOT_SIZE, 0.5 * LOT_SIZE, 1.5 * LOT_SIZE];

      for (const c of avenueCoords) {
        const isInner = Math.abs(c) < LOT_SIZE;
        const len = isInner ? trackEnd * 2 : innerSpan * 2 + PATH_W;
        const w = isInner ? PATH_W : PATH_W * 0.85;
        const pathXKey = `pathX:${len.toFixed(2)}:${w.toFixed(2)}`;
        const pathZKey = `pathZ:${w.toFixed(2)}:${len.toFixed(2)}`;
        let pathX = this.sharedGeoCache.get(pathXKey);
        if (!pathX) {
          pathX = new THREE.BoxGeometry(len, 0.04, w);
          this.sharedGeoCache.set(pathXKey, pathX);
        }
        let pathZ = this.sharedGeoCache.get(pathZKey);
        if (!pathZ) {
          pathZ = new THREE.BoxGeometry(w, 0.04, len);
          this.sharedGeoCache.set(pathZKey, pathZ);
        }
        const pMat = mats.surface({color: "#f2deac", flat: true, shade: 0.18});

        const mx = new THREE.Mesh(pathX, pMat);
        mx.position.set(0, 0.025, c);
        const mz = new THREE.Mesh(pathZ, pMat);
        mz.position.set(c, 0.025, 0);
        group.add(mx, mz);

        for (let p = 0; p < 24; p++) {
          const posAlong = (rng() - 0.5) * (len - 2);
          const offAcross = (rng() - 0.5) * (w * 0.7);
          strokes.addSegment(
            [posAlong - 0.06, 0.065, c + offAcross],
            [posAlong + 0.06, 0.065, c + offAcross + 0.03],
            {color: p % 2 ? "#c99872" : "#cfc6b6", width: 0.07, minPx: 1.1, maxPx: 2.8, opacity: 0.7},
          );
          strokes.addSegment(
            [c + offAcross, 0.065, posAlong - 0.06],
            [c + offAcross + 0.03, 0.065, posAlong + 0.06],
            {color: p % 2 ? "#c99872" : "#cfc6b6", width: 0.07, minPx: 1.1, maxPx: 2.8, opacity: 0.7},
          );
        }
      }

      buildBoroughSquare(group, mats, strokes, boroAccent, rng);

      const orderedGrid: Array<{a: number; b: number; ring: number}> = [];
      for (let a = -WILD_RING; a <= WILD_RING; a++) {
        for (let b = -WILD_RING; b <= WILD_RING; b++) {
          if (a === 0 && b === 0) continue;
          const cx = a * LOT_SIZE;
          const cz = b * LOT_SIZE;
          if (Math.hypot(cx, cz) > half - 4.2) continue;
          orderedGrid.push({a, b, ring: Math.max(Math.abs(a), Math.abs(b))});
        }
      }
      orderedGrid.sort((p, q) => p.ring - q.ring || q.a + q.b - (p.a + p.b));

      cells.forEach((cell, idx) => {
        const slot = orderedGrid[idx];
        if (!slot) return;
        this.populateAgencyLot(
          island,
          cell,
          slot.a * LOT_SIZE,
          slot.b * LOT_SIZE,
          cell.agency === lookAgency && cell.open > 0,
          strokes,
          rng,
          mats,
        );
      });

      const countryKinds = ["pond", "woods", "orchard", "shed", "meadow", "pond", "woods", "meadow"] as const;
      for (let i = cells.length; i < orderedGrid.length; i++) {
        const slot = orderedGrid[i];
        const cx = slot.a * LOT_SIZE;
        const cz = slot.b * LOT_SIZE;
        const backSide = slot.a + slot.b < 0;
        const kind = backSide
          ? i % 2 === 0
            ? "woods"
            : "orchard"
          : countryKinds[i % countryKinds.length];
        this.populateCountrysideLot(island, kind, cx, cz, strokes, rng);
      }

      for (let g = 0; g < 160; g++) {
        const gx = (rng() - 0.5) * (half * 1.75);
        const gz = (rng() - 0.5) * (half * 1.75);
        if (Math.hypot(gx, gz) < 5.6 || Math.hypot(gx, gz) > half - 2.5) continue;
        strokes.addSegment([gx - 0.08, 0.055, gz], [gx + 0.08, 0.14, gz - 0.06], {
          color: g % 3 === 0 ? "#8fb065" : "#9fbd72",
          width: 0.05,
          minPx: 1.0,
          maxPx: 2.5,
          sway: 0.25,
        });
      }

      group.add(strokes.buildMesh());

      const p1 = 0.5 * LOT_SIZE;
      const p2 = 1.5 * LOT_SIZE;
      const routes: Array<{jacket: string; hat: string; pts: Array<[number, number]>}> = [
        {
          jacket: "#d9623b",
          hat: "#ffd640",
          pts: [
            [p1, p1],
            [p2, p1],
            [p2, -p1],
            [p1, -p1],
          ],
        },
        {
          jacket: "#2f6fbe",
          hat: "#fbf8f2",
          pts: [
            [-p1, p1],
            [p1, p1],
            [p1, p2],
            [-p1, p2],
          ],
        },
        {
          jacket: "#2aa585",
          hat: "#eedcbf",
          pts: [
            [-p1, -p1],
            [-p1, p1],
            [-p2, p1],
            [-p2, -p1],
          ],
        },
        {
          jacket: "#e0a020",
          hat: "#2c4174",
          pts: [
            [p1, -p1],
            [-p1, -p1],
            [-p1, -p2],
            [p1, -p2],
          ],
        },
      ];
      routes.forEach((r, idx) => {
        const w = createInspectorFigure(mats, r.jacket, r.hat, r.pts, 300 + idx * 17);
        group.add(w.group);
        island.walkers.push(w);
      });
    }

    // 6. Spawn Painted Butterflies over Healthy Blooms + Swirling Dry Leaves over Backlogged Lots!
    if (island.flowerHeads.length > 0) {
      const bfCount = isAll5 ? 4 : 14;
      for (let b = 0; b < bfCount; b++) {
        const start = pick(island.flowerHeads, rng);
        const goal = pick(island.flowerHeads, rng);
        const [wa, wb] = BUTTERFLY_WINGS[b % BUTTERFLY_WINGS.length];
        island.butterflies.push({
          pos: [start[0], start[1] + 0.6 + rng() * 0.8, start[2]],
          goal,
          rest: rng() * 2,
          wingA: wa,
          wingB: wb,
          phase: rng() * 6.28,
          seed: b * 11.3,
        });
      }
    }

    for (const lot of island.lots) {
      if (lot.cell.health < 0.65) {
        const leafCount = lot.isLookFirst ? 9 : 5;
        for (let l = 0; l < leafCount; l++) {
          island.fallingLeaves.push({
            origin: [lot.lotX, lot.lotZ],
            pos: [
              lot.lotX + (rng() - 0.5) * 4.5,
              0.4 + rng() * 2.2,
              lot.lotZ + (rng() - 0.5) * 4.5,
            ],
            color: l % 2 === 0 ? "#d9623b" : "#e0a020",
            phase: rng() * 6.28,
            age: rng() * 5,
          });
        }
      }
    }

    if (isAll5) {
      this.batchedGeos.push(...batchIslandStaticMeshes(group, batchMats));
    }

    return island;
  }

  private addGrassClump(
    strokes: StrokeBatch,
    x: number,
    z: number,
    h: number,
    rng: () => number,
    colors: readonly string[] = ["#6d9443", "#7fa452", "#93b863"],
  ): void {
    const blades = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < blades; i++) {
      const leanX = (i / Math.max(1, blades - 1) - 0.5) * 0.36 + (rng() - 0.5) * 0.1;
      const leanZ = (rng() - 0.5) * 0.24;
      const bh = h * (0.65 + rng() * 0.45);
      strokes.addPolyline(
        [
          [x, 0.04, z],
          [x + leanX * 0.45, 0.04 + bh * 0.55, z + leanZ * 0.45],
          [x + leanX, 0.04 + bh, z + leanZ],
        ],
        {
          color: pick(colors, rng),
          width: 0.048,
          minPx: 1.0,
          maxPx: 2.8,
          sway: 0.55,
          taper: 0.9,
          seed: rng() * 100,
        },
      );
    }
  }

  private populateAgencyLot(
    island: IslandRecord,
    cell: Cell,
    lotX: number,
    lotZ: number,
    isLookFirst: boolean,
    strokes: StrokeBatch,
    rng: () => number,
    mats: GouacheMaterialLibrary = this.mats,
  ): void {
    const isAll5 = this.layoutMode === "all5";
    const lotStep = isAll5 ? COMPACT_LOT_STEP : LOT_SIZE;
    const bedCount = bedCountForTotal(cell.total);
    const offsets = BED_OFFSETS[bedCount];
    const bedCenters: Array<[number, number]> = [];
    const parent = island.group;

    // Stepping stones from the front-right path corner into the lot
    const cornerX = lotX + lotStep / 2 - PATH_W / 2 - 0.35;
    const cornerZ = lotZ + lotStep / 2 - PATH_W / 2 - 0.35;
    for (let s = 0; s < 4; s++) {
      const t = s / 3.5;
      const sx = cornerX - t * 1.55 + (s % 2 ? 0.1 : -0.1);
      const sz = cornerZ - t * 1.55 + (s % 2 ? -0.1 : 0.1);
      const sm = new THREE.Mesh(
        this.sharedStoneGeo,
        mats.surface({color: "#d8d2c6", flat: true, shade: 0.35}),
      );
      sm.position.set(sx, 0.05, sz);
      parent.add(sm);
    }

    // Every agency gets a themed lot; codes without their own (small or unknown) get the civic office.
    const builder = LOT_BUILDERS[cell.agency] ?? CIVIC_LOT;
    if (builder) {
      // Themed lot: build into a temporary group so we can tag any animated direct meshes before batching
      const lotGroup = new THREE.Group();
      const animator = builder({
        parent: isAll5 ? lotGroup : parent,
        mats,
        strokes,
        cell,
        lotX,
        lotZ,
        isLookFirst,
        rng: makeRng(lotSeed(cell)),
        geoCache: this.sharedGeoCache,
      });
      if (this.layoutMode === "all5") {
        if (animator) {
          const directMeshes = lotGroup.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
          if (directMeshes.length) {
            const snap = directMeshes.map(m => ({
              p: m.position.toArray(),
              r: [m.rotation.x, m.rotation.y, m.rotation.z],
              s: m.scale.toArray(),
              v: m.visible,
            }));
            const noopDyn = {
              addSegment() {},
              addPolyline() {},
            } as unknown as StrokeBatch;
            for (const sampleT of [0.05, 0.73, 1.87, 3.41, 6.19]) {
              animator(sampleT, noopDyn, 1);
              for (let i = 0; i < directMeshes.length; i++) {
                const m = directMeshes[i];
                const b = snap[i];
                if (
                  m.visible !== b.v ||
                  Math.abs(m.position.x - b.p[0]) > 1e-5 ||
                  Math.abs(m.position.y - b.p[1]) > 1e-5 ||
                  Math.abs(m.position.z - b.p[2]) > 1e-5 ||
                  Math.abs(m.rotation.x - b.r[0]) > 1e-5 ||
                  Math.abs(m.rotation.y - b.r[1]) > 1e-5 ||
                  Math.abs(m.rotation.z - b.r[2]) > 1e-5 ||
                  Math.abs(m.scale.x - b.s[0]) > 1e-5 ||
                  Math.abs(m.scale.y - b.s[1]) > 1e-5 ||
                  Math.abs(m.scale.z - b.s[2]) > 1e-5
                ) {
                  m.userData.isDynamic = true;
                }
              }
            }
            animator(0, noopDyn, 1);
          }
        }
        while (lotGroup.children.length > 0) {
          parent.add(lotGroup.children[0]);
        }
      }
      if (animator) island.lotAnimators.push(animator);
    } else {
      // Garden lot: park bench on 1-2 bed lots, picket fence on healthy lots, then the raised beds
      if (bedCount <= 2) {
        buildParkBench(parent, this.mats, strokes, lotX + 2.1, lotZ + 2.55, 0);
      }
      if (cell.health >= 0.78) {
        // Neat white picket corner fence on healthy agency lots
        const fenceEdge = LOT_SIZE / 2 - PATH_W / 2 - 0.32;
        const picketGeo = new THREE.BoxGeometry(0.1, 0.52, 0.05);
        for (let p = 0; p < 5; p++) {
          addRuledMesh(
            parent,
            picketGeo,
            this.mats,
            strokes,
            "#fbf8f2",
            [lotX - 1.8 + p * 0.48, 0.28, lotZ + fenceEdge],
          );
        }
        const railGeo = new THREE.BoxGeometry(2.1, 0.05, 0.04);
        addRuledMesh(
          parent,
          railGeo,
          this.mats,
          strokes,
          "#fbf8f2",
          [lotX - 0.84, 0.4, lotZ + fenceEdge],
        );
      }

      // Build 1 to 4 raised wooden beds & plant 3×3 slots inside each bed according to cell.health!
      const openShare = cell.total > 0 ? cell.open / cell.total : 0;
      let slotGlobal = 0;

      for (const [ox, oz] of offsets) {
        const bx = lotX + ox;
        const bz = lotZ + oz;
        bedCenters.push([bx, bz]);
        const {soilY} = buildRaisedBed(parent, this.mats, strokes, bx, bz, BED_W, rng);

        for (let gx = -1; gx <= 1; gx++) {
          for (let gz = -1; gz <= 1; gz++) {
            slotGlobal++;
            const px = bx + gx * 0.84 + (rng() - 0.5) * 0.12;
            const pz = bz + gz * 0.84 + (rng() - 0.5) * 0.12;

            if (cell.health >= 0.72) {
              // Healthy lot: lush blooms in nearly every slot
              if (rng() > openShare * 1.2) {
                const head = plantHealthyBloom(
                  parent,
                  this.mats,
                  strokes,
                  px,
                  soilY,
                  pz,
                  slotGlobal + cell.total,
                  rng,
                );
                island.flowerHeads.push(head);
              }
            } else if (cell.health >= 0.45) {
              // Aging lot: mix of yellowing scrub, bare soil, and an occasional surviving flower
              if (slotGlobal % 3 === 0) {
                plantNeglectedScrub(parent, this.mats, strokes, px, soilY, pz, false, rng);
              } else if (slotGlobal % 4 === 1) {
                plantHealthyBloom(parent, this.mats, strokes, px, soilY, pz, slotGlobal, rng);
              }
            } else {
              // Backlogged / Escalate-First lot (e.g., Parks DPR 41 open, TLC 77% open):
              // Dense tangled rust/clay weeds + bare soil + fallen tree branches!
              if (slotGlobal % 2 === 0 || isLookFirst) {
                plantNeglectedScrub(parent, this.mats, strokes, px, soilY, pz, true, rng);
              }
            }
          }
        }

        // Fallen broken tree limb across Parks / severe backlog beds
        if (cell.health < 0.62 && (cell.agency === "DPR" || isLookFirst)) {
          addFallenTreeBranch(
            parent,
            this.mats,
            strokes,
            bx + 0.1,
            soilY,
            bz + 0.05,
            2.25,
            0.55 + ox * 0.2,
          );
        }
      }
    }

    // Escalation Pennant Flagpole on the #1 "Look here first" agency lot
    if (isLookFirst) {
      const poleX = lotX + (isAll5 ? 2.65 : 2.85);
      const poleZ = lotZ - (isAll5 ? 2.45 : 2.65);
      const poleKey = isAll5 ? "lookfirst:pole:all5" : "lookfirst:pole";
      const poleH = isAll5 ? 3.35 : 2.55;
      const poleR = isAll5 ? 0.08 : 0.055;
      let poleGeo = this.sharedGeoCache.get(poleKey);
      if (!poleGeo) {
        poleGeo = new THREE.CylinderGeometry(poleR * 0.85, poleR, poleH, 7);
        this.sharedGeoCache.set(poleKey, poleGeo);
      }
      addRuledMesh(parent, poleGeo, mats, strokes, "#4a3528", [poleX, poleH / 2, poleZ]);

      const bannerKey = isAll5 ? "lookfirst:banner:all5" : "lookfirst:banner";
      let bannerGeo = this.sharedGeoCache.get(bannerKey);
      if (!bannerGeo) {
        const bw = isAll5 ? 1.85 : 1.15;
        const bh = isAll5 ? 0.88 : 0.52;
        const bannerShape = new THREE.Shape([
          new THREE.Vector2(0, 0),
          new THREE.Vector2(bw, -bh * 0.45),
          new THREE.Vector2(0, -bh),
        ]);
        bannerGeo = new THREE.ExtrudeGeometry(bannerShape, {depth: isAll5 ? 0.06 : 0.04, bevelEnabled: false});
        this.sharedGeoCache.set(bannerKey, bannerGeo);
      }
      const bannerMesh = new THREE.Mesh(
        bannerGeo,
        mats.surface({color: "#d9623b", flat: true, shade: 0.2, swayAmp: 0.65, swayBaseY: 1.5}),
      );
      bannerMesh.position.set(poleX + 0.04, isAll5 ? 3.28 : 2.48, poleZ);
      if (isAll5) {
        const hull = new THREE.Mesh(
          bannerGeo,
          mats.outlineHull(1.5, "#8a2d12", 0.65, 1.5),
        );
        hull.layers.set(1);
        bannerMesh.add(hull);
      }
      parent.add(bannerMesh);
    }

    // Invisible forgiving hit box covering the entire Agency Lot
    const hitMesh = new THREE.Mesh(this.sharedHitGeo, this.sharedHitMat);
    hitMesh.position.set(lotX, 0.9, lotZ);
    parent.add(hitMesh);

    const rec: AgencyLotRecord = {
      cell,
      lotX,
      lotZ,
      bedCount,
      bedCenters,
      bedWidth: BED_W,
      // In all5 mode, float the small tag above the lot so it never blocks hovering the lot itself
      tagWorldPos: isAll5
        ? new THREE.Vector3(lotX - 0.65, 2.55, lotZ - 0.65)
        : new THREE.Vector3(lotX + 1.4, 0.35, lotZ + 2.85),
      hitMesh,
      isLookFirst,
      island,
    };
    island.lots.push(rec);
    this.lots.push(rec);
    this.hitMeshes.push(hitMesh);
    this.meshToLot.set(hitMesh, rec);
  }

  private populateCountrysideLot(
    island: IslandRecord,
    kind: "pond" | "woods" | "orchard" | "shed" | "meadow",
    cx: number,
    cz: number,
    strokes: StrokeBatch,
    rng: () => number,
  ): void {
    const parent = island.group;
    if (kind === "pond") {
      buildCountryPond(parent, this.mats, strokes, cx, cz, 2.9, 2.2, rng);
      buildStorybookTree(parent, this.mats, strokes, "blossom", cx - 2.6, cz - 2.3, 0.9, rng);
    } else if (kind === "woods") {
      buildStorybookTree(parent, this.mats, strokes, "pine", cx - 2.1, cz - 2.0, 1.05, rng);
      buildStorybookTree(parent, this.mats, strokes, "pine", cx + 1.8, cz - 2.2, 0.92, rng);
      buildStorybookTree(parent, this.mats, strokes, "birch", cx - 0.4, cz + 1.6, 0.95, rng);
      for (let g = 0; g < 6; g++) {
        this.addGrassClump(
          strokes,
          cx + (rng() - 0.5) * 5.5,
          cz + (rng() - 0.5) * 5.5,
          0.48,
          rng,
        );
      }
    } else if (kind === "orchard") {
      for (const ox of [-1.75, 1.75]) {
        for (const oz of [-1.75, 1.75]) {
          buildStorybookTree(
            parent,
            this.mats,
            strokes,
            (ox + oz) % 2 === 0 ? "blossom" : "oak",
            cx + ox,
            cz + oz,
            0.88,
            rng,
          );
        }
      }
    } else if (kind === "shed") {
      buildGardenShed(parent, this.mats, strokes, cx - 0.8, cz - 0.7);
      buildStorybookTree(parent, this.mats, strokes, "oak", cx + 2.3, cz - 2.0, 0.95, rng);
      buildParkBench(parent, this.mats, strokes, cx + 1.6, cz + 2.1, 0);
    } else {
      // Wildflower meadow + bench
      buildStorybookTree(parent, this.mats, strokes, "birch", cx - 2.2, cz - 1.9, 0.95, rng);
      buildParkBench(parent, this.mats, strokes, cx + 1.2, cz - 1.8, Math.PI / 4);
      for (let f = 0; f < 10; f++) {
        const fx = cx + (rng() - 0.5) * 5.6;
        const fz = cz + (rng() - 0.5) * 5.6;
        const head = plantHealthyBloom(parent, this.mats, strokes, fx, 0.04, fz, f, rng);
        island.flowerHeads.push(head);
      }
    }
  }

  private getFreeRect() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const insets = this.callbacks.getFreeInsets?.() ?? {left: 16, top: 16, right: 16, bottom: 80};
    return computeFreeRect(w, h, insets);
  }

  /** Scales island(s) smoothly when switching Raw count / Per 100k / No NYPD. */
  public applySizeMode(mode: SizeMode, animate = true): void {
    this.sizeMode = mode;
    if (!this.currentSummary || !this.islands.length) return;

    if (this.layoutMode === "all5") {
      const scales = computeBoroughScales(this.currentSummary.boroughs, mode);
      for (const isl of this.islands) {
        const s = scales[isl.borough.name] ?? 1;
        isl.placement.scale = s;
        if (!this.introFinished) {
          gsap.killTweensOf(isl.group.scale);
          continue;
        }
        if (animate && !this.paused) {
          gsap.to(isl.group.scale, {
            x: s,
            y: 1,
            z: s,
            duration: 0.6,
            ease: "power3.out",
            onUpdate: () => {
              this.dynamicDirty = true;
              this.emitTags();
            },
          });
        } else {
          gsap.killTweensOf(isl.group.scale);
          isl.group.scale.set(s, 1, s);
        }
      }
      this.dynamicDirty = true;
      this.emitTags();
      return;
    }

    if (!this.activeBorough) return;
    // Same rule as the five-island view: island area follows the active metric (computeBoroughScales).
    const s = computeBoroughScales(this.currentSummary.boroughs, mode)[this.activeBorough.name] ?? 1;
    if (animate && !this.paused) {
      gsap.to(this.islandGroup.scale, {
        x: s,
        y: 1,
        z: s,
        duration: 0.6,
        ease: "power3.out",
        onUpdate: () => {
          this.dynamicDirty = true;
          this.emitTags();
        },
      });
    } else {
      gsap.killTweensOf(this.islandGroup.scale);
      this.islandGroup.scale.set(s, 1, s);
      this.dynamicDirty = true;
      this.emitTags();
    }
  }

  public fitAll(animate = true): void {
    this.focusedLot = null;
    this.spotlight = 0;
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    if (this.layoutMode === "all5") {
      this.focusedBoroughName = null;
      const placements = this.islands.map(i => i.placement);
      const bounds = computeArchipelagoScreenBounds(placements);
      const freeRect = this.getFreeRect();
      const fit = computeCameraFit(bounds, freeRect, w, h, this.minZoom, 36, 12);
      this.flyTo(fit.targetX, fit.targetZ, fit.zoom, animate);
      return;
    }

    const idealZoom = THREE.MathUtils.clamp(Math.min(w / 62, (h - 90) / 44), this.minZoom, 32);
    this.flyTo(0.8, 1.8, idealZoom, animate);
  }

  public focusBorough(boroughName: string, animate = true): void {
    this.focusedLot = null;
    this.spotlight = 0;
    if (this.layoutMode === "all5") {
      const isl = this.islands.find(i => i.borough.name === boroughName);
      if (!isl) return;
      this.focusedBoroughName = boroughName;
      const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
      const bounds = computePlacementScreenBounds(isl.placement, 4.2);
      const freeRect = this.getFreeRect();
      const fit = computeCameraFit(bounds, freeRect, w, h, this.minZoom, 44, 18);
      this.flyTo(fit.targetX, fit.targetZ, fit.zoom, animate);
      return;
    }

    if (boroughName !== this.activeBoroughName) {
      this.setBorough(boroughName);
      return;
    }
    this.fitAll(animate);
  }

  public focusAgencyLot(agencyCode: string, animate = true, boroughName?: string): void {
    const lot =
      this.lots.find(
        l =>
          l.cell.agency === agencyCode &&
          (!boroughName || l.cell.borough === boroughName),
      ) ?? this.lots.find(l => l.cell.agency === agencyCode);
    if (!lot) return;
    this.selectedAgency = agencyCode;
    this.selectedBorough = lot.cell.borough;
    this.spotlight = 0;
    this.dynamicDirty = true;
    this.focusedLot = lot;
    this.frameLot(lot, animate);
  }

  /** Zooms in on the Look here first lot (the one with the most waiting) and lights it up. */
  public focusLookFirst(animate = true): boolean {
    let best: AgencyLotRecord | null = null;
    for (const lot of this.lots) {
      if (!lot.isLookFirst) continue;
      if (!best || lot.cell.open > best.cell.open) best = lot;
    }
    if (!best) return false;
    this.selectedAgency = null;
    this.selectedBorough = null;
    this.focusedLot = best;
    this.spotlight = 1;
    this.dynamicDirty = true;
    this.frameLot(best, animate, true);
    return true;
  }

  /** Frames one lot and its neighbours inside the free area (clear of the right card and the HUD). */
  private frameLot(lot: AgencyLotRecord, animate: boolean, wide = false): void {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const s = lot.island.group.scale.x;
    const {east, north} = worldXZToEastNorth(
      lot.island.placement.worldX + lot.lotX * s,
      lot.island.placement.worldZ + lot.lotZ * s,
    );
    // About one lot of context on each side; buildings stand ~4 units above the ground.
    const half = (wide ? 11 : 7.2) * s;
    const bounds = {
      minEast: east - half,
      maxEast: east + half,
      minNorthScreen: (north - half) * SIN_ELEV - 1,
      maxNorthScreen: (north + half) * SIN_ELEV + 4 * s,
    };
    const maxFocusZoom = this.layoutMode === "all5" ? (wide ? 24 : 34) : 48;
    const fit = computeCameraFit(bounds, this.getFreeRect(), w, h, this.minZoom, maxFocusZoom, 28);
    this.flyTo(fit.targetX, fit.targetZ, fit.zoom, animate);
  }

  private flyTo(x: number, z: number, zoom: number, animate: boolean): void {
    this.velocity.set(0, 0, 0);
    this.zoomGoal = null;
    const clamped = THREE.MathUtils.clamp(zoom, this.minZoom, this.maxZoom);
    if (animate && !this.paused) {
      gsap.killTweensOf(this.target);
      gsap.killTweensOf(this);
      gsap.to(this.target, {
        x,
        z,
        duration: 0.65,
        ease: "power3.inOut",
        onUpdate: () => this.updateCamera(),
      });
      gsap.to(this, {
        zoom: clamped,
        duration: 0.65,
        ease: "power3.inOut",
        onUpdate: () => this.updateCamera(),
      });
    } else {
      gsap.killTweensOf(this.target);
      gsap.killTweensOf(this);
      this.target.set(x, 0, z);
      this.zoom = clamped;
      this.updateCamera();
    }
  }

  public zoomBy(factor: number): void {
    this.focusedLot = null;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const base = this.zoomGoal ? this.zoomGoal.zoom : this.zoom;
    this.zoomGoal = {
      zoom: THREE.MathUtils.clamp(base * factor, this.minZoom, this.maxZoom),
      sx: w / 2,
      sy: h / 2,
    };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.dynamicDirty = true;
    if (paused && this.layoutMode === "all5" && !this.introFinished && this.islands.length > 0) {
      this.finishIntro();
    }
  }

  private finishIntro(): void {
    if (this.introFinished) return;
    this.introFinished = true;
    this.lookFirstPulse = 0;
    for (const isl of this.islands) {
      isl.introReveal = 1;
      isl.tagVisible = true;
      isl.group.visible = true;
      isl.group.scale.set(isl.placement.scale, 1, isl.placement.scale);
      if (isl.islandUniforms) {
        isl.islandUniforms.uReveal.value.w = 1;
      }
    }
    this.dynamicDirty = true;
    this.emitTags();
    this.callbacks.onIntroDone?.();
  }

  private syncAll5Intro(dt: number): void {
    if (this.introFinished) return;
    this.introElapsed += dt;

    const R = this.shared.uCamRight.value;
    const U = this.shared.uCamUp.value;
    const islandsEnd = Math.max(0, this.islands.length - 1) * INTRO_STAGGER_S + INTRO_ISLAND_DUR_S;
    let tagsChanged = false;

    for (const isl of this.islands) {
      const start = isl.introRank * INTRO_STAGGER_S;
      const rawP = THREE.MathUtils.clamp((this.introElapsed - start) / INTRO_ISLAND_DUR_S, 0, 1);
      const eased = 1 - Math.pow(1 - rawP, 3);
      isl.introReveal = eased;
      isl.group.visible = rawP > 0;

      const pop = 0.88 + 0.12 * eased;
      const s = isl.placement.scale * pop;
      isl.group.scale.set(s, 0.86 + 0.14 * eased, s);

      if (isl.islandUniforms) {
        const cx = isl.placement.worldX * R.x + isl.placement.worldZ * R.z;
        const cy = isl.placement.worldX * U.x + isl.placement.worldZ * U.z;
        isl.islandUniforms.uReveal.value.set(cx, cy, isl.localRadius * isl.placement.scale, eased);
      }

      const shouldShowTag = rawP >= 0.92;
      if (shouldShowTag && !isl.tagVisible) {
        isl.tagVisible = true;
        tagsChanged = true;
      }
    }

    if (this.introElapsed >= islandsEnd) {
      const pulseT = (this.introElapsed - islandsEnd) / INTRO_PULSE_DUR_S;
      if (pulseT < 1) {
        this.lookFirstPulse = Math.sin(pulseT * Math.PI);
        this.dynamicDirty = true;
      } else {
        this.finishIntro();
        return;
      }
    }

    if (tagsChanged) {
      this.emitTags();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  private updateCamera(): void {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const worldPerCssPx = 1 / this.zoom;

    this.camera.left = (-w * worldPerCssPx) / 2;
    this.camera.right = (w * worldPerCssPx) / 2;
    this.camera.top = (h * worldPerCssPx) / 2;
    this.camera.bottom = (-h * worldPerCssPx) / 2;

    this.camera.position
      .copy(this.target)
      .addScaledVector(this.shared.uCamForward.value, -this.camDist);
    this.camera.up.copy(this.shared.uCamUp.value);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);

    this.shared.uWorldPerPx.value = worldPerCssPx / dpr;
    this.shared.uDpr.value = dpr;

    this.emitTags();
  }

  private emitTags(): void {
    if (!this.callbacks.onTagsUpdate || !this.islands.length) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const v = new THREE.Vector3();
    const tags: IslandTagAnchor[] = [];

    for (const isl of this.islands) {
      isl.group.updateMatrixWorld(true);
      const b = isl.borough;

      // In single-island mode (kit.html) keep the original central oak anchor;
      // in all5 mode place the borough pill centered above the island's top edge.
      if (this.layoutMode === "all5") {
        const maxN = isl.placement.localBounds ? isl.placement.localBounds.maxNorth : 19;
        const isFocused = this.focusedBoroughName === b.name;
        const topNorth = maxN * (isFocused ? 0.84 : 0.74);
        const topXZ = eastNorthToWorldXZ(0, topNorth);
        v.set(topXZ.x, isFocused ? 3.55 : 2.8, topXZ.z)
          .applyMatrix4(isl.group.matrixWorld)
          .project(this.camera);
      } else {
        v.set(0, 6.2, 0).applyMatrix4(isl.group.matrixWorld).project(this.camera);
      }

      const bx = (v.x * 0.5 + 0.5) * w;
      const by = (-v.y * 0.5 + 0.5) * h;
      const bOnScreen = bx > -120 && bx < w + 120 && by > -60 && by < h + 60;

      tags.push({
        id: `borough:${b.name}`,
        kind: "borough",
        borough: b,
        title: b.name,
        subtitle:
          this.layoutMode === "all5"
            ? `${b.open} open`
            : this.sizeMode === "raw"
              ? `${b.total.toLocaleString()} req · ${b.open} open`
              : this.sizeMode === "noNypd"
                ? `${(b.per100kExcludingNypd ?? 0).toFixed(1)} / 100k ex-NYPD`
                : `${(b.per100k ?? 0).toFixed(1)} / 100k · ${b.open} open`,
        color: BOROUGH_COLORS[b.name] ?? GOUACHE.clay,
        x: bx,
        y: by,
        visible: this.layoutMode === "all5" ? bOnScreen && isl.tagVisible : true,
      });

      const isAll5 = this.layoutMode === "all5";
      const showPlots = isAll5
        ? (this.focusedBoroughName === b.name && this.zoom >= 9.0) || this.zoom >= 15.0
        : this.zoom >= 13.5;

      for (const lot of isl.lots) {
        if (isAll5 && lot.cell.open <= 0 && !lot.isLookFirst) continue;
        v.copy(lot.tagWorldPos).applyMatrix4(isl.group.matrixWorld).project(this.camera);
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        const onScreen = sx > -80 && sx < w + 80 && sy > -40 && sy < h + 40;
        const tier = healthTier(lot.cell.health);
        const name = AGENCY_NAMES[lot.cell.agency] ?? lot.cell.agency;

        tags.push({
          id: `plot:${lot.cell.borough}:${lot.cell.agency}`,
          kind: "plot",
          borough: b,
          cell: lot.cell,
          code: lot.cell.agency,
          title: name,
          subtitle:
            lot.cell.open > 0
              ? `${lot.cell.open} open`
              : `${lot.cell.total.toLocaleString()} closed`,
          color: tier.fill,
          urgent: lot.isLookFirst || lot.cell.health < 0.4,
          x: sx,
          y: sy,
          visible: onScreen && showPlots && (!isAll5 || isl.tagVisible),
        });
      }
    }

    this.callbacks.onTagsUpdate(tags);
  }

  private updateDynamicLife(dt: number, timeSec: number): void {
    if (this.paused && !this.dynamicDirty) return;
    this.dynamicDirty = false;

    const dyn = this.dynamicStrokes;
    dyn.clear();

    const drawRoundedRectLoop = (
      isl: IslandRecord,
      cx: number,
      cz: number,
      halfSpan: number,
      color: string,
      pxMin: number,
      width = 0.14,
      maxPx = 5.5,
      opacity = 0.96,
    ) => {
      const s = isl.group.scale.x;
      const wx = isl.placement.worldX;
      const wz = isl.placement.worldZ;
      const r = 0.55;
      const e = halfSpan - r;
      const pts: Array<[number, number, number]> = [];
      const corners: Array<[number, number, number]> = [
        [e, e, 0],
        [-e, e, 0.5],
        [-e, -e, 1.0],
        [e, -e, 1.5],
      ];
      for (const [ox, oz, startHalfPi] of corners) {
        for (let i = 0; i <= 4; i++) {
          const ang = (startHalfPi + i / 8) * Math.PI;
          pts.push([
            wx + (cx + ox + Math.cos(ang) * r) * s,
            0.08,
            wz + (cz + oz + Math.sin(ang) * r) * s,
          ]);
        }
      }
      pts.push(pts[0]);
      dyn.addPolyline(pts, {color, width, minPx: pxMin, maxPx, opacity, taper: 0});
    };

    const isAll5 = this.layoutMode === "all5";
    for (const isl of this.islands) {
      if (!isl.group.visible || isl.introReveal < 0.85) continue;
      for (const lot of isl.lots) {
        const isSel =
          lot.cell.agency === this.selectedAgency &&
          (!this.selectedBorough || lot.cell.borough === this.selectedBorough);
        const isHov = lot === this.hoveredLot;
        if (isSel) {
          drawRoundedRectLoop(isl, lot.lotX, lot.lotZ, 3.85, "#2b2a27", 3.0);
        } else if (isHov) {
          drawRoundedRectLoop(isl, lot.lotX, lot.lotZ, 3.85, "#a8411f", 2.6);
        } else if (lot.isLookFirst) {
          if (isAll5) {
            const p = this.lookFirstPulse;
            const breathe = Math.sin(timeSec * 3.0) * 0.4;
            const sp = this.spotlight;
            if (sp > 0) {
              // Spotlight while the camera is on this lot: a wide soft halo and a ripple that keeps moving out.
              const beat = 0.5 + 0.5 * Math.sin(timeSec * 2.4);
              drawRoundedRectLoop(isl, lot.lotX, lot.lotZ, 4.35 + beat * 0.25, "#f2a27e", 7 + beat * 4, 0.7, 18, 0.32 * sp);
              const ripple = (timeSec * 0.55) % 1;
              drawRoundedRectLoop(isl, lot.lotX, lot.lotZ, 3.9 + ripple * 2.2, "#d9623b", 3.2, 0.24, 8, (1 - ripple) * 0.75 * sp);
            }
            // Outer warm clay glow halo
            drawRoundedRectLoop(
              isl,
              lot.lotX,
              lot.lotZ,
              4.02 + p * 0.28,
              "#ea7d52",
              4.6 + p * 3.2 + breathe,
              0.46,
              12,
              0.38 + p * 0.35,
            );
            // Crisp clay outline
            drawRoundedRectLoop(
              isl,
              lot.lotX,
              lot.lotZ,
              3.84,
              "#d9623b",
              2.8 + p * 1.4 + breathe * 0.5,
              0.2,
              7.5,
              0.98,
            );
            // Expanding one-time pulse ring right after the five islands land
            if (p > 0.02) {
              drawRoundedRectLoop(
                isl,
                lot.lotX,
                lot.lotZ,
                3.85 + (1 - Math.abs(p - 0.5) * 0.2) * 1.15,
                "#d9623b",
                3.6,
                0.26,
                8,
                p * 0.72,
              );
            }
          } else {
            const pulse = 2.2 + Math.sin(timeSec * 3.2) * 0.6;
            drawRoundedRectLoop(isl, lot.lotX, lot.lotZ, 3.82, "#d9623b", pulse);
          }
        }
      }

      if (isl.dynamicStrokes) {
        isl.dynamicStrokes.clear();
        for (const animate of isl.lotAnimators) animate(timeSec, isl.dynamicStrokes, 1);
        isl.dynamicStrokes.flush();
      } else {
        const s = isl.group.scale.x;
        for (const animate of isl.lotAnimators) animate(timeSec, dyn, s);
      }
    }

    if (this.paused) {
      dyn.flush();
      return;
    }

    const R = this.shared.uCamRight.value;
    const U = this.shared.uCamUp.value;
    const stepT = Math.floor(timeSec * 11) / 11;

    for (const isl of this.islands) {
      if (!isl.group.visible || isl.introReveal < 0.85) continue;
      const s = isl.group.scale.x;
      const wx = isl.placement.worldX;
      const wz = isl.placement.worldZ;
      const atPic = (p: [number, number, number], r: number, u: number): [number, number, number] => [
        wx + p[0] * s + R.x * r + U.x * u,
        p[1] + R.y * r + U.y * u,
        wz + p[2] * s + R.z * r + U.z * u,
      ];

      // 2. Walk miniature inspectors along the 90° sandy grid avenues
      for (const w of isl.walkers) {
        if (w.pauseTimer > 0) {
          w.pauseTimer -= dt;
          w.legL.rotation.x = 0;
          w.legR.rotation.x = 0;
          w.armL.rotation.x = 0;
          w.armR.rotation.x = 0;
          continue;
        }
        const goal = w.waypoints[w.wpIndex];
        const dx = goal[0] - w.group.position.x;
        const dz = goal[1] - w.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.12) {
          w.wpIndex = (w.wpIndex + 1) % w.waypoints.length;
          w.pauseTimer = 0.8 + ((w.phase * 0.3) % 1.4);
        } else {
          const step = Math.min(dist, w.speed * dt);
          w.group.position.x += (dx / dist) * step;
          w.group.position.z += (dz / dist) * step;
          w.group.rotation.y = Math.atan2(dx, dz);
          w.phase += dt * 8.5;
          const swing = Math.sin(w.phase) * 0.48;
          w.legL.rotation.x = swing;
          w.legR.rotation.x = -swing;
          w.armL.rotation.x = -swing * 0.7;
          w.armR.rotation.x = swing * 0.7;
          w.group.position.y = 0.04 + Math.abs(Math.cos(w.phase)) * 0.035;
        }
      }

      // 3. Fluttering painted butterflies over healthy flower beds
      for (const bf of isl.butterflies) {
        if (bf.rest > 0) {
          bf.rest -= dt;
          if (bf.rest <= 0 && isl.flowerHeads.length) {
            bf.goal = isl.flowerHeads[Math.floor(Math.random() * isl.flowerHeads.length)];
          }
        } else {
          const tx = bf.goal[0];
          const ty = bf.goal[1] + 0.25;
          const tz = bf.goal[2];
          const dx = tx - bf.pos[0];
          const dy = ty - bf.pos[1];
          const dz = tz - bf.pos[2];
          const d = Math.hypot(dx, dy, dz);
          if (d < 0.14) {
            bf.rest = 1.6 + Math.random() * 2.4;
          } else {
            const sp = Math.min(d, 1.85 * dt);
            bf.pos[0] += (dx / d) * sp;
            bf.pos[1] += (dy / d) * sp;
            bf.pos[2] += (dz / d) * sp;
          }
        }
        const flying = bf.rest <= 0;
        const bob = flying ? Math.sin(stepT * 9 + bf.phase) * 0.13 : 0;
        const wingSpan = flying
          ? Math.floor(stepT * 9 + bf.phase) % 2 === 0
            ? 0.15
            : 0.055
          : 0.11 + 0.03 * Math.sin(stepT * 2 + bf.phase);
        const center: [number, number, number] = [bf.pos[0], bf.pos[1] + bob, bf.pos[2]];

        for (const side of [-1, 1]) {
          dyn.addSegment(atPic(center, side * 0.02, 0), atPic(center, side * wingSpan, 0.09), {
            color: bf.wingA,
            width: 0.11,
            minPx: 2.0,
            maxPx: 6.0,
            taper: 0.35,
            seed: bf.seed + side,
          });
          dyn.addSegment(atPic(center, side * 0.02, -0.01), atPic(center, side * wingSpan * 0.75, -0.07), {
            color: bf.wingB,
            width: 0.08,
            minPx: 1.6,
            maxPx: 4.5,
            taper: 0.35,
            seed: bf.seed + side * 3,
          });
        }
      }

      // 4. Swirling dry autumn leaves over neglected / backlogged agency lots
      for (const lf of isl.fallingLeaves) {
        lf.age += dt;
        lf.pos[1] -= 0.28 * dt;
        lf.pos[0] += Math.sin(lf.age * 1.9 + lf.phase) * 0.45 * dt;
        lf.pos[2] += Math.cos(lf.age * 1.6 + lf.phase) * 0.45 * dt;
        if (lf.pos[1] < 0.15) {
          lf.pos[0] = lf.origin[0] + (Math.random() - 0.5) * 4.5;
          lf.pos[1] = 2.0 + Math.random() * 1.2;
          lf.pos[2] = lf.origin[1] + (Math.random() - 0.5) * 4.5;
        }
        const spin = stepT * 4.2 + lf.phase;
        const dr = Math.cos(spin) * 0.09;
        const du = Math.sin(spin) * 0.06;
        dyn.addSegment(atPic(lf.pos, -dr, -du), atPic(lf.pos, dr, du), {
          color: lf.color,
          width: 0.085,
          minPx: 1.8,
          maxPx: 5.0,
          taper: 0.55,
          seed: lf.phase,
        });
      }
    }

    // 5. Occasional flock of V-shaped drawn birds gliding high over the scene
    const atWorldPic = (p: [number, number, number], r: number, u: number): [number, number, number] => [
      p[0] + R.x * r + U.x * u,
      p[1] + R.y * r + U.y * u,
      p[2] + R.z * r + U.z * u,
    ];
    this.nextFlockTimer -= dt;
    if (!this.birdFlock && this.nextFlockTimer <= 0) {
      const span = this.layoutMode === "all5" ? 110 : 32;
      this.birdFlock = {
        t: 0,
        dur: this.layoutMode === "all5" ? 18 : 12,
        from: [-span, -span * 0.75],
        to: [span, span * 0.68],
      };
    }
    if (this.birdFlock) {
      const fl = this.birdFlock;
      fl.t += dt;
      const k = fl.t / fl.dur;
      if (k >= 1) {
        this.birdFlock = null;
        this.nextFlockTimer = 11 + Math.random() * 10;
      } else {
        const bx = fl.from[0] + (fl.to[0] - fl.from[0]) * k;
        const bz = fl.from[1] + (fl.to[1] - fl.from[1]) * k;
        for (let b = 0; b < 4; b++) {
          const ox = (b % 2 === 0 ? 1 : -1) * Math.ceil(b / 2) * 1.1;
          const oz = -Math.ceil(b / 2) * 1.0;
          const flap = Math.sin(timeSec * 8.5 + b * 1.4) * 0.16;
          const c: [number, number, number] = [bx + ox, 9.5 + (b % 2) * 0.3, bz + oz];
          dyn.addSegment(atWorldPic(c, -0.38, flap), atWorldPic(c, 0, 0), {
            color: "#4a3528",
            width: 0.055,
            minPx: 1.3,
            maxPx: 3.0,
            taper: 0.65,
          });
          dyn.addSegment(atWorldPic(c, 0, 0), atWorldPic(c, 0.38, flap), {
            color: "#4a3528",
            width: 0.055,
            minPx: 1.3,
            maxPx: 3.0,
            taper: 0.65,
          });
        }
      }
    }

    dyn.flush();
  }

  private screenToGround(clientX: number, clientY: number, out: THREE.Vector3): boolean {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.ray.intersectPlane(this.dragPlane, out) !== null;
  }

  private clampTarget(x: number, z: number): [number, number] {
    return [
      THREE.MathUtils.clamp(x, this.panBounds.minX, this.panBounds.maxX),
      THREE.MathUtils.clamp(z, this.panBounds.minZ, this.panBounds.maxZ),
    ];
  }

  private zoomAboutPoint(sx: number, sy: number, nextZoom: number): void {
    const before = new THREE.Vector3();
    const okBefore = this.screenToGround(sx, sy, before);
    this.zoom = THREE.MathUtils.clamp(nextZoom, this.minZoom, this.maxZoom);
    this.updateCamera();
    if (okBefore) {
      const after = new THREE.Vector3();
      if (this.screenToGround(sx, sy, after)) {
        const [tx, tz] = this.clampTarget(
          this.target.x + (before.x - after.x),
          this.target.z + (before.z - after.z),
        );
        this.target.x = tx;
        this.target.z = tz;
        this.updateCamera();
      }
    }
  }

  private pickLot(clientX: number, clientY: number): AgencyLotRecord | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (!hits.length) return null;
    return this.meshToLot.get(hits[0].object) ?? null;
  }

  private updateHover(clientX: number, clientY: number): void {
    const picked = this.pickLot(clientX, clientY);
    if (picked !== this.hoveredLot) {
      this.hoveredLot = picked;
      this.dynamicDirty = true;
      this.canvas.style.cursor = picked ? "pointer" : this.dragging ? "grabbing" : "grab";
    }

    if (picked && this.callbacks.onHoverPlot) {
      const tier = healthTier(picked.cell.health);
      this.callbacks.onHoverPlot({
        cell: picked.cell,
        agencyName: AGENCY_NAMES[picked.cell.agency] ?? picked.cell.agency,
        tierLabel: tier.label,
        tierColor: tier.fill,
        screenX: clientX,
        screenY: clientY,
      });
    } else if (!picked && this.callbacks.onHoverPlot) {
      this.callbacks.onHoverPlot(null);
    }
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.waterScene?.resize(w, h, dpr);
    if (this.layoutMode === "all5" && this.currentSummary) {
      this.refreshLayout(false);
    } else {
      this.updateCamera();
    }
  };

  private bindEvents(): void {
    window.addEventListener("resize", this.handleResize);

    this.canvas.addEventListener("pointerdown", e => {
      this.dragging = true;
      this.dragMoved = false;
      this.velocity.set(0, 0, 0);
      this.zoomGoal = null;
      this.dragStart = {x: e.clientX, y: e.clientY};
      this.screenToGround(e.clientX, e.clientY, this.dragGroundAnchor);
      this.lastDragTarget.copy(this.target);
      this.lastDragTime = performance.now();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer edge cases
      }
      this.canvas.style.cursor = "grabbing";
    });

    this.canvas.addEventListener("pointermove", e => {
      if (!this.dragging) {
        this.updateHover(e.clientX, e.clientY);
        return;
      }
      const dist = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
      if (dist > 5 && !this.dragMoved) {
        this.dragMoved = true;
        this.focusedLot = null; // the analyst moved the map: panel refits should not snap back to a lot
      }
      if (!this.dragMoved) return;

      const nowGround = new THREE.Vector3();
      if (this.screenToGround(e.clientX, e.clientY, nowGround)) {
        const [tx, tz] = this.clampTarget(
          this.target.x + (this.dragGroundAnchor.x - nowGround.x),
          this.target.z + (this.dragGroundAnchor.z - nowGround.z),
        );
        this.target.x = tx;
        this.target.z = tz;
        this.updateCamera();
        this.screenToGround(e.clientX, e.clientY, this.dragGroundAnchor);

        const nowT = performance.now();
        const dt = Math.max(8, nowT - this.lastDragTime) / 1000;
        const instantVel = this.target.clone().sub(this.lastDragTarget).divideScalar(dt);
        this.velocity.lerp(instantVel, 0.55);
        this.lastDragTarget.copy(this.target);
        this.lastDragTime = nowT;
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (performance.now() - this.lastDragTime > 85) {
        this.velocity.set(0, 0, 0);
      }
      this.canvas.style.cursor = this.hoveredLot ? "pointer" : "grab";
      if (!this.dragMoved) {
        const picked = this.pickLot(e.clientX, e.clientY);
        if (picked) {
          this.selectedAgency = picked.cell.agency;
          this.selectedBorough = picked.cell.borough;
          this.focusAgencyLot(picked.cell.agency, true, picked.cell.borough);
          this.callbacks.onSelectPlot?.(picked.cell);
        }
      }
    };
    this.canvas.addEventListener("pointerup", endDrag);
    this.canvas.addEventListener("pointercancel", endDrag);
    this.canvas.addEventListener("pointerleave", () => {
      if (this.hoveredLot) {
        this.hoveredLot = null;
        this.dynamicDirty = true;
        this.callbacks.onHoverPlot?.(null);
      }
    });
    this.canvas.addEventListener("dblclick", e => {
      this.zoomGoal = {
        zoom: Math.min(this.maxZoom, this.zoom * 1.75),
        sx: e.clientX,
        sy: e.clientY,
      };
    });

    this.canvas.addEventListener(
      "wheel",
      e => {
        e.preventDefault();
        this.focusedLot = null;
        const unit = e.deltaMode === 1 ? 32 : 1;
        const factor = Math.exp(-e.deltaY * unit * 0.0022);
        const base = this.zoomGoal ? this.zoomGoal.zoom : this.zoom;
        this.zoomGoal = {
          zoom: THREE.MathUtils.clamp(base * factor, this.minZoom, this.maxZoom),
          sx: e.clientX,
          sy: e.clientY,
        };
      },
      {passive: false},
    );
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (!this.paused) {
      this.shared.uTime.value += dt;
    }

    if (this.layoutMode === "all5") {
      if (!this.introFinished && this.islands.length > 0) {
        if (this.paused) {
          this.finishIntro();
        } else {
          this.syncAll5Intro(dt);
        }
      }
    } else if (this.introProgress < 1) {
      // Single-island radial gouache intro paint-in reveal
      this.introProgress = Math.min(1, this.introProgress + (this.paused ? 1 : dt * 1.15));
      this.shared.uReveal.value.w = 1 - Math.pow(1 - this.introProgress, 3);
    }

    // Smooth exponential wheel zoom
    if (this.zoomGoal) {
      const k = 1 - Math.exp(-dt * 15);
      const next = Math.exp(
        Math.log(this.zoom) + (Math.log(this.zoomGoal.zoom) - Math.log(this.zoom)) * k,
      );
      this.zoomAboutPoint(this.zoomGoal.sx, this.zoomGoal.sy, next);
      if (Math.abs(Math.log(this.zoomGoal.zoom / this.zoom)) < 0.002) {
        this.zoomGoal = null;
      }
    }

    // Inertial pan coasting after releasing pointer drag
    if (!this.dragging && this.velocity.lengthSq() > 0.001) {
      const [tx, tz] = this.clampTarget(
        this.target.x + this.velocity.x * dt,
        this.target.z + this.velocity.z * dt,
      );
      this.target.x = tx;
      this.target.z = tz;
      this.velocity.multiplyScalar(Math.exp(-dt * 4.5));
      this.updateCamera();
    }

    this.updateDynamicLife(dt, this.shared.uTime.value);

    // Render water layer (below heading) + sun shadow pass + gouache islands pass (above heading)
    this.waterScene?.render(this.camera, this.target, this.islands);
    const viewSpan = Math.max(
      this.camera.right - this.camera.left,
      (this.camera.top - this.camera.bottom) / SIN_ELEV,
    );
    const shadowSpan =
      this.layoutMode === "all5" ? THREE.MathUtils.clamp(viewSpan * 0.85, 74, 240) : 74;
    this.sunShadow.render(this.renderer, this.scene, this.camera, this.target, shadowSpan);
    this.callbacks.onFrameStats?.(this.getStats());
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    gsap.killTweensOf(this.target);
    gsap.killTweensOf(this);
    for (const isl of this.islands) {
      gsap.killTweensOf(isl.group.scale);
      isl.staticStrokes.dispose();
      isl.dynamicStrokes?.dispose();
      isl.islandBatchMats?.dispose();
      isl.islandMats?.dispose();
    }
    for (const g of this.batchedGeos) g.dispose();
    this.batchedGeos = [];
    for (const geo of this.sharedGeoCache.values()) geo.dispose();
    this.sharedGeoCache.clear();
    this.sharedHitGeo.dispose();
    this.sharedHitMat.dispose();
    this.sharedStoneGeo.dispose();
    this.staticStrokes?.dispose();
    this.dynamicStrokes.dispose();
    this.batchMats.dispose();
    this.mats.dispose();
    this.sunShadow.dispose();
    this.waterScene?.dispose();
    this.renderer.dispose();
  }
}
