import {useCallback, useEffect, useMemo, useState} from "react";
import {analyze} from "../analysis";
import type {TrustKind} from "../contract";
import {loadSample, type Loaded} from "../data/load";
import {Dock, type View} from "./Dock";
import {ComparePage} from "./ComparePage";
import {DataCheckPage} from "./DataCheckPage";
import {MorningReview} from "./MorningReview";
import {trustIssueCount} from "./morning";
import {Toast} from "./Toast";

type State = {phase: "loading"} | {phase: "ready"; data: Loaded} | {phase: "error"; message: string};



export function App() {
  const [state, setState] = useState<State>({phase: "loading"});
  const [view, setView] = useState<View>("morning");
  const [toast, setToast] = useState<string | null>(null);
  const [exclude, setExclude] = useState<Partial<Record<TrustKind, boolean>>>({});
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let live = true;
    loadSample()
      .then(data => {
        if (live) {
          setExclude({});
          setState({phase: "ready", data});
        }
      })
      .catch((error: unknown) => live && setState({phase: "error", message: error instanceof Error ? error.message : String(error)}));
    return () => {
      live = false;
    };
  }, []);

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
  const page = {summary: shownSummary, requests, skipped, onToggleIssue: handleToggleIssue, onNotReady: setToast};
  return (
    <div className="app">
      {view === "morning" ? (
        <MorningReview summary={shownSummary} requests={requests} onNotReady={setToast} />
      ) : view === "compare" ? (
        <ComparePage {...page} />
      ) : view === "datacheck" ? (
        <DataCheckPage {...page} />
      ) : (
        <main className="app-soon">
          <h1 className="display">All Requests</h1>
          <p>This page is designed and comes next.</p>
        </main>
      )}
      <Dock view={view} onChange={setView} dataCheckCount={trustIssueCount(shownSummary)} />
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
