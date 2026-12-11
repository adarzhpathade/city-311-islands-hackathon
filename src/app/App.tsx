import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {flushSync} from "react-dom";
import {analyze} from "../analysis";
import type {TrustKind} from "../contract";
import {loadSample, SAMPLE_NAME, type Loaded} from "../data/load";
import {startLoad, type CancelLoad} from "../data/loadClient";
import {Dock, type View} from "./Dock";
import {ComparePage} from "./ComparePage";
import {DataCheckPage} from "./DataCheckPage";
import {LoadPanel} from "./LoadPanel";
import {MorningReview} from "./MorningReview";
import {RequestsPage} from "./RequestsPage";
import {trustIssueCount} from "./morning";
import {reduceLoadEvent, startJob, type LoadJob} from "./loadPanelModel";
import {Toast} from "./Toast";
import type {ProofFilter} from "./proof";
import "./loadPanel.css";

type State = {phase: "loading"} | {phase: "ready"; data: Loaded} | {phase: "error"; message: string};

const IDLE: LoadJob = {status: "idle"};

function hasFileDrag(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

const VIEW_ORDER: View[] = ["morning", "compare", "datacheck", "requests"];

/** The page lives in the address (#compare, #datacheck, #requests, #live), so a refresh reopens the same page. */
function viewFromHash(): View {
  const h = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (h === "live") return "requests";
  return (VIEW_ORDER as string[]).includes(h) ? (h as View) : "morning";
}

function writeHash(view: View) {
  const live = view === "requests" && window.location.hash.toLowerCase() === "#live";
  const next = view === "morning" ? "" : `#${live ? "live" : view}`;
  if (window.location.hash !== next) history.replaceState(null, "", `${window.location.pathname}${window.location.search}${next}`);
}

export function App() {
  const [state, setState] = useState<State>({phase: "loading"});
  const [view, setView] = useState<View>(viewFromHash);
  /** Rows filter for All Requests, set by "See the N requests", island lots and Compare. */
  const [proof, setProof] = useState<ProofFilter | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [exclude, setExclude] = useState<Partial<Record<TrustKind, boolean>>>({});
  const [customName, setCustomName] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [loadOpen, setLoadOpen] = useState(false);
  const [job, setJob] = useState<LoadJob>(IDLE);
  const sampleRef = useRef<Loaded | null>(null);
  const fileRef = useRef<File | null>(null);
  const cancelRef = useRef<CancelLoad | null>(null);
  const jobIdRef = useRef(0);
  const clearToast = useCallback(() => setToast(null), []);

  // Replaces the data every page reads from. Bumping dataVersion remounts the pages, so none keeps state from the old file.
  const applyData = useCallback((data: Loaded, name: string | null) => {
    setExclude({});
    setProof(null); // a proof from the old file would point at rows that no longer exist
    setCustomName(name);
    setDataVersion(version => version + 1);
    setState({phase: "ready", data});
  }, []);

  useEffect(() => {
    let live = true;
    loadSample()
      .then(data => {
        if (!live) return;
        sampleRef.current = data;
        applyData(data, null);
      })
      .catch((error: unknown) => live && setState({phase: "error", message: error instanceof Error ? error.message : String(error)}));
    return () => {
      live = false;
    };
  }, [applyData]);

  // A file dragged anywhere on the page must not make the browser navigate to it.
  useEffect(() => {
    const block = (event: DragEvent) => {
      if (hasFileDrag(event)) event.preventDefault();
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  useEffect(() => () => cancelRef.current?.(), []);

  const readyData = state.phase === "ready" ? state.data : null;
  const shownSummary = useMemo(() => {
    if (!readyData) return null;
    if (Object.keys(exclude).length === 0) return readyData.summary;
    return analyze(readyData.requests, readyData.summary.source.name, {
      exclude,
      skipped: readyData.skipped,
    });
  }, [readyData, exclude]);

  const handleToggleIssue = useCallback((kind: string, included: boolean) => {
    setExclude(prev => ({...prev, [kind]: !included}));
  }, []);

  const beginLoad = useCallback(
    (file: File, rulesOnly: boolean) => {
      cancelRef.current?.();
      const id = ++jobIdRef.current;
      fileRef.current = file;
      setJob(startJob(id, file.name, file.size));
      setLoadOpen(true);
      cancelRef.current = startLoad(file, file.name, event => {
        if (event.type === "done") {
          cancelRef.current = null;
          applyData(event.loaded, file.name);
        } else if (event.type === "error") {
          cancelRef.current = null;
        }
        setJob(prev => (prev.status === "running" && prev.id === id ? reduceLoadEvent(prev, event) : prev));
      }, {rulesOnly});
    },
    [applyData],
  );

  const startFile = useCallback((file: File) => beginLoad(file, false), [beginLoad]);

  // Undo AI matches: the same file again, rules only.
  const undoAi = useCallback(() => {
    if (fileRef.current) beginLoad(fileRef.current, true);
  }, [beginLoad]);

  const closeLoad = useCallback(() => {
    if (cancelRef.current) {
      cancelRef.current();
      cancelRef.current = null;
    }
    setJob(IDLE);
    setLoadOpen(false);
  }, []);

  const backToSample = useCallback(() => {
    if (!sampleRef.current) return;
    cancelRef.current?.();
    cancelRef.current = null;
    setJob(IDLE);
    applyData(sampleRef.current, null);
  }, [applyData]);

  const handleDone = useCallback(() => {
    setJob(IDLE);
    setLoadOpen(false);
  }, []);

  const viewRef = useRef(view);
  viewRef.current = view;

  // Page change: the old page slides out and the new one glides in from the side of the tab picked
  // (View Transitions; the docks stay still). Instant where unsupported or with reduced motion.
  const changeView = useCallback((next: View) => {
    const apply = () => {
      writeHash(next);
      setView(next);
      setLoadOpen(false);
    };
    const doc = document as Document & {startViewTransition?: (update: () => void) => unknown};
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (next === viewRef.current || !doc.startViewTransition || reduced) {
      apply();
      return;
    }
    const forward = VIEW_ORDER.indexOf(next) > VIEW_ORDER.indexOf(viewRef.current);
    document.documentElement.dataset.navDir = forward ? "forward" : "back";
    doc.startViewTransition(() => flushSync(apply));
  }, []);

  const openProof = useCallback(
    (next: ProofFilter) => {
      setProof(next);
      changeView("requests");
    },
    [changeView],
  );
  const clearProof = useCallback(() => setProof(null), []);

  if (state.phase === "loading") {
    return <main className="app-status" role="status">Reading the request sample…</main>;
  }
  if (state.phase === "error") {
    return <main className="app-status" role="alert">{state.message}</main>;
  }
  if (!readyData || !shownSummary) {
    return null;
  }

  const {requests, skipped} = readyData;
  const page = {
    summary: shownSummary,
    requests,
    skipped,
    onToggleIssue: handleToggleIssue,
    onNotReady: setToast,
    proof,
    onOpenProof: openProof,
    onClearProof: clearProof,
  };
  return (
    <div className="app">
      {view === "morning" ? (
        <MorningReview
          key={dataVersion}
          summary={shownSummary}
          requests={requests}
          onNotReady={setToast}
          loadOpen={loadOpen}
          onOpenLoad={() => setLoadOpen(true)}
          onDropFile={startFile}
          onOpenProof={openProof}
          busy={job.status === "running"}
        />
      ) : view === "compare" ? (
        <ComparePage key={dataVersion} {...page} />
      ) : view === "datacheck" ? (
        <DataCheckPage key={dataVersion} {...page} />
      ) : (
        // Remount per proof so the list starts from the proof's rows with the default query.
        <RequestsPage key={`${dataVersion}-${proof?.key ?? 0}`} {...page} />
      )}
      {view === "morning" && (
        <LoadPanel
          open={loadOpen}
          job={job}
          customName={customName}
          currentName={customName ?? SAMPLE_NAME}
          currentRows={readyData.summary.source.rowsRead}
          currentAi={readyData.ai}
          onClose={closeLoad}
          onPick={startFile}
          onBackToSample={backToSample}
          onUndoAi={undoAi}
          onDone={handleDone}
        />
      )}
      <Dock view={view} onChange={changeView} dataCheckCount={trustIssueCount(shownSummary)} />
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
