import {useCallback, useEffect, useState} from "react";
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
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let live = true;
    loadSample()
      .then(data => live && setState({phase: "ready", data}))
      .catch((error: unknown) => live && setState({phase: "error", message: error instanceof Error ? error.message : String(error)}));
    return () => {
      live = false;
    };
  }, []);

  if (state.phase === "loading") {
    return <main className="app-status" role="status">Reading the request sample…</main>;
  }
  if (state.phase === "error") {
    return <main className="app-status" role="alert">{state.message}</main>;
  }

  const {summary, requests, skipped} = state.data;
  const page = {summary, requests, skipped, onNotReady: setToast};
  return (
    <div className="app">
      {view === "morning" ? (
        <MorningReview summary={summary} requests={requests} onNotReady={setToast} />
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
      <Dock view={view} onChange={setView} dataCheckCount={trustIssueCount(summary)} />
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
