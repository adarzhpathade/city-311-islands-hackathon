// Painterly Gouache Water Layer (separate WebGL canvas below the masthead & islands).
// Renders:
//   1. Full-viewport calm muted blue-green gouache sea wash with brush strokes & paper grain
//   2. Per-island coastal shallows + animated soft foam/wave ring from baked polygon SDFs
//   3. Gently drifting gouache water ripple dashes (via GPU-instanced StrokeBatch)

import * as THREE from "three";
import type {GouacheSharedUniforms, IslandUniforms} from "./gouacheMaterials";
import {STROKE_LAYER, StrokeBatch} from "./strokeBatch";
import {
  computePolygonSignedDistanceField,
  hexToRgbArray,
  SDF_MIN_DIST,
  SDF_SPAN,
  WATER_PALETTE,
} from "./waterPalette";

const WATER_Y = -1.85; // Matches ISLAND_DEPTH in gouacheScene.ts

export interface WaterIslandSpec {
  boroughName: string;
  rimPts: ReadonlyArray<[number, number]>;
  worldX: number;
  worldZ: number;
  scale: number;
  islandUniforms?: IslandUniforms;
  ripples: [string, string, string];
  isAll5: boolean;
}

export interface WaterIslandSync {
  placement: {worldX: number; worldZ: number};
  group: {visible: boolean; scale: {x: number}};
}

const SEA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const NOISE_GLSL = /* glsl */ `
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vNoise1(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i), hash11(i + 1.0), f);
}

float vNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vNoise2(p);
    p = p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`;

const SEA_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform vec3 uTarget;
uniform vec2 uViewportCss;
uniform float uWorldPerPx;
uniform float uDpr;
uniform float uTime;
uniform float uWaterY;

uniform vec3 uSeaDeep;
uniform vec3 uSeaMid;
uniform vec3 uSeaWash;
uniform vec3 uSeaLight;

varying vec2 vUv;

${NOISE_GLSL}

// Flat-bristle gouache brushstroke texture matching gouacheMaterials.ts
vec2 waterGouacheBrush(vec2 pic, vec2 dir, float brushW, float seed) {
  vec2 perp = vec2(-dir.y, dir.x);
  float across = dot(pic, perp) / brushW;
  float along = dot(pic, dir) / brushW;
  across += (vNoise1(along * 0.72 + seed * 11.7) - 0.5) * 0.36;

  float lane = floor(across);
  float laneFrac = across - lane;
  float runLen = 2.8 + 2.8 * hash11(lane * 5.7 + seed);
  float segCoord = along / runLen + hash11(lane * 7.9 + seed) + (laneFrac - 0.5) * (laneFrac - 0.5) * 0.45;
  float segIdx = floor(segCoord);
  float segFrac = segCoord - segIdx;

  float id = lane * 29.3 + segIdx * 7.1 + seed;
  float prevId = id - 7.1;
  float blend = smoothstep(0.0, 0.26, segFrac);

  float deltaVal = mix(hash11(prevId), hash11(id), blend) - 0.5;
  float deltaTint = mix(hash11(prevId + 19.3), hash11(id + 19.3), blend) - 0.5;

  float bristle = (vNoise1(laneFrac * 6.0 + id) - 0.5) * 0.024;
  float val = deltaVal * 0.07 + (0.5 - segFrac) * 0.022 + bristle;
  return vec2(val, deltaTint * 0.06);
}

void main() {
  // Unproject screen pixel to exact water plane y = uWaterY
  vec2 px = (vUv - 0.5) * uViewportCss;
  vec3 p0 = uTarget + uCamRight * (px.x * uWorldPerPx) + uCamUp * (px.y * uWorldPerPx);
  float tPlane = (uWaterY - p0.y) / uCamForward.y;
  vec3 wp = p0 + tPlane * uCamForward;
  vec2 pic = vec2(dot(wp, uCamRight), dot(wp, uCamUp));

  // Broad wet-in-wet pigment washes in world XZ
  float washA = fbm2(wp.xz * 0.024 + vec2(3.1, 7.4));
  float washB = fbm2(wp.xz * 0.058 - vec2(11.3, 2.9));
  vec3 col = mix(uSeaDeep, uSeaMid, smoothstep(0.22, 0.76, washA));
  col = mix(col, uSeaWash, smoothstep(0.40, 0.86, washB) * 0.62);

  // Soft upper-left morning light wash (also keeps masthead & tagline effortlessly readable)
  float morningLight = smoothstep(0.18, 0.96, (1.0 - vUv.x) * 0.50 + vUv.y * 0.60);
  col = mix(col, uSeaLight, morningLight * 0.48);

  // Subtle slow gouache wave ribbons across the open bay
  float drift = uTime * 0.16;
  float waveField = sin(pic.y * 0.48 + fbm2(pic * 0.075 + vec2(drift * 0.3, 0.0)) * 4.5 - drift);
  float waveMask = smoothstep(0.42, 0.78, fbm2(pic * 0.052 + vec2(5.2, -drift * 0.15)));
  float glint = smoothstep(0.58, 0.94, waveField) * waveMask;
  col = mix(col, uSeaLight, glint * 0.30);

  // Zoom-adaptive flat-bristle gouache brushstrokes in picture plane
  float lod = log2(max(0.002, uWorldPerPx * uDpr * 18.0));
  float lod0 = floor(lod);
  float lodFrac = lod - lod0;
  float w0 = exp2(lod0);
  vec2 strokeDir = vec2(0.93, 0.37);
  vec2 b0 = waterGouacheBrush(pic, strokeDir, w0, 3.3);
  vec2 b1 = waterGouacheBrush(pic, strokeDir, w0 * 2.0, 10.6);
  vec2 br = mix(b0, b1, lodFrac);

  col = pow(max(col, vec3(0.001)), vec3(1.0 - br.x * 1.18));
  col *= vec3(1.0 - br.y * 0.42, 1.0 + br.y * 0.14, 1.0 + br.y * 0.36);

  // Fine cold-press paper grain
  float grainFine = vNoise2(vUv * uViewportCss * 0.38 + pic * 0.4);
  float grainTooth = vNoise2(vUv * uViewportCss * 0.14 - pic * 0.2);
  float paper = (grainFine - 0.5) * 0.032 + (grainTooth - 0.5) * 0.020;
  col += vec3(paper, paper * 0.95, paper * 0.85);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const SHALLOWS_VERT = /* glsl */ `
uniform float uHalfExtent;
varying vec3 vWorldPos;
varying vec2 vSdfUv;

void main() {
  vSdfUv = position.xz / (uHalfExtent * 2.0) + 0.5;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SHALLOWS_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uSdfMap;
uniform float uSdfMin;
uniform float uSdfSpan;
uniform float uIslandScale;
uniform float uTime;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec4 uReveal;

uniform vec3 uShallowsOuter;
uniform vec3 uShallowsInner;
uniform vec3 uShoreFoam;
uniform vec3 uContactTint;

varying vec3 vWorldPos;
varying vec2 vSdfUv;

${NOISE_GLSL}

void main() {
  vec2 pic = vec2(dot(vWorldPos, uCamRight), dot(vWorldPos, uCamUp));

  // Sync with the island's radial ragged-brush intro reveal
  if (uReveal.w < 0.999) {
    float dist = length(pic - uReveal.xy) / max(1.0, uReveal.z);
    float rag = (vNoise1(pic.x * 1.35 + pic.y * 1.05) - 0.5) * 0.18;
    if (dist + rag > uReveal.w * 1.25) discard;
  }

  float sdNorm = texture2D(uSdfMap, vSdfUv).r;
  float sdWorld = (sdNorm * uSdfSpan + uSdfMin) * uIslandScale;

  // Hand-painted brush raggedness along shoreline & shallows edge
  float brushNoise = (fbm2(pic * 0.38) - 0.5) * 1.15 + (fbm2(pic * 1.15) - 0.5) * 0.36;
  float sdRag = sdWorld + brushNoise;

  // Discard deep inside island cliff footprint & far beyond outer shallows
  if (sdWorld < -1.2 || sdRag > 10.5) discard;

  // 1. Outer coastal shallows wash (0..10m)
  float outerT = exp(-max(0.0, sdRag) * 0.21) * (1.0 - smoothstep(6.0, 10.2, sdRag));
  // 2. Inner luminous shallow lagoon (0..3.6m)
  float innerT = (1.0 - smoothstep(0.15, 3.6, sdRag)) * smoothstep(-0.6, 0.05, sdWorld);

  vec3 col = mix(uShallowsOuter, uShallowsInner, innerT);
  float alpha = outerT * 0.68 + innerT * 0.38;

  // 3. Soft ambient water-contact tint hugging the cliff foot (0..0.65m)
  float contactMask = (1.0 - smoothstep(0.0, 0.65, max(0.0, sdWorld))) * smoothstep(-0.35, 0.08, sdWorld);
  col = mix(col, uContactTint, contactMask * 0.28);
  alpha = max(alpha, contactMask * 0.44);

  // 4. Gently breathing primary cream-foam ring hugging the shoreline
  float perimeterBreak = fbm2(vWorldPos.xz * 0.62 + vec2(2.7, 9.1));
  float breath = sin(uTime * 1.25 + vWorldPos.x * 0.19 - vWorldPos.z * 0.17) * 0.15;
  float foamCenter = 0.38 + breath;
  float foamBand = exp(-pow((sdWorld - foamCenter) / 0.38, 2.0));
  float foamDryBrush = smoothstep(0.22, 0.68, perimeterBreak);
  float foamAlpha = foamBand * foamDryBrush * 0.90 * smoothstep(-0.22, 0.04, sdWorld);
  col = mix(col, uShoreFoam, foamAlpha);
  alpha = max(alpha, foamAlpha * 0.94);

  // 5. Delicate outer wave-lap wisp gently pulsing out into the shallows
  float lapWave = sin(uTime * 1.15 - sdWorld * 1.80 + perimeterBreak * 4.5);
  float lapBand = exp(-pow((sdWorld - (1.85 + breath * 1.4)) / 0.62, 2.0));
  float lapAlpha = lapBand * smoothstep(0.08, 0.82, lapWave) * smoothstep(0.28, 0.74, perimeterBreak) * 0.46;
  col = mix(col, uShoreFoam, lapAlpha);
  alpha = max(alpha, lapAlpha);

  if (alpha < 0.01) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 0.95));
}
`;

function makeRng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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

interface IslandWaterRecord {
  group: THREE.Group;
  shallowsMesh: THREE.Mesh;
  shallowsMat: THREE.ShaderMaterial;
  sdfTex: THREE.DataTexture;
  ripples: StrokeBatch;
}

export class WaterLayerScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private shared: GouacheSharedUniforms;

  private seaMesh: THREE.Mesh;
  private seaMat: THREE.ShaderMaterial;
  private islandsRoot = new THREE.Group();
  private bayRipples: StrokeBatch | null = null;
  private islandRecords: IslandWaterRecord[] = [];
  private disposed = false;

  private viewportCss = new THREE.Vector2(1440, 900);

  constructor(canvas: HTMLCanvasElement, shared: GouacheSharedUniforms) {
    this.shared = shared;

    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(new THREE.Color(WATER_PALETTE.seaMid), 1);

    this.scene = new THREE.Scene();
    this.scene.add(this.islandsRoot);

    const seaGeo = new THREE.PlaneGeometry(2, 2);
    this.seaMat = new THREE.ShaderMaterial({
      vertexShader: SEA_VERT,
      fragmentShader: SEA_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uCamRight: shared.uCamRight,
        uCamUp: shared.uCamUp,
        uCamForward: shared.uCamForward,
        uTarget: {value: new THREE.Vector3()},
        uViewportCss: {value: this.viewportCss},
        uWorldPerPx: shared.uWorldPerPx,
        uDpr: shared.uDpr,
        uTime: shared.uTime,
        uWaterY: {value: WATER_Y},
        uSeaDeep: {value: hexToRgbArray(WATER_PALETTE.seaDeep)},
        uSeaMid: {value: hexToRgbArray(WATER_PALETTE.seaMid)},
        uSeaWash: {value: hexToRgbArray(WATER_PALETTE.seaWash)},
        uSeaLight: {value: hexToRgbArray(WATER_PALETTE.seaLight)},
      },
    });
    this.seaMesh = new THREE.Mesh(seaGeo, this.seaMat);
    this.seaMesh.frustumCulled = false;
    this.seaMesh.renderOrder = -10;
    this.scene.add(this.seaMesh);
  }

  public resize(widthCss: number, heightCss: number, dpr: number): void {
    this.viewportCss.set(Math.max(1, widthCss), Math.max(1, heightCss));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(Math.max(1, widthCss), Math.max(1, heightCss), false);
  }

  public setIslands(specs: ReadonlyArray<WaterIslandSpec>): void {
    this.clearIslands();

    const isAll5 = specs.some(s => s.isAll5);

    for (const spec of specs) {
      const group = new THREE.Group();
      group.position.set(spec.worldX, 0, spec.worldZ);
      group.scale.set(spec.scale, 1, spec.scale);

      let maxCoord = 14;
      for (const [x, z] of spec.rimPts) {
        maxCoord = Math.max(maxCoord, Math.abs(x), Math.abs(z));
      }
      const halfExtent = maxCoord + 13.5;

      const sdf = computePolygonSignedDistanceField(spec.rimPts, halfExtent, 112);
      const sdfTex = new THREE.DataTexture(sdf.data, sdf.size, sdf.size, THREE.RGBAFormat);
      sdfTex.minFilter = THREE.LinearFilter;
      sdfTex.magFilter = THREE.LinearFilter;
      sdfTex.wrapS = THREE.ClampToEdgeWrapping;
      sdfTex.wrapT = THREE.ClampToEdgeWrapping;
      sdfTex.needsUpdate = true;

      const geo = new THREE.PlaneGeometry(halfExtent * 2, halfExtent * 2);
      geo.rotateX(-Math.PI / 2);

      const revealUniform = spec.islandUniforms?.uReveal ?? this.shared.uReveal;
      const shallowsMat = new THREE.ShaderMaterial({
        vertexShader: SHALLOWS_VERT,
        fragmentShader: SHALLOWS_FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uSdfMap: {value: sdfTex},
          uSdfMin: {value: SDF_MIN_DIST},
          uSdfSpan: {value: SDF_SPAN},
          uHalfExtent: {value: halfExtent},
          uIslandScale: {value: spec.scale},
          uTime: this.shared.uTime,
          uCamRight: this.shared.uCamRight,
          uCamUp: this.shared.uCamUp,
          uReveal: revealUniform,
          uShallowsOuter: {value: hexToRgbArray(WATER_PALETTE.shallowsOuter)},
          uShallowsInner: {value: hexToRgbArray(WATER_PALETTE.shallowsInner)},
          uShoreFoam: {value: hexToRgbArray(WATER_PALETTE.shoreFoam)},
          uContactTint: {value: hexToRgbArray(WATER_PALETTE.contactTint)},
        },
      });

      const shallowsMesh = new THREE.Mesh(geo, shallowsMat);
      shallowsMesh.position.y = WATER_Y;
      shallowsMesh.renderOrder = 0;
      group.add(shallowsMesh);

      // Existing drifting gouache ripple dashes around each island's shoreline
      const ripples = new StrokeBatch(this.shared, {
        capacity: spec.isAll5 ? 96 : 160,
        dynamic: false,
        islandUniforms: spec.islandUniforms,
      });
      const rng = makeRng(
        spec.boroughName.split("").reduce((acc, c) => acc * 31 + c.charCodeAt(0), 19),
      );
      const rColors: [string, string, string] = [
        WATER_PALETTE.rippleFoam,
        WATER_PALETTE.rippleMid,
        spec.ripples[2] || WATER_PALETTE.rippleDark,
      ];

      if (spec.isAll5) {
        let placed = 0;
        let attempts = 0;
        while (placed < 34 && attempts < 160 && spec.rimPts.length >= 3) {
          attempts++;
          const idx = Math.floor(rng() * spec.rimPts.length);
          const [ax, az] = spec.rimPts[idx];
          const [bx, bz] = spec.rimPts[(idx + 1) % spec.rimPts.length];
          const dx = bx - ax;
          const dz = bz - az;
          const segLen = Math.hypot(dx, dz) || 1;
          const nx = dz / segLen;
          const nz = -dx / segLen;
          const dist = 1.9 + rng() * 6.8;
          const t = rng();
          const wx = ax + dx * t + nx * dist;
          const wz = az + dz * t + nz * dist;
          if (pointInPolygonXZ(wx, wz, spec.rimPts)) continue;
          const len = 0.9 + rng() * 1.1;
          ripples.addSegment(
            [wx - len * 0.5, WATER_Y + 0.05, wz + len * 0.3],
            [wx + len * 0.5, WATER_Y + 0.05, wz - len * 0.3],
            {
              color: placed % 4 === 0 ? rColors[0] : placed % 2 === 0 ? rColors[1] : rColors[2],
              width: 0.12,
              minPx: 1.4,
              maxPx: 4.5,
              opacity: placed % 4 === 0 ? 0.72 : 0.62,
              sway: -0.24,
              taper: 0.68,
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
          const dist = maxCoord + 2.4 + rng() * rippleSpread;
          const wx = Math.cos(ang) * dist;
          const wz = Math.sin(ang) * dist;
          const len = 0.9 + rng() * 1.1;
          ripples.addSegment(
            [wx - len * 0.5, WATER_Y + 0.05, wz + len * 0.3],
            [wx + len * 0.5, WATER_Y + 0.05, wz - len * 0.3],
            {
              color: w % 4 === 0 ? rColors[0] : w % 2 === 0 ? rColors[1] : rColors[2],
              width: 0.12,
              minPx: 1.4,
              maxPx: 4.5,
              opacity: w % 4 === 0 ? 0.72 : 0.62,
              sway: -0.24,
              taper: 0.68,
              seed: w * 1.9,
            },
          );
        }
      }

      const rippleMesh = ripples.buildMesh();
      rippleMesh.renderOrder = 2;
      group.add(rippleMesh);

      this.islandsRoot.add(group);
      this.islandRecords.push({group, shallowsMesh, shallowsMat, sdfTex, ripples});
    }

    // Sparse, calm drifting ripple dashes across the open bay channels (all5 mode)
    if (isAll5 && specs.length > 0) {
      const bay = new StrokeBatch(this.shared, {capacity: 128, dynamic: false});
      const bayRng = makeRng(31105);
      let placed = 0;
      let attempts = 0;
      while (placed < 72 && attempts < 400) {
        attempts++;
        const wx = (bayRng() - 0.5) * 185;
        const wz = (bayRng() - 0.5) * 165;
        // Skip points near or inside any island footprint
        let nearIsland = false;
        for (const spec of specs) {
          const lx = (wx - spec.worldX) / Math.max(0.2, spec.scale);
          const lz = (wz - spec.worldZ) / Math.max(0.2, spec.scale);
          if (Math.hypot(lx, lz) < 26) {
            nearIsland = true;
            break;
          }
        }
        if (nearIsland) continue;

        const len = 1.2 + bayRng() * 1.6;
        const col =
          placed % 5 === 0
            ? WATER_PALETTE.rippleFoam
            : placed % 2 === 0
              ? WATER_PALETTE.rippleMid
              : WATER_PALETTE.rippleDark;
        bay.addSegment(
          [wx - len * 0.5, WATER_Y + 0.04, wz + len * 0.3],
          [wx + len * 0.5, WATER_Y + 0.04, wz - len * 0.3],
          {
            color: col,
            width: 0.13,
            minPx: 1.2,
            maxPx: 3.8,
            opacity: placed % 5 === 0 ? 0.42 : 0.38,
            sway: -0.26,
            taper: 0.72,
            seed: placed * 2.71 + 11.3,
          },
        );
        placed++;
      }
      const bayMesh = bay.buildMesh();
      bayMesh.renderOrder = 1;
      this.scene.add(bayMesh);
      this.bayRipples = bay;
    }
  }

  public render(
    camera: THREE.OrthographicCamera,
    target: THREE.Vector3,
    islands: ReadonlyArray<WaterIslandSync>,
  ): void {
    if (this.disposed) return;

    // Update sea target & sync each island's shallows transform without allocations
    (this.seaMat.uniforms.uTarget.value as THREE.Vector3).copy(target);

    const count = Math.min(this.islandRecords.length, islands.length);
    for (let i = 0; i < count; i++) {
      const rec = this.islandRecords[i];
      const src = islands[i];
      rec.group.visible = src.group.visible;
      const s = src.group.scale.x;
      rec.group.position.set(src.placement.worldX, 0, src.placement.worldZ);
      rec.group.scale.set(s, 1, s);
      rec.shallowsMat.uniforms.uIslandScale.value = Math.max(0.2, s);
    }

    this.renderer.render(this.scene, camera);
  }

  private clearIslands(): void {
    for (const rec of this.islandRecords) {
      this.islandsRoot.remove(rec.group);
      rec.shallowsMesh.geometry.dispose();
      rec.shallowsMat.dispose();
      rec.sdfTex.dispose();
      rec.ripples.dispose();
    }
    this.islandRecords = [];

    if (this.bayRipples) {
      const mesh = this.bayRipples.buildMesh();
      this.scene.remove(mesh);
      this.bayRipples.dispose();
      this.bayRipples = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearIslands();
    this.seaMesh.geometry.dispose();
    this.seaMat.dispose();
    this.renderer.dispose();
  }
}
