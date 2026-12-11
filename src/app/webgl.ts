// OWNER: island worker 3 (A-6.8). Whether this browser can draw the 3D islands.
export function hasWebGL(): boolean {
  try {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("islands") === "off") return false;
    }
    if (typeof document === "undefined") return false;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    if (typeof gl.isContextLost === "function" && gl.isContextLost()) return false;
    return true;
  } catch {
    return false;
  }
}
