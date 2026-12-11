// Static mesh batcher for GouacheIslandsScene.
// Merges static gouache surface meshes and outline hulls within each island into a handful
// of vertex-colored draw calls while leaving animated groups and dynamic props untouched.

import * as THREE from "three";
import type {GouacheSharedUniforms, IslandUniforms} from "./gouacheMaterials";

const BATCH_VERT = /* glsl */ `
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uWorldPerPx;
uniform float uDpr;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSwayBaseY;
uniform float uOutlinePx;

attribute vec3 aBatchColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vBatchColor;

void main() {
  vBatchColor = aBatchColor;

  vec3 localPos = position;
  vec3 localNrm = normal;

  vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
  vec3 worldNrm = normalize(mat3(modelMatrix) * localNrm);

  if (uSwayAmp > 0.0001) {
    float h = max(0.0, worldPos.y - uSwayBaseY);
    float gust = sin(uTime * 2.1 + worldPos.x * 0.24 + worldPos.z * 0.19)
               + 0.45 * sin(uTime * 3.7 + worldPos.x * 0.51 - worldPos.z * 0.33);
    float bend = h * h * 0.045 * uSwayAmp * gust;
    worldPos.x += bend * 0.8;
    worldPos.z += bend * 0.55;
  }

  #ifdef IS_OUTLINE_HULL
  vec2 n2 = vec2(dot(worldNrm, uCamRight), dot(worldNrm, uCamUp));
  float nLen = length(n2);
  n2 = nLen > 1e-4 ? n2 / nLen : vec2(0.0, 1.0);
  float strokeWorld = clamp(uOutlinePx * uDpr * uWorldPerPx, 0.008, 0.09);
  float wobble = 0.88 + 0.24 * sin(dot(localPos, vec3(8.3, 11.1, 6.7)));
  worldPos.xyz += (uCamRight * n2.x + uCamUp * n2.y) * strokeWorld * wobble + uCamForward * 0.015;
  #endif

  vWorldPos = worldPos.xyz;
  vWorldNormal = worldNrm;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const BATCH_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uLightDir;
uniform float uWorldPerPx;
uniform float uDpr;
uniform float uFlatSurface;
uniform float uShadeStrength;
uniform vec4 uReveal;
uniform vec3 uIslandGrade;

uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowEnabled;
uniform float uShadowTexel;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vBatchColor;

float hash1(float n) {
  n = fract(n * 0.1031);
  n *= n + 33.33;
  n *= n + n;
  return fract(n);
}

float valueNoise(float x) {
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash1(i), hash1(i + 1.0), f);
}

vec2 pictureCoords(vec3 wp) {
  return vec2(dot(wp, uCamRight), dot(wp, uCamUp));
}

vec2 gouacheBrush(vec2 pic, vec2 dir, float brushW, float seed) {
  vec2 perp = vec2(-dir.y, dir.x);
  float across = dot(pic, perp) / brushW;
  float along = dot(pic, dir) / brushW;
  across += (valueNoise(along * 0.85 + seed * 11.7) - 0.5) * 0.32;

  float lane = floor(across);
  float laneFrac = across - lane;
  float runLen = 2.4 + 2.6 * hash1(lane * 5.7 + seed);
  float segCoord = along / runLen + hash1(lane * 7.9 + seed) + (laneFrac - 0.5) * (laneFrac - 0.5) * 0.55;
  float segIdx = floor(segCoord);
  float segFrac = segCoord - segIdx;

  float id = lane * 29.3 + segIdx * 7.1 + seed;
  float prevId = id - 7.1;
  float blend = smoothstep(0.0, 0.22, segFrac);

  float deltaVal = mix(hash1(prevId), hash1(id), blend) - 0.5;
  float deltaWarm = mix(hash1(prevId + 19.3), hash1(id + 19.3), blend) - 0.5;

  float bristle = (valueNoise(laneFrac * 6.5 + id) - 0.5) * 0.026;
  float val = deltaVal * 0.085 + (0.5 - segFrac) * 0.028 + bristle;
  return vec2(val, max(0.0, deltaWarm) * 0.085);
}

float sampleSunShadow(vec3 wp, vec3 n) {
  if (uShadowEnabled < 0.5) return 0.0;
  vec4 sc = uShadowMatrix * vec4(wp + n * 0.055, 1.0);
  vec3 proj = sc.xyz / sc.w;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 0.0;

  float occ = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 off = i == 0
      ? vec2(0.0)
      : vec2(i == 1 || i == 3 ? 1.0 : -1.0, i >= 3 ? 1.0 : -1.0) * 1.25 * uShadowTexel;
    float depthSample = texture2D(uShadowMap, proj.xy + off).r;
    occ += step(depthSample, proj.z - 0.00045);
  }
  return occ * 0.2;
}

void main() {
  vec2 pic = pictureCoords(vWorldPos);

  if (uReveal.w < 0.999) {
    float dist = length(pic - uReveal.xy) / max(1.0, uReveal.z);
    float rag = (valueNoise(pic.x * 1.35 + pic.y * 1.05) - 0.5) * 0.18;
    if (dist + rag > uReveal.w * 1.25) discard;
  }

  #ifdef IS_OUTLINE_HULL
  gl_FragColor = vec4(vBatchColor, 1.0);
  return;
  #endif

  vec3 pigment = vBatchColor;
  vec3 n = normalize(vWorldNormal);
  float ndl = dot(n, uLightDir);

  float softness = 1.0 - uFlatSurface;
  float sunLit = smoothstep(mix(0.52, 0.26, softness), mix(0.64, 0.84, softness), ndl);
  float turnedAway = 1.0 - smoothstep(mix(0.04, -0.22, softness), mix(0.16, 0.30, softness), ndl);

  vec3 col = mix(pigment, vec3(1.0, 0.972, 0.905), 0.18 * sunLit);

  float castShade = sampleSunShadow(vWorldPos, n) * (1.0 - turnedAway);
  float shadeFactor = max(turnedAway * uShadeStrength, castShade * 0.72);
  col *= mix(vec3(1.0), vec3(0.70, 0.72, 0.89), clamp(shadeFactor, 0.0, 1.0));

  vec2 strokeDir = uFlatSurface < 0.5
    ? vec2(0.62, 0.78)
    : (n.y > 0.55 ? vec2(0.88, -0.47) : vec2(0.0, 1.0));
  float dirSeed = uFlatSurface < 0.5 ? 4.1 : (n.y > 0.55 ? 1.3 : 2.7);

  float lod = log2(max(0.002, uWorldPerPx * uDpr * 14.0));
  float lod0 = floor(lod);
  float lodFrac = lod - lod0;
  float w0 = exp2(lod0);

  vec2 b0 = gouacheBrush(pic, strokeDir, w0, dirSeed);
  vec2 b1 = gouacheBrush(pic, strokeDir, w0 * 2.0, dirSeed + 7.3);
  vec2 br = mix(b0, b1, lodFrac);

  float brushWeight = (uFlatSurface > 0.5 && n.y > 0.55) ? 0.55 : 0.95;
  col = pow(max(col, vec3(0.001)), vec3(1.0 - br.x * 1.35 * brushWeight));
  col *= mix(vec3(1.0), vec3(1.04, 1.0, 0.93), min(1.0, br.y * 9.0) * brushWeight);
  col *= uIslandGrade;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface MeshEntry {
  mesh: THREE.Mesh;
  parent: THREE.Object3D;
  color: THREE.Vector3;
  isHull: boolean;
  flat: number;
  shade: number;
  swayAmp: number;
  swayBaseY: number;
  outlinePx: number;
  side: THREE.Side;
}

interface Bucket {
  key: string;
  isHull: boolean;
  flat: number;
  shade: number;
  swayAmp: number;
  swayBaseY: number;
  outlinePx: number;
  side: THREE.Side;
  entries: MeshEntry[];
}

export class BatchedMaterialCache {
  private shared: GouacheSharedUniforms;
  private islandUniforms?: IslandUniforms;
  private mats = new Map<string, THREE.ShaderMaterial>();

  constructor(shared: GouacheSharedUniforms, islandUniforms?: IslandUniforms) {
    this.shared = shared;
    this.islandUniforms = islandUniforms;
  }

  public get(b: Bucket): THREE.ShaderMaterial {
    const hit = this.mats.get(b.key);
    if (hit) return hit;

    const defines: Record<string, number> = {};
    if (b.isHull) defines.IS_OUTLINE_HULL = 1;

    const mat = new THREE.ShaderMaterial({
      vertexShader: BATCH_VERT,
      fragmentShader: BATCH_FRAG,
      defines,
      side: b.side,
      uniforms: {
        ...this.shared,
        ...this.islandUniforms,
        uFlatSurface: {value: b.flat},
        uShadeStrength: {value: b.shade},
        uSwayAmp: {value: b.swayAmp},
        uSwayBaseY: {value: b.swayBaseY},
        uOutlinePx: {value: b.outlinePx},
      },
    });
    this.mats.set(b.key, mat);
    return mat;
  }

  public dispose(): void {
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
  }
}

function isGouacheShaderMat(mat: THREE.Material): mat is THREE.ShaderMaterial {
  if (!(mat instanceof THREE.ShaderMaterial)) return false;
  return "uBaseColor" in mat.uniforms && "uFlatSurface" in mat.uniforms;
}

function mergeEntries(entries: MeshEntry[]): THREE.BufferGeometry | null {
  let totalVerts = 0;
  let totalIndices = 0;

  const prepared: Array<{
    pos: THREE.BufferAttribute;
    nrm: THREE.BufferAttribute;
    idx: THREE.BufferAttribute | null;
    vCount: number;
    iCount: number;
    mat4: THREE.Matrix4;
    nrmMat: THREE.Matrix3;
    color: THREE.Vector3;
    invertWinding: boolean;
  }> = [];

  for (const e of entries) {
    const g = e.mesh.geometry;
    const pos = g.getAttribute("position") as THREE.BufferAttribute | undefined;
    const nrm = g.getAttribute("normal") as THREE.BufferAttribute | undefined;
    if (!pos || !nrm) continue;

    e.mesh.updateMatrix();
    const mat4 = e.mesh.matrix;
    const nrmMat = new THREE.Matrix3().getNormalMatrix(mat4);
    const det = mat4.determinant();
    const idx = g.getIndex();
    const vCount = pos.count;
    const iCount = idx ? idx.count : vCount;

    prepared.push({
      pos,
      nrm,
      idx,
      vCount,
      iCount,
      mat4,
      nrmMat,
      color: e.color,
      invertWinding: det < 0,
    });
    totalVerts += vCount;
    totalIndices += iCount;
  }

  if (totalVerts === 0 || totalIndices === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  let vOffset = 0;
  let iOffset = 0;

  for (const p of prepared) {
    for (let i = 0; i < p.vCount; i++) {
      tmpV.fromBufferAttribute(p.pos, i).applyMatrix4(p.mat4);
      tmpN.fromBufferAttribute(p.nrm, i).applyMatrix3(p.nrmMat).normalize();

      const out3 = (vOffset + i) * 3;
      positions[out3] = tmpV.x;
      positions[out3 + 1] = tmpV.y;
      positions[out3 + 2] = tmpV.z;

      normals[out3] = tmpN.x;
      normals[out3 + 1] = tmpN.y;
      normals[out3 + 2] = tmpN.z;

      colors[out3] = p.color.x;
      colors[out3 + 1] = p.color.y;
      colors[out3 + 2] = p.color.z;
    }

    if (p.idx) {
      if (p.invertWinding) {
        for (let i = 0; i < p.iCount; i += 3) {
          indices[iOffset + i] = vOffset + p.idx.getX(i);
          indices[iOffset + i + 1] = vOffset + p.idx.getX(i + 2);
          indices[iOffset + i + 2] = vOffset + p.idx.getX(i + 1);
        }
      } else {
        for (let i = 0; i < p.iCount; i++) {
          indices[iOffset + i] = vOffset + p.idx.getX(i);
        }
      }
    } else {
      if (p.invertWinding) {
        for (let i = 0; i < p.iCount; i += 3) {
          indices[iOffset + i] = vOffset + i;
          indices[iOffset + i + 1] = vOffset + i + 2;
          indices[iOffset + i + 2] = vOffset + i + 1;
        }
      } else {
        for (let i = 0; i < p.iCount; i++) {
          indices[iOffset + i] = vOffset + i;
        }
      }
    }

    vOffset += p.vCount;
    iOffset += p.iCount;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("aBatchColor", new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Merges static direct Mesh children of `islandGroup` (and static outline hull children
 * attached to them) into a small set of batched BufferGeometries, returning them for disposal.
 */
export function batchIslandStaticMeshes(
  islandGroup: THREE.Group,
  matCache: BatchedMaterialCache,
): THREE.BufferGeometry[] {
  const buckets = new Map<string, Bucket>();
  const toRemove: Array<{mesh: THREE.Mesh; parent: THREE.Object3D}> = [];

  for (const child of [...islandGroup.children]) {
    // Keep nested THREE.Groups (walking figures, animated cabs, swings, etc.) untouched
    if (!(child instanceof THREE.Mesh)) continue;
    if (!child.visible || child.userData.isDynamic) continue;
    const mat = child.material;
    if (Array.isArray(mat) || !isGouacheShaderMat(mat)) continue;
    if (mat.defines?.USE_VERTEX_COLOR) continue;

    child.updateMatrix();

    const isHull = Boolean(mat.defines?.IS_OUTLINE_HULL);
    const flat = Number(mat.uniforms.uFlatSurface.value ?? 1);
    const shade = Number(mat.uniforms.uShadeStrength.value ?? 0.6);
    const swayAmp = Number(mat.uniforms.uSwayAmp.value ?? 0);
    const swayBaseY = Number(mat.uniforms.uSwayBaseY.value ?? 0);
    const outlinePx = Number(mat.uniforms.uOutlinePx.value ?? 0);
    const color = (isHull ? mat.uniforms.uOutlineColor.value : mat.uniforms.uBaseColor.value) as THREE.Vector3;

    const addEntry = (
      mesh: THREE.Mesh,
      parent: THREE.Object3D,
      entryIsHull: boolean,
      entryFlat: number,
      entryShade: number,
      entrySwayAmp: number,
      entrySwayBaseY: number,
      entryOutlinePx: number,
      entrySide: THREE.Side,
      entryColor: THREE.Vector3,
    ) => {
      const key = `${entryIsHull ? 1 : 0}|${entryFlat}|${entryShade.toFixed(2)}|${entrySwayAmp.toFixed(2)}|${entrySwayBaseY.toFixed(2)}|${entryOutlinePx.toFixed(2)}|${entrySide}`;
      let b = buckets.get(key);
      if (!b) {
        b = {
          key,
          isHull: entryIsHull,
          flat: entryFlat,
          shade: entryShade,
          swayAmp: entrySwayAmp,
          swayBaseY: entrySwayBaseY,
          outlinePx: entryOutlinePx,
          side: entrySide,
          entries: [],
        };
        buckets.set(key, b);
      }
      b.entries.push({
        mesh,
        parent,
        color: entryColor,
        isHull: entryIsHull,
        flat: entryFlat,
        shade: entryShade,
        swayAmp: entrySwayAmp,
        swayBaseY: entrySwayBaseY,
        outlinePx: entryOutlinePx,
        side: entrySide,
      });
    };

    // Check if this mesh has an outline hull child (added by addHullMesh)
    const hullChildren: THREE.Mesh[] = [];
    for (const sub of child.children) {
      if (
        sub instanceof THREE.Mesh &&
        !Array.isArray(sub.material) &&
        isGouacheShaderMat(sub.material) &&
        sub.material.defines?.IS_OUTLINE_HULL
      ) {
        hullChildren.push(sub);
      }
    }

    // Only batch meshes whose children are solely hull meshes (or none)
    if (child.children.length !== hullChildren.length) continue;

    addEntry(child, islandGroup, isHull, flat, shade, swayAmp, swayBaseY, outlinePx, mat.side, color);
    toRemove.push({mesh: child, parent: islandGroup});

    for (const h of hullChildren) {
      const hm = h.material as THREE.ShaderMaterial;
      // Copy parent matrix onto hull (hull has identity local transform in addHullMesh)
      h.position.copy(child.position);
      h.rotation.copy(child.rotation);
      h.scale.copy(child.scale);
      h.updateMatrix();
      addEntry(
        h,
        child,
        true,
        0,
        0,
        Number(hm.uniforms.uSwayAmp.value ?? 0),
        Number(hm.uniforms.uSwayBaseY.value ?? 0),
        Number(hm.uniforms.uOutlinePx.value ?? 1.35),
        hm.side,
        hm.uniforms.uOutlineColor.value as THREE.Vector3,
      );
    }
  }

  for (const item of toRemove) {
    item.parent.remove(item.mesh);
  }

  const createdGeos: THREE.BufferGeometry[] = [];
  for (const b of buckets.values()) {
    const geo = mergeEntries(b.entries);
    if (!geo) continue;
    createdGeos.push(geo);
    const batchedMesh = new THREE.Mesh(geo, matCache.get(b));
    if (b.isHull) batchedMesh.layers.set(1);
    islandGroup.add(batchedMesh);
  }

  return createdGeos;
}
