// Gouache-on-paper water palette & pure polygon signed-distance-field generator.
// Harmonizes with GOUACHE / BOROUGH_COLORS in src/design/palette.ts without modifying it.

export const WATER_PALETTE = {
  // Calm muted blue-green gouache sea washes (keep luminance >= ~0.62 so --ink / --ink-2 stay legible)
  seaMid: "#c3dce0",
  seaDeep: "#b6d1d8",
  seaWash: "#cae1da",
  seaLight: "#d4e7e4",

  // Coastal shallows, contact shadow, and shoreline foam ring
  shallowsOuter: "#d6ebe5",
  shallowsInner: "#e4f2ec",
  shoreFoam: "#f7f8f2",
  contactTint: "#8ca8bd",

  // Drifting painterly ripple dashes
  rippleFoam: "#f1f7f3",
  rippleMid: "#7eb2c2",
  rippleDark: "#5b92a8",
} as const;

export const SDF_MIN_DIST = -2.0;
export const SDF_SPAN = 14.0;

export function hexToRgbArray(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

export interface IslandSdfData {
  size: number;
  halfExtent: number;
  /** RGBA8 texels (R encodes normalized signed distance in [SDF_MIN_DIST, SDF_MIN_DIST + SDF_SPAN]). */
  data: Uint8Array;
}

/**
 * Computes an exact 2D signed-distance field around an island's clockwise XZ shoreline polygon.
 * Negative values are inside the island; 0 is the cliff shoreline; positive values extend into the water.
 */
export function computePolygonSignedDistanceField(
  rimPts: ReadonlyArray<[number, number]>,
  halfExtent: number,
  size = 112,
): IslandSdfData {
  const n = rimPts.length;
  const data = new Uint8Array(size * size * 4);
  if (n < 3) {
    data.fill(255);
    return {size, halfExtent, data};
  }

  // Precompute edge segments once to keep startup bake fast (~1-2ms per island).
  const ax = new Float32Array(n);
  const az = new Float32Array(n);
  const bx = new Float32Array(n);
  const bz = new Float32Array(n);
  const dx = new Float32Array(n);
  const dz = new Float32Array(n);
  const invLenSq = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const p = rimPts[i];
    const q = rimPts[(i + 1) % n];
    ax[i] = p[0];
    az[i] = p[1];
    bx[i] = q[0];
    bz[i] = q[1];
    const ex = q[0] - p[0];
    const ez = q[1] - p[1];
    dx[i] = ex;
    dz[i] = ez;
    const l2 = ex * ex + ez * ez;
    invLenSq[i] = l2 > 1e-9 ? 1 / l2 : 0;
  }

  const spanWorld = halfExtent * 2;
  const invSize = 1 / size;

  for (let iy = 0; iy < size; iy++) {
    const z = -halfExtent + (iy + 0.5) * invSize * spanWorld;
    const rowOff = iy * size * 4;
    for (let ix = 0; ix < size; ix++) {
      const x = -halfExtent + (ix + 0.5) * invSize * spanWorld;

      let minDistSq = Infinity;
      let inside = false;

      for (let i = 0; i < n; i++) {
        const px = ax[i];
        const pz = az[i];
        const qx = bx[i];
        const qz = bz[i];

        if ((pz > z) !== (qz > z) && x < ((qx - px) * (z - pz)) / (qz - pz || 1e-9) + px) {
          inside = !inside;
        }

        const vx = x - px;
        const vz = z - pz;
        let t = (vx * dx[i] + vz * dz[i]) * invLenSq[i];
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = vx - dx[i] * t;
        const cz = vz - dz[i] * t;
        const d2 = cx * cx + cz * cz;
        if (d2 < minDistSq) minDistSq = d2;
      }

      const sd = inside ? -Math.sqrt(minDistSq) : Math.sqrt(minDistSq);
      const norm = Math.max(0, Math.min(1, (sd - SDF_MIN_DIST) / SDF_SPAN));
      const byte = Math.round(norm * 255);
      const idx = rowOff + ix * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  return {size, halfExtent, data};
}
