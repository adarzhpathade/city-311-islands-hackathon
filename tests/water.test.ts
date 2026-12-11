import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe, expect, test} from "vitest";
import mock from "../fixtures/summary.sample.json";
import type {Summary} from "../src/contract";
import {GOUACHE} from "../src/design/palette";
import {IslandFallback} from "../src/app/IslandFallback";
import {compactSlotsForCount, computeCompactIslandPolygon} from "../src/islands/layout";
import {
  computePolygonSignedDistanceField,
  hexToRgbArray,
  SDF_MIN_DIST,
  SDF_SPAN,
  WATER_PALETTE,
} from "../src/islands/waterPalette";

const summary = mock as unknown as Summary;

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgbArray(hex).map(c =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lA = relativeLuminance(hexA);
  const lB = relativeLuminance(hexB);
  const hi = Math.max(lA, lB);
  const lo = Math.min(lA, lB);
  return (hi + 0.05) / (lo + 0.05);
}

describe("gouache water palette & SDF", () => {
  test("sea washes maintain readable contrast against masthead ink colors", () => {
    // Upper-left morning sea wash keeps WCAG AA >= 4.5:1 even for muted tagline ink (--ink-2)
    expect(contrastRatio(WATER_PALETTE.seaLight, GOUACHE.inkMuted)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(WATER_PALETTE.seaMid, GOUACHE.inkMuted)).toBeGreaterThanOrEqual(4.5);
    // Display title (--ink) has high contrast across every sea tone
    for (const key of ["seaLight", "seaMid", "seaDeep", "seaWash"] as const) {
      expect(contrastRatio(WATER_PALETTE[key], GOUACHE.ink)).toBeGreaterThan(8.5);
    }
  });

  test("computePolygonSignedDistanceField encodes negative inside, ~0 on rim, positive outside", () => {
    const poly = computeCompactIslandPolygon(compactSlotsForCount(10));
    const halfExtent = 32;
    const size = 64;
    const sdf = computePolygonSignedDistanceField(poly, halfExtent, size);
    expect(sdf.data).toHaveLength(size * size * 4);

    const decodeAt = (ix: number, iy: number) => {
      const byte = sdf.data[(iy * size + ix) * 4];
      return (byte / 255) * SDF_SPAN + SDF_MIN_DIST;
    };

    // Center of island (0, 0) -> ix ~ 32, iy ~ 32 -> strictly negative
    const centerSd = decodeAt(Math.floor(size / 2), Math.floor(size / 2));
    expect(centerSd).toBeLessThan(-1.0);

    // Far corner (-halfExtent, -halfExtent) -> ix = 0, iy = 0 -> strictly positive
    const cornerSd = decodeAt(0, 0);
    expect(cornerSd).toBeGreaterThan(5.0);
  });

  test("IslandFallback includes the painted water-backdrop layer", () => {
    const html = renderToStaticMarkup(
      createElement(IslandFallback, {summary, borough: null, onSelectLot: () => {}}),
    );
    expect(html).toContain('class="water-backdrop"');
  });
});
