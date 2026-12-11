import {useEffect, useMemo, useRef, useState, type CSSProperties} from "react";
import type {Summary} from "../contract";
import {BOROUGH_COLORS} from "../design/palette";
import {NYC_BOROUGHS, titleBorough} from "./expectations";

interface Props {
  summary: Summary | null;
  borough: string;
  compact?: boolean;
}

const STILL_SLUG: Record<string, string> = {
  BRONX: "bronx",
  BROOKLYN: "brooklyn",
  MANHATTAN: "manhattan",
  QUEENS: "queens",
  "STATEN ISLAND": "staten-island",
};

function canUseLiveIsland(): boolean {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("islands") === "off") return false;
    // Phones get the painted SVG island: no 180 KB 3D download, no GPU/battery cost.
    if (window.matchMedia?.("(max-width: 760px), (pointer: coarse) and (max-width: 1024px)").matches) return false;

    const nav = navigator as Navigator & {
      connection?: {saveData?: boolean};
      deviceMemory?: number;
    };
    if (nav.connection?.saveData) return false;
    if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return false;
    if (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2) {
      return false;
    }

    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    if (typeof gl.isContextLost === "function" && gl.isContextLost()) return false;
    return true;
  } catch {
    return false;
  }
}

function readReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function PaintedIslandSvg({borough, accent}: {borough: string; accent: string}) {
  const label = (NYC_BOROUGHS as readonly string[]).includes(borough)
    ? titleBorough(borough)
    : "NYC";
  return (
    <svg
      viewBox="0 0 420 270"
      width="100%"
      height="100%"
      role="img"
      aria-label={`Painted gouache island illustration for ${label}`}
      style={{maxWidth: 420, maxHeight: "100%"}}
    >
      {/* Cool violet drop shadow */}
      <ellipse cx="212" cy="218" rx="146" ry="30" fill="#b3b5e0" opacity="0.38" />
      {/* Ripples */}
      <path d="M52 206 Q72 201 92 206" stroke="#7cbbe8" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M324 198 Q348 193 368 198" stroke="#7cbbe8" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M168 242 Q196 237 224 242" stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.6" />
      {/* Cut-earth cliff */}
      <path
        d="M84 142 L134 198 Q210 218 292 195 L338 140 L328 118 L92 118 Z"
        fill="#e2d8c8"
        stroke="#4a3528"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Meadow top tinted in borough colour */}
      <path
        d="M80 120 Q125 78 212 74 Q300 78 340 122 Q294 166 210 168 Q126 164 80 120 Z"
        fill={`color-mix(in srgb, ${accent} 32%, #bdd394)`}
        stroke="#4a3528"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Sandy cross avenues */}
      <path d="M138 122 L286 122" stroke="#f2deac" strokeWidth="14" strokeLinecap="round" />
      <path d="M210 88 L210 156" stroke="#f2deac" strokeWidth="12" strokeLinecap="round" />
      {/* Raised wooden plots */}
      <rect x="148" y="96" width="38" height="20" rx="3" fill="#dca865" stroke="#4a3528" strokeWidth="2" />
      <rect x="234" y="96" width="38" height="20" rx="3" fill="#dca865" stroke="#4a3528" strokeWidth="2" />
      <rect x="148" y="130" width="38" height="20" rx="3" fill="#dca865" stroke="#4a3528" strokeWidth="2" />
      <rect x="234" y="130" width="38" height="20" rx="3" fill={accent} stroke="#4a3528" strokeWidth="2" />
      {/* Borough square tree */}
      <circle cx="210" cy="112" r="17" fill="#6cb350" stroke="#4a3528" strokeWidth="2" />
      <circle cx="198" cy="117" r="11" fill="#86b04e" stroke="#4a3528" strokeWidth="1.5" />
      <circle cx="260" cy="100" r="10" fill="#6cb350" stroke="#4a3528" strokeWidth="1.5" />
    </svg>
  );
}

export function BoroughIslandHero({summary, borough, compact = false}: Props) {
  const isSpecificBorough = (NYC_BOROUGHS as readonly string[]).includes(borough);
  const targetBorough = isSpecificBorough ? borough : "QUEENS";
  const accent = BOROUGH_COLORS[targetBorough] ?? "#d9623b";

  const canWebGL = useMemo(() => canUseLiveIsland(), []);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [paused, setPaused] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [islandScale, setIslandScale] = useState(0.72);
  const sceneRef = useRef<{
    setSummary: (s: Summary) => void;
    setBorough: (b: string | null, animate?: boolean) => void;
    setPaused: (p: boolean) => void;
    fitAll: (animate?: boolean) => void;
    dispose: () => void;
  } | null>(null);

  const latestPropsRef = useRef({summary, targetBorough, paused: paused || reducedMotion});
  latestPropsRef.current = {summary, targetBorough, paused: paused || reducedMotion};

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!canWebGL || sceneFailed || !summary) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let timerId: number | undefined;
    let idleId: number | undefined;

    const mountScene = async () => {
      try {
        const {GouacheIslandsScene} = await import("../islands/gouacheScene");
        if (cancelled || !canvasRef.current) return;

        const instance = new GouacheIslandsScene(canvasRef.current, {
          layoutMode: "single",
          transparent: true,
        });
        sceneRef.current = instance;
        instance.setPaused(latestPropsRef.current.paused);
        if (latestPropsRef.current.summary) {
          instance.setSummary(latestPropsRef.current.summary);
          instance.setBorough(latestPropsRef.current.targetBorough, false);
        }
        setSceneReady(true);
      } catch {
        if (!cancelled) setSceneFailed(true);
      }
    };

    const schedule = () => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === "function") {
        idleId = win.requestIdleCallback(() => void mountScene(), {timeout: 300});
      } else {
        timerId = window.setTimeout(() => void mountScene(), 60);
      }
    };

    schedule();

    return () => {
      cancelled = true;
      const win = window as Window & {cancelIdleCallback?: (id: number) => void};
      if (idleId !== undefined && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      if (sceneRef.current) {
        sceneRef.current.dispose();
        sceneRef.current = null;
      }
      setSceneReady(false);
    };
  }, [canWebGL, sceneFailed, Boolean(summary)]);

  useEffect(() => {
    if (!sceneRef.current || !summary) return;
    sceneRef.current.setSummary(summary);
    sceneRef.current.setBorough(targetBorough, !reducedMotion);
  }, [summary, targetBorough, reducedMotion]);

  useEffect(() => {
    sceneRef.current?.setPaused(paused || reducedMotion);
  }, [paused, reducedMotion]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const updateScale = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const scale = Math.min(rect.width / 660, rect.height / 480);
      setIslandScale(Number(scale.toFixed(3)));
      sceneRef.current?.fitAll(false);
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [sceneReady]);

  const showCanvas = canWebGL && !sceneFailed;

  return (
    <div
      ref={wrapRef}
      className={`c-island-wrap${compact ? " is-compact" : ""}`}
      style={{"--island-scale": islandScale} as CSSProperties}
    >
      {!sceneReady && (
        <div className="c-island-fallback">
          {canWebGL ? (
            <PaintedIslandSvg borough={borough} accent={accent} />
          ) : (
            // Phones and low-power devices: a still of the same 3D island (~50 KB WebP) instead of WebGL.
            <img
              className="c-island-still"
              src={`${import.meta.env.BASE_URL}citizen/islands/${STILL_SLUG[targetBorough] ?? "queens"}.webp`}
              alt={`Painted island for ${titleBorough(targetBorough)}`}
              width={782}
              height={570}
              decoding="async"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          )}
        </div>
      )}
      {showCanvas && (
        <canvas
          ref={canvasRef}
          className="c-island-canvas"
          style={{opacity: sceneReady ? 1 : 0}}
          aria-label={`3D gouache island representing ${titleBorough(targetBorough)}`}
        />
      )}
      <div className="c-island-controls">
        <span className="c-island-caption">
          <span
            className="c-dot"
            style={{background: accent, marginRight: 6, verticalAlign: "middle"}}
            aria-hidden="true"
          />
          {isSpecificBorough ? `${titleBorough(targetBorough)} island` : "NYC borough island"}
        </span>
        {showCanvas && sceneReady && (
          <button
            type="button"
            className="c-ring-btn"
            aria-label={paused ? "Resume island motion" : "Pause island motion"}
            aria-pressed={paused}
            onClick={() => setPaused(p => !p)}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d={paused ? "M5 3l8 5-8 5z" : "M5 3v10M11 3v10"}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
