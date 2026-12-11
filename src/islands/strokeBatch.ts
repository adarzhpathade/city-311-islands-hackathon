// Original GPU-Instanced Painterly Stroke & Dab Renderer (Layer 1).
// Draws thousands of screen-billboarded ink lines, grass blades, wood hatches, petals,
// water ripples, butterflies, and swirling leaves in a single instanced draw call.

import * as THREE from "three";
import type {GouacheSharedUniforms, IslandUniforms} from "./gouacheMaterials";

export const STROKE_LAYER = 1;

const STROKE_VERT = /* glsl */ `
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uWorldPerPx;
uniform float uDpr;
uniform float uTime;
uniform vec4 uReveal;

attribute vec2 aQuad;      // x: 0..1 along segment, y: -1..+1 across width
attribute vec3 iStart;
attribute vec3 iEnd;
attribute vec4 iStyle;     // x: worldWidth, y: minPx, z: maxPx, w: swayFactor
attribute vec4 iColor;     // rgb + opacity
attribute vec3 iMeta;      // x: taper (0..1), y: seed, z: uFrac0..1

varying vec2 vUvSeg;
varying vec4 vCol;
varying float vSeed;
varying vec2 vPicPos;

float h11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float n11(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(h11(i), h11(i + 1.0), f);
}

vec2 toPic(vec3 w) {
  return vec2(dot(w, uCamRight), dot(w, uCamUp));
}

void main() {
  vec3 p0 = (modelMatrix * vec4(iStart, 1.0)).xyz;
  vec3 p1 = (modelMatrix * vec4(iEnd, 1.0)).xyz;

  // Optional wind sway (stronger on upper endpoint when iStyle.w > 0, or water drift when < 0)
  float sway = iStyle.w;
  if (sway > 0.001) {
    // Flipbook-infused smooth wind gust (~14fps feel blended for silky comfort)
    float tQuant = mix(uTime, floor(uTime * 14.0) / 14.0, 0.45);
    float gust = sin(tQuant * 2.3 + p0.x * 0.28 + p0.z * 0.22 + iMeta.y)
               + 0.4 * cos(tQuant * 3.9 - p0.z * 0.35 + iMeta.y * 1.7);
    float h0 = max(0.0, iMeta.z);
    float h1 = max(0.0, iMeta.z + 0.55);
    p0.x += gust * sway * h0 * 0.09;
    p0.z += gust * sway * h0 * 0.06;
    p1.x += gust * sway * h1 * 0.14;
    p1.z += gust * sway * h1 * 0.09;
  } else if (sway < -0.001) {
    // Horizontal water ripple drift
    float drift = sin(uTime * 1.35 + iMeta.y * 6.28) * abs(sway);
    p0 += uCamRight * drift;
    p1 += uCamRight * drift;
  }

  vec2 a = toPic(p0);
  vec2 b = toPic(p1);
  vec2 delta = b - a;
  float segLen = length(delta);
  vec2 dir = segLen > 1e-5 ? delta / segLen : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);

  float t = aQuad.x;
  float side = aQuad.y;

  float minW = iStyle.y * uDpr * uWorldPerPx;
  float maxW = iStyle.z * uDpr * uWorldPerPx;
  float baseW = clamp(iStyle.x, minW, maxW);

  // Subtle hand-drawn waver along the stroke
  float wobble = (n11(t * 3.4 + iMeta.y * 19.7) - 0.5) * baseW * 0.28;

  // Gentle taper at segment tips when requested
  float tip = 1.0 - abs(t * 2.0 - 1.0);
  float taperMult = mix(1.0, smoothstep(-0.08, 0.75, tip), iMeta.x);
  float effW = max(minW * 0.75, baseW * taperMult);

  // Extend end-caps slightly so multi-segment polylines join without cracks
  float capExt = (t * 2.0 - 1.0) * effW * 0.38;
  vec3 wp = mix(p0, p1, t);
  vec2 offset2D = perp * (side * effW * 0.5 + wobble) + dir * capExt;

  wp += uCamRight * offset2D.x + uCamUp * offset2D.y - uCamForward * (effW * 0.65 + 0.012);

  vUvSeg = vec2(t, side);
  vCol = iColor;
  vSeed = iMeta.y;
  vPicPos = toPic(wp);

  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const STROKE_FRAG = /* glsl */ `
precision highp float;

uniform vec4 uReveal;
uniform vec3 uIslandGrade;
varying vec2 vUvSeg;
varying vec4 vCol;
varying float vSeed;
varying vec2 vPicPos;

float h11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float n11(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(h11(i), h11(i + 1.0), f);
}

void main() {
  if (uReveal.w < 0.999) {
    float dist = length(vPicPos - uReveal.xy) / max(1.0, uReveal.z);
    float rag = (n11(vPicPos.x * 1.35 + vPicPos.y * 1.05) - 0.5) * 0.16;
    if (dist + rag > uReveal.w * 1.25) discard;
  }

  float across = abs(vUvSeg.y);
  float bristle = (n11(vUvSeg.x * 7.5 + vSeed * 31.3) - 0.5) * 0.16;
  float alpha = (1.0 - smoothstep(0.58 + bristle, 0.98, across)) * vCol.a;
  if (alpha < 0.02) discard;

  float pigmentVar = 0.95 + 0.1 * n11(vUvSeg.x * 4.1 + vSeed * 13.7);
  gl_FragColor = vec4(clamp(vCol.rgb * pigmentVar * uIslandGrade, 0.0, 1.0), alpha);
}
`;

export interface StrokeOptions {
  color: string;
  width?: number;
  minPx?: number;
  maxPx?: number;
  opacity?: number;
  taper?: number;
  sway?: number;
  seed?: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  const n = parseInt(c, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class StrokeBatch {
  private cap: number;
  private count = 0;
  private dynamic: boolean;

  private iStart: Float32Array;
  private iEnd: Float32Array;
  private iStyle: Float32Array;
  private iColor: Float32Array;
  private iMeta: Float32Array;

  private geo: THREE.InstancedBufferGeometry | null = null;
  private meshObj: THREE.Mesh | null = null;
  private material: THREE.ShaderMaterial;

  constructor(
    shared: GouacheSharedUniforms,
    {
      capacity = 4096,
      dynamic = false,
      islandUniforms,
    }: {capacity?: number; dynamic?: boolean; islandUniforms?: IslandUniforms} = {},
  ) {
    this.cap = capacity;
    this.dynamic = dynamic;
    this.iStart = new Float32Array(capacity * 3);
    this.iEnd = new Float32Array(capacity * 3);
    this.iStyle = new Float32Array(capacity * 4);
    this.iColor = new Float32Array(capacity * 4);
    this.iMeta = new Float32Array(capacity * 3);

    this.material = new THREE.ShaderMaterial({
      vertexShader: STROKE_VERT,
      fragmentShader: STROKE_FRAG,
      uniforms: {...shared, ...islandUniforms},
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  private ensureCapacity(extra: number): void {
    if (this.count + extra <= this.cap) return;
    let nextCap = this.cap;
    while (nextCap < this.count + extra) nextCap *= 2;

    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(nextCap * stride);
      dst.set(src.subarray(0, this.count * stride));
      return dst;
    };

    this.iStart = grow(this.iStart, 3);
    this.iEnd = grow(this.iEnd, 3);
    this.iStyle = grow(this.iStyle, 4);
    this.iColor = grow(this.iColor, 4);
    this.iMeta = grow(this.iMeta, 3);
    this.cap = nextCap;
  }

  public clear(): void {
    this.count = 0;
  }

  /** Adds a single 3D segment [x0,y0,z0] -> [x1,y1,z1]. */
  public addSegment(
    p0: [number, number, number],
    p1: [number, number, number],
    opts: StrokeOptions,
    heightWeight = 0.4,
  ): void {
    this.ensureCapacity(1);
    const i = this.count++;
    const i3 = i * 3;
    const i4 = i * 4;

    this.iStart[i3] = p0[0];
    this.iStart[i3 + 1] = p0[1];
    this.iStart[i3 + 2] = p0[2];

    this.iEnd[i3] = p1[0];
    this.iEnd[i3 + 1] = p1[1];
    this.iEnd[i3 + 2] = p1[2];

    this.iStyle[i4] = opts.width ?? 0.06;
    this.iStyle[i4 + 1] = opts.minPx ?? 1.1;
    this.iStyle[i4 + 2] = opts.maxPx ?? 6.0;
    this.iStyle[i4 + 3] = opts.sway ?? 0;

    const [r, g, b] = parseHexRgb(opts.color);
    this.iColor[i4] = r;
    this.iColor[i4 + 1] = g;
    this.iColor[i4 + 2] = b;
    this.iColor[i4 + 3] = opts.opacity ?? 0.94;

    this.iMeta[i3] = opts.taper ?? 0.45;
    this.iMeta[i3 + 1] = opts.seed ?? (i * 0.6180339) % 100;
    this.iMeta[i3 + 2] = heightWeight;
  }

  /** Adds a connected polyline of 3D points [[x,y,z], ...], optionally overshooting ends like a pencil rule. */
  public addPolyline(
    pts: Array<[number, number, number]>,
    opts: StrokeOptions & {overshoot?: number},
  ): void {
    if (pts.length < 2) return;
    const over = opts.overshoot ?? 0;
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      let a = pts[i];
      let b = pts[i + 1];
      if (over > 0 && (i === 0 || i === n - 1)) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz) || 1;
        if (i === 0) a = [a[0] - (dx / len) * over, a[1] - (dy / len) * over, a[2] - (dz / len) * over];
        if (i === n - 1) b = [b[0] + (dx / len) * over, b[1] + (dy / len) * over, b[2] + (dz / len) * over];
      }
      this.addSegment(a, b, opts, i / Math.max(1, n));
    }
  }

  /** Rules all sharp edges of a BufferGeometry into hand-drawn ink lines with slight corner overshoots. */
  public addGeometryEdges(
    geo: THREE.BufferGeometry,
    offset: [number, number, number],
    opts: StrokeOptions & {thresholdDeg?: number; overshoot?: number; rotY?: number},
  ): void {
    const edges = new THREE.EdgesGeometry(geo, opts.thresholdDeg ?? 24);
    const pos = edges.attributes.position.array as Float32Array;
    const cy = Math.cos(opts.rotY ?? 0);
    const sy = Math.sin(opts.rotY ?? 0);
    const over = opts.overshoot ?? 0.025;

    for (let i = 0; i < pos.length; i += 6) {
      const rx0 = pos[i] * cy + pos[i + 2] * sy;
      const rz0 = -pos[i] * sy + pos[i + 2] * cy;
      const rx1 = pos[i + 3] * cy + pos[i + 5] * sy;
      const rz1 = -pos[i + 3] * sy + pos[i + 5] * cy;

      const p0: [number, number, number] = [rx0 + offset[0], pos[i + 1] + offset[1], rz0 + offset[2]];
      const p1: [number, number, number] = [rx1 + offset[0], pos[i + 4] + offset[1], rz1 + offset[2]];
      this.addPolyline([p0, p1], {...opts, overshoot: over});
    }
    edges.dispose();
  }

  public buildMesh(): THREE.Mesh {
    if (this.meshObj) return this.meshObj;

    const geo = new THREE.InstancedBufferGeometry();
    const quadVerts = new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]);
    geo.setAttribute("aQuad", new THREE.BufferAttribute(quadVerts, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);

    const usage = this.dynamic ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage;
    const len = this.dynamic ? this.cap : this.count;

    const makeAttr = (arr: Float32Array, itemSize: number) => {
      const slice = this.dynamic ? arr : arr.slice(0, len * itemSize);
      const attr = new THREE.InstancedBufferAttribute(slice, itemSize);
      attr.setUsage(usage);
      return attr;
    };

    geo.setAttribute("iStart", makeAttr(this.iStart, 3));
    geo.setAttribute("iEnd", makeAttr(this.iEnd, 3));
    geo.setAttribute("iStyle", makeAttr(this.iStyle, 4));
    geo.setAttribute("iColor", makeAttr(this.iColor, 4));
    geo.setAttribute("iMeta", makeAttr(this.iMeta, 3));
    geo.instanceCount = this.count;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 180);

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.layers.set(STROKE_LAYER);
    mesh.frustumCulled = false;
    mesh.renderOrder = 12;

    this.geo = geo;
    this.meshObj = mesh;
    return mesh;
  }

  /** Uploads dynamic strokes (butterflies, swirling leaves, selection rings) to GPU each frame. */
  public flush(): void {
    const mesh = this.buildMesh();
    const geo = this.geo!;

    const startAttr = geo.getAttribute("iStart") as THREE.InstancedBufferAttribute;
    if (startAttr.array !== this.iStart) {
      const makeAttr = (arr: Float32Array, itemSize: number) => {
        const attr = new THREE.InstancedBufferAttribute(arr, itemSize);
        attr.setUsage(THREE.DynamicDrawUsage);
        return attr;
      };
      geo.setAttribute("iStart", makeAttr(this.iStart, 3));
      geo.setAttribute("iEnd", makeAttr(this.iEnd, 3));
      geo.setAttribute("iStyle", makeAttr(this.iStyle, 4));
      geo.setAttribute("iColor", makeAttr(this.iColor, 4));
      geo.setAttribute("iMeta", makeAttr(this.iMeta, 3));
    } else {
      for (const name of ["iStart", "iEnd", "iStyle", "iColor", "iMeta"]) {
        const attr = geo.getAttribute(name) as THREE.InstancedBufferAttribute;
        attr.needsUpdate = true;
      }
    }
    geo.instanceCount = this.count;
    mesh.visible = this.count > 0;
  }

  public dispose(): void {
    this.geo?.dispose();
    this.material.dispose();
  }
}
