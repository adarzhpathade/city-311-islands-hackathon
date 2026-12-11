import {forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState} from "react";
import {AGENCY_NAMES, type Cell} from "../contract";
import {healthTier} from "../design/palette";
import {GouacheIslandsScene, type IslandTagAnchor, type SizeMode} from "../islands/gouacheScene";
import {computeMorningFreeInsets, isTagInFreeArea} from "../islands/layout";
import {IslandFallback} from "./IslandFallback";
import type {IslandHandle, IslandStageProps, LotSizeMode} from "./islandTypes";
import {titleCase} from "./morning";
import {hasWebGL} from "./webgl";
import "./water.css";

function mapSizeMode(mode: LotSizeMode): SizeMode {
  if (mode === "count") return "raw";
  if (mode === "noPolice") return "noNypd";
  return "per100k";
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

interface TagMeta {
  id: string;
  kind: "borough" | "plot";
  boroughName: string;
  cell?: Cell;
  code?: string;
  title: string;
  subtitle: string;
  color: string;
  urgent?: boolean;
}

export const IslandStage = forwardRef<IslandHandle, IslandStageProps>(function IslandStage(
  {
    summary,
    sizeMode,
    borough,
    paused,
    railOpen,
    rightInset,
    onHoverLot,
    onSelectLot,
    onSelectBorough,
    onIntroDone,
  },
  ref,
) {
  const webglAvailable = useMemo(() => hasWebGL(), []);
  const [contextFailed, setContextFailed] = useState(false);
  const reducedMotion = useReducedMotion();
  const motionPaused = paused || reducedMotion;
  const effectiveRightInset = rightInset ?? (railOpen ? 412 : 0);

  const waterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<GouacheIslandsScene | null>(null);
  const tagButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const introDoneCalledRef = useRef(false);

  const [tagMeta, setTagMeta] = useState<TagMeta[]>([]);

  // Live refs so scene callbacks always read latest props without recreating the WebGL context
  const railOpenRef = useRef(railOpen);
  railOpenRef.current = railOpen;
  const rightInsetRef = useRef(effectiveRightInset);
  rightInsetRef.current = effectiveRightInset;
  const boroughRef = useRef(borough);
  boroughRef.current = borough;
  const motionPausedRef = useRef(motionPaused);
  motionPausedRef.current = motionPaused;
  const callbacksRef = useRef({onHoverLot, onSelectLot, onSelectBorough, onIntroDone});
  callbacksRef.current = {onHoverLot, onSelectLot, onSelectBorough, onIntroDone};

  const fireIntroDone = () => {
    if (introDoneCalledRef.current) return;
    introDoneCalledRef.current = true;
    callbacksRef.current.onIntroDone?.();
  };

  const applyAnchorsToDom = (anchors: IslandTagAnchor[]) => {
    const w = canvasRef.current?.clientWidth || window.innerWidth;
    const h = canvasRef.current?.clientHeight || window.innerHeight;
    const railIsOpen = railOpenRef.current;
    const curRightInset = rightInsetRef.current;

    for (const a of anchors) {
      const btn = tagButtonsRef.current.get(a.id);
      if (!btn) continue;

      const marginX = a.kind === "borough" ? 52 : 46;
      const marginTop = a.kind === "borough" ? 32 : 24;
      const inFree = isTagInFreeArea(a.x, a.y, w, h, railIsOpen, marginX, marginTop, curRightInset);
      const visible = a.visible && inFree;

      btn.style.transform = `translate3d(${Math.round(a.x)}px, ${Math.round(a.y)}px, 0) translate(-50%, -100%)`;
      btn.style.opacity = visible ? "1" : "0";
      btn.style.pointerEvents = visible ? "auto" : "none";
      btn.disabled = !visible;
      btn.tabIndex = visible ? 0 : -1;
      btn.setAttribute("aria-hidden", visible ? "false" : "true");

      const countEl = btn.querySelector(".island-tag-count, .lot-tag-count");
      if (countEl && countEl.textContent !== a.subtitle) {
        countEl.textContent = a.subtitle;
      }
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      zoomBy(factor: number) {
        sceneRef.current?.zoomBy(factor);
      },
      focusLookFirst() {
        sceneRef.current?.focusLookFirst(!motionPausedRef.current);
      },
      fitAll() {
        sceneRef.current?.fitAll(!motionPausedRef.current);
        if (boroughRef.current !== null) {
          callbacksRef.current.onSelectBorough(null);
        }
      },
    }),
    [],
  );

  // Create WebGL scene once when WebGL is supported
  useEffect(() => {
    if (!webglAvailable || contextFailed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let scene: GouacheIslandsScene;
    try {
      scene = new GouacheIslandsScene(canvas, {
        layoutMode: "all5",
        transparent: true,
        waterCanvas: waterCanvasRef.current ?? undefined,
        getFreeInsets: () =>
          computeMorningFreeInsets(
            canvas.clientWidth || window.innerWidth,
            canvas.clientHeight || window.innerHeight,
            railOpenRef.current,
            rightInsetRef.current,
          ),
        onIntroDone: fireIntroDone,
        onHoverPlot: hit => {
          callbacksRef.current.onHoverLot(
            hit
              ? {
                  cell: hit.cell,
                  x: hit.screenX,
                  y: hit.screenY,
                  tierLabel: hit.tierLabel,
                  tierColor: hit.tierColor,
                }
              : null,
          );
        },
        onSelectPlot: cell => {
          callbacksRef.current.onSelectLot(cell);
        },
        onTagsUpdate: anchors => {
          applyAnchorsToDom(anchors);
        },
      });
    } catch {
      setContextFailed(true);
      return;
    }

    sceneRef.current = scene;
    (window as unknown as {__ISLANDS_DEBUG__?: unknown}).__ISLANDS_DEBUG__ = {
      getStats: () => scene.getStats(),
      getRenderer: () => scene.getWebGLRendererString(),
    };

    return () => {
      delete (window as unknown as {__ISLANDS_DEBUG__?: unknown}).__ISLANDS_DEBUG__;
      sceneRef.current = null;
      scene.dispose();
    };
  }, [webglAvailable, contextFailed]);

  // Sync Summary data + tag metadata list
  useEffect(() => {
    const nextMeta: TagMeta[] = [];
    for (const b of summary.boroughs) {
      nextMeta.push({
        id: `borough:${b.name}`,
        kind: "borough",
        boroughName: b.name,
        title: titleCase(b.name),
        subtitle: `${b.open} open`,
        color: `var(--boro-${b.name === "STATEN ISLAND" ? "staten" : b.name.toLowerCase()})`,
      });
    }
    for (const cell of summary.cells) {
      nextMeta.push({
        id: `plot:${cell.borough}:${cell.agency}`,
        kind: "plot",
        boroughName: cell.borough,
        cell,
        code: cell.agency,
        title: AGENCY_NAMES[cell.agency] ?? cell.agency,
        subtitle: cell.open > 0 ? `${cell.open} open` : `${cell.total} closed`,
        color: healthTier(cell.health).fill,
        urgent: cell.open > 0 && (summary.lookFirst?.agency === cell.agency || cell.health < 0.4),
      });
    }
    setTagMeta(nextMeta);
  }, [summary]);

  // Push Summary into the scene after React mounts tag buttons
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setPaused(motionPausedRef.current);
    scene.setSummary(summary);
    scene.applySizeMode(mapSizeMode(sizeMode), false);
    scene.setBorough(boroughRef.current, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, tagMeta]);

  // Sync sizeMode with GSAP transition (instant when paused or reduced motion)
  useEffect(() => {
    sceneRef.current?.applySizeMode(mapSizeMode(sizeMode), !motionPausedRef.current);
  }, [sizeMode]);

  // Sync borough selection
  useEffect(() => {
    sceneRef.current?.setBorough(borough, !motionPausedRef.current);
  }, [borough]);

  // Sync paused / reduced-motion state
  useEffect(() => {
    sceneRef.current?.setPaused(motionPaused);
    if (motionPaused) {
      fireIntroDone();
    }
  }, [motionPaused]);

  // Call onIntroDone immediately when WebGL fallback is shown
  useEffect(() => {
    if (!webglAvailable || contextFailed) {
      fireIntroDone();
    }
  }, [webglAvailable, contextFailed]);

  // Reframe inside updated free area when right rail opens/folds or rightInset changes
  useEffect(() => {
    sceneRef.current?.refreshLayout(!motionPausedRef.current);
  }, [railOpen, effectiveRightInset]);

  if (!webglAvailable || contextFailed) {
    return <IslandFallback summary={summary} borough={borough} onSelectLot={onSelectLot} />;
  }

  return (
    <section className="island-stage" aria-label="Borough islands">
      <canvas
        ref={waterCanvasRef}
        className="water-canvas"
        aria-hidden="true"
      />
      <canvas
        ref={canvasRef}
        className="island-canvas"
        tabIndex={0}
        aria-label="Interactive 3D map of the five New York City borough islands"
      />
      <div className="island-tags">
        {tagMeta.map(tag =>
          tag.kind === "borough" ? (
            <button
              key={tag.id}
              type="button"
              ref={el => {
                if (el) tagButtonsRef.current.set(tag.id, el);
                else tagButtonsRef.current.delete(tag.id);
              }}
              className="island-tag"
              aria-pressed={borough === tag.boroughName}
              style={{opacity: 0, pointerEvents: "none"}}
              onClick={() => onSelectBorough(tag.boroughName)}
            >
              <span className="dot" style={{background: tag.color}} aria-hidden="true" />
              <span className="display island-tag-name">{tag.title}</span>
              <span className="island-tag-count">{tag.subtitle}</span>
            </button>
          ) : (
            <button
              key={tag.id}
              type="button"
              ref={el => {
                if (el) tagButtonsRef.current.set(tag.id, el);
                else tagButtonsRef.current.delete(tag.id);
              }}
              className="lot-tag"
              style={{opacity: 0, pointerEvents: "none"}}
              onClick={() => {
                if (tag.cell) {
                  sceneRef.current?.focusAgencyLot(
                    tag.cell.agency,
                    !motionPausedRef.current,
                    tag.cell.borough,
                  );
                  onSelectLot(tag.cell);
                }
              }}
            >
              <span className="dot" style={{background: tag.color}} aria-hidden="true" />
              <span className="lot-tag-code">{tag.code}</span>
              <span className={`lot-tag-count${tag.urgent ? " is-urgent" : ""}`}>{tag.subtitle}</span>
            </button>
          ),
        )}
      </div>
    </section>
  );
});
