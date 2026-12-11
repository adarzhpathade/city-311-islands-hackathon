// Original GLSL Gouache-on-Paper Surface Shader, Constant-Pixel Outline Hull, and Sun Shadow Pass.
// Produces matte storybook gouache pigment: warm cream sun-lit faces, cool violet shaded faces &
// cast shadows, zoom-adaptive directional brushstroke texture pinned to the picture plane, and
// constant-pixel warm umber ink outlines.

import * as THREE from "three";

export interface GouacheSharedUniforms {
  uCamRight: {value: THREE.Vector3};
  uCamUp: {value: THREE.Vector3};
  uCamForward: {value: THREE.Vector3};
  uLightDir: {value: THREE.Vector3};
  uWorldPerPx: {value: number};
  uDpr: {value: number};
  uTime: {value: number};
  uReveal: {value: THREE.Vector4}; // (centerX, centerY, radius, progress 0..1)
  uIslandGrade: {value: THREE.Vector3}; // per-island subtle atmospheric tint
  uShadowMap: {value: THREE.Texture | null};
  uShadowMatrix: {value: THREE.Matrix4};
  uShadowEnabled: {value: number};
  uShadowTexel: {value: number};
}

export interface IslandUniforms {
  uReveal: {value: THREE.Vector4};
  uIslandGrade: {value: THREE.Vector3};
}

export function createIslandUniforms(grade = new THREE.Vector3(1, 1, 1)): IslandUniforms {
  return {
    uReveal: {value: new THREE.Vector4(0, 0, 32, 1)},
    uIslandGrade: {value: grade},
  };
}

export function createSharedUniforms(): GouacheSharedUniforms {
  // Isometric-style camera basis: azimuth 45 deg, elevation ~34 deg
  const elev = (34 * Math.PI) / 180;
  const azim = Math.PI / 4;
  const forward = new THREE.Vector3(
    -Math.cos(elev) * Math.cos(azim),
    -Math.sin(elev),
    -Math.cos(elev) * Math.sin(azim),
  ).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  // Warm morning sun from upper-left-front
  const lightDir = new THREE.Vector3(-0.52, 0.74, 0.42).normalize();

  return {
    uCamRight: {value: right},
    uCamUp: {value: up},
    uCamForward: {value: forward},
    uLightDir: {value: lightDir},
    uWorldPerPx: {value: 0.04},
    uDpr: {value: 1},
    uTime: {value: 0},
    uReveal: {value: new THREE.Vector4(0, 0, 40, 1)},
    uIslandGrade: {value: new THREE.Vector3(1, 1, 1)},
    uShadowMap: {value: null},
    uShadowMatrix: {value: new THREE.Matrix4()},
    uShadowEnabled: {value: 0},
    uShadowTexel: {value: 1 / 2048},
  };
}

export function hexToRgbVec3(hex: string): THREE.Vector3 {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return new THREE.Vector3(
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  );
}

const GOUACHE_VERTEX = /* glsl */ `
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uWorldPerPx;
uniform float uDpr;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSwayBaseY;
uniform float uOutlinePx;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
#ifdef USE_VERTEX_COLOR
varying vec3 vVertColor;
#endif

void main() {
  #ifdef USE_VERTEX_COLOR
  vVertColor = color;
  #endif

  vec3 localPos = position;
  vec3 localNrm = normal;

  vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
  #ifdef USE_INSTANCING
  worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
  vec3 worldNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * localNrm);
  #else
  vec3 worldNrm = normalize(mat3(modelMatrix) * localNrm);
  #endif

  // Gentle spatial breeze sway for trees, shrubs, and flags
  if (uSwayAmp > 0.0001) {
    float h = max(0.0, worldPos.y - uSwayBaseY);
    float gust = sin(uTime * 2.1 + worldPos.x * 0.24 + worldPos.z * 0.19)
               + 0.45 * sin(uTime * 3.7 + worldPos.x * 0.51 - worldPos.z * 0.33);
    float bend = h * h * 0.045 * uSwayAmp * gust;
    worldPos.x += bend * 0.8;
    worldPos.z += bend * 0.55;
  }

  #ifdef IS_OUTLINE_HULL
  // Push back-facing hull outward in the 2D picture plane for constant-pixel ink line weight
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

const GOUACHE_FRAGMENT = /* glsl */ `
precision highp float;

uniform vec3 uBaseColor;
uniform vec3 uOutlineColor;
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
#ifdef USE_VERTEX_COLOR
varying vec3 vVertColor;
#endif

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

// Procedural flat-bristle gouache brush strokes in picture-plane coordinates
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

  // Radial ragged-brush intro reveal
  if (uReveal.w < 0.999) {
    float dist = length(pic - uReveal.xy) / max(1.0, uReveal.z);
    float rag = (valueNoise(pic.x * 1.35 + pic.y * 1.05) - 0.5) * 0.18;
    if (dist + rag > uReveal.w * 1.25) discard;
  }

  #ifdef IS_OUTLINE_HULL
  gl_FragColor = vec4(uOutlineColor, 1.0);
  return;
  #endif

  #ifdef USE_VERTEX_COLOR
  vec3 pigment = vVertColor;
  #else
  vec3 pigment = uBaseColor;
  #endif

  vec3 n = normalize(vWorldNormal);
  float ndl = dot(n, uLightDir);

  float softness = 1.0 - uFlatSurface;
  float sunLit = smoothstep(mix(0.52, 0.26, softness), mix(0.64, 0.84, softness), ndl);
  float turnedAway = 1.0 - smoothstep(mix(0.04, -0.22, softness), mix(0.16, 0.30, softness), ndl);

  // Warm cream highlight toward the sun
  vec3 col = mix(pigment, vec3(1.0, 0.972, 0.905), 0.18 * sunLit);

  // Cool violet-periwinkle gouache wash on shaded sides and cast sun shadows
  float castShade = sampleSunShadow(vWorldPos, n) * (1.0 - turnedAway);
  float shadeFactor = max(turnedAway * uShadeStrength, castShade * 0.72);
  col *= mix(vec3(1.0), vec3(0.70, 0.72, 0.89), clamp(shadeFactor, 0.0, 1.0));

  // Zoom-adaptive directional brushstrokes (ground along diagonal, walls vertical, foliage slanted)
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

export interface GouacheMatOptions {
  color?: string;
  flat?: boolean;
  shade?: number;
  swayAmp?: number;
  swayBaseY?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
}

export class GouacheMaterialLibrary {
  public shared: GouacheSharedUniforms;
  private islandUniforms?: IslandUniforms;
  private cache = new Map<string, THREE.ShaderMaterial>();
  private hullCache = new Map<string, THREE.ShaderMaterial>();

  constructor(shared: GouacheSharedUniforms, islandUniforms?: IslandUniforms) {
    this.shared = shared;
    this.islandUniforms = islandUniforms;
  }

  public surface(opts: GouacheMatOptions = {}): THREE.ShaderMaterial {
    const color = opts.color ?? "#fbf8f2";
    const flat = opts.flat ?? true;
    const shade = opts.shade ?? 0.62;
    const swayAmp = opts.swayAmp ?? 0;
    const swayBaseY = opts.swayBaseY ?? 0;
    const vertexColors = opts.vertexColors ?? false;
    const side = opts.side ?? THREE.FrontSide;

    const key = `${color}|${flat ? 1 : 0}|${shade}|${swayAmp}|${swayBaseY}|${vertexColors ? 1 : 0}|${side}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const defines: Record<string, number> = {};
    if (vertexColors) defines.USE_VERTEX_COLOR = 1;

    const mat = new THREE.ShaderMaterial({
      vertexShader: GOUACHE_VERTEX,
      fragmentShader: GOUACHE_FRAGMENT,
      defines,
      side,
      uniforms: {
        ...this.shared,
        ...this.islandUniforms,
        uBaseColor: {value: hexToRgbVec3(color)},
        uOutlineColor: {value: hexToRgbVec3("#4a3528")},
        uFlatSurface: {value: flat ? 1.0 : 0.0},
        uShadeStrength: {value: shade},
        uSwayAmp: {value: swayAmp},
        uSwayBaseY: {value: swayBaseY},
        uOutlinePx: {value: 0},
      },
    });
    this.cache.set(key, mat);
    return mat;
  }

  public outlineHull(
    pxWeight = 1.45,
    color = "#4a3528",
    swayAmp = 0,
    swayBaseY = 0,
  ): THREE.ShaderMaterial {
    const key = `${pxWeight}|${color}|${swayAmp}|${swayBaseY}`;
    const hit = this.hullCache.get(key);
    if (hit) return hit;

    const mat = new THREE.ShaderMaterial({
      vertexShader: GOUACHE_VERTEX,
      fragmentShader: GOUACHE_FRAGMENT,
      defines: {IS_OUTLINE_HULL: 1},
      side: THREE.BackSide,
      uniforms: {
        ...this.shared,
        ...this.islandUniforms,
        uBaseColor: {value: hexToRgbVec3(color)},
        uOutlineColor: {value: hexToRgbVec3(color)},
        uFlatSurface: {value: 0},
        uShadeStrength: {value: 0},
        uSwayAmp: {value: swayAmp},
        uSwayBaseY: {value: swayBaseY},
        uOutlinePx: {value: pxWeight},
      },
    });
    this.hullCache.set(key, mat);
    return mat;
  }

  public dispose(): void {
    for (const m of this.cache.values()) m.dispose();
    for (const m of this.hullCache.values()) m.dispose();
    this.cache.clear();
    this.hullCache.clear();
  }
}

/** Orthographic Sun Depth Pass snapped to world texels so shadows stay rock-solid while panning. */
export class SunShadowPass {
  private rt: THREE.WebGLRenderTarget;
  private sunCam: THREE.OrthographicCamera;
  private depthMat: THREE.MeshBasicMaterial;
  private biasMatrix = new THREE.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1,
  );
  private shared: GouacheSharedUniforms;

  constructor(shared: GouacheSharedUniforms, mapSize = 2048) {
    this.shared = shared;
    this.rt = new THREE.WebGLRenderTarget(mapSize, mapSize, {
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    const depthTex = new THREE.DepthTexture(mapSize, mapSize);
    depthTex.type = THREE.UnsignedIntType;
    this.rt.depthTexture = depthTex;

    shared.uShadowMap.value = depthTex;
    shared.uShadowTexel.value = 1 / mapSize;

    this.sunCam = new THREE.OrthographicCamera(-35, 35, 35, -35, 1, 260);
    this.depthMat = new THREE.MeshBasicMaterial({colorWrite: false});
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCam: THREE.Camera,
    focusTarget: THREE.Vector3,
    span = 68,
  ): void {
    const lightDir = this.shared.uLightDir.value;
    this.sunCam.position.copy(focusTarget).addScaledVector(lightDir, 120);
    this.sunCam.lookAt(focusTarget);
    this.sunCam.updateMatrixWorld(true);

    // Snap orthographic frustum to shadow-map texel grid to prevent shadow swimming
    const texelWorld = span / this.rt.width;
    const half = span / 2;
    const cx = Math.round(0 / texelWorld) * texelWorld;
    const cy = Math.round(0 / texelWorld) * texelWorld;
    this.sunCam.left = cx - half;
    this.sunCam.right = cx + half;
    this.sunCam.bottom = cy - half;
    this.sunCam.top = cy + half;
    this.sunCam.near = 15;
    this.sunCam.far = 220;
    this.sunCam.updateProjectionMatrix();

    this.shared.uShadowMatrix.value
      .multiplyMatrices(this.biasMatrix, this.sunCam.projectionMatrix)
      .multiply(this.sunCam.matrixWorldInverse);

    // Layer 0 = solid shadow-casting geometry; Layer 1 = painterly strokes (excluded from shadow pass)
    this.sunCam.layers.set(0);

    renderer.setRenderTarget(this.rt);
    renderer.clear(true, true, false);
    scene.overrideMaterial = this.depthMat;
    this.shared.uShadowEnabled.value = 0;
    renderer.render(scene, this.sunCam);
    scene.overrideMaterial = null;

    renderer.setRenderTarget(null);
    this.shared.uShadowEnabled.value = 1;
    renderer.render(scene, mainCam);
    this.shared.uShadowEnabled.value = 0;
  }

  public dispose(): void {
    this.rt.dispose();
    this.depthMat.dispose();
  }
}
