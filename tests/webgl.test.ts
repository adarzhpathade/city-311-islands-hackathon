import {afterEach, describe, expect, test, vi} from "vitest";
import {hasWebGL} from "../src/app/webgl";

function stubBrowser(search: string, getContext: (kind: string) => unknown) {
  vi.stubGlobal("window", {location: {search}});
  vi.stubGlobal("document", {
    createElement: (tag: string) => {
      expect(tag).toBe("canvas");
      return {getContext};
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("hasWebGL", () => {
  test("returns false in non-browser environments without document", () => {
    expect(hasWebGL()).toBe(false);
  });

  test("returns true when webgl2 context is active", () => {
    stubBrowser("", kind => (kind === "webgl2" ? {isContextLost: () => false} : null));
    expect(hasWebGL()).toBe(true);
  });

  test("falls back to webgl when webgl2 is null", () => {
    stubBrowser("", kind => (kind === "webgl" ? {isContextLost: () => false} : null));
    expect(hasWebGL()).toBe(true);
  });

  test("returns false when both webgl2 and webgl return null", () => {
    stubBrowser("", () => null);
    expect(hasWebGL()).toBe(false);
  });

  test("returns false when context creation throws", () => {
    stubBrowser("", () => {
      throw new Error("WebGL blocked");
    });
    expect(hasWebGL()).toBe(false);
  });

  test("returns false when the WebGL context is lost", () => {
    stubBrowser("", () => ({isContextLost: () => true}));
    expect(hasWebGL()).toBe(false);
  });

  test("returns false when ?islands=off is set even if WebGL works", () => {
    stubBrowser("?foo=1&islands=off", () => ({isContextLost: () => false}));
    expect(hasWebGL()).toBe(false);
  });
});
