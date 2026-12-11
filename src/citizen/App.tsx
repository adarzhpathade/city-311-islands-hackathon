import {useCallback, useEffect, useState} from "react";
import type {Request, Summary} from "../contract";
import {loadSample} from "../data/load";
import {SiteHeader} from "./components/SiteHeader";
import {buildCitizenHash, parseCitizenHash, type CitizenRoute} from "./router";
import {BoroughScreen} from "./screens/BoroughScreen";
import {ConfirmationScreen} from "./screens/ConfirmationScreen";
import {HomeScreen} from "./screens/HomeScreen";
import {MineScreen} from "./screens/MineScreen";
import {ReportScreen, type SubmittedComplaintReceipt} from "./screens/ReportScreen";
import {TrackScreen} from "./screens/TrackScreen";
import {loadSavedComplaints} from "./storage";

export function CitizenApp() {
  const [route, setRoute] = useState<CitizenRoute>(() =>
    parseCitizenHash(typeof window !== "undefined" ? window.location.hash : ""),
  );
  const [requests, setRequests] = useState<Request[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<SubmittedComplaintReceipt | null>(null);
  const [savedCount, setSavedCount] = useState(() => loadSavedComplaints().length);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseCitizenHash(window.location.hash));
      window.scrollTo({top: 0, behavior: "auto"});
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    loadSample()
      .then(loaded => {
        if (!active) return;
        setRequests(loaded.requests);
        setSummary(loaded.summary);
        setLoadingData(false);
      })
      .catch(err => {
        if (!active) return;
        setDataError(err instanceof Error ? err.message : "Could not load NYC 311 sample.");
        setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshSavedCount = useCallback(() => {
    setSavedCount(loadSavedComplaints().length);
  }, []);

  const handleSubmitted = useCallback((receipt: SubmittedComplaintReceipt) => {
    setLastReceipt(receipt);
    window.location.hash = buildCitizenHash({kind: "done", ref: receipt.ref});
  }, []);

  const activeBorough =
    route.kind === "borough"
      ? route.borough
      : route.kind === "report" && route.prefillBorough
        ? route.prefillBorough
        : "QUEENS";

  return (
    <div className="c-shell">
      <SiteHeader route={route} savedCount={savedCount} activeBorough={activeBorough} />

      <main style={{flex: 1}}>
        {dataError && (
          <div style={{padding: "12px var(--citizen-margin)"}}>
            <div className="c-alert" role="alert">
              Could not load reference 311 dataset: {dataError}
            </div>
          </div>
        )}

        {route.kind === "home" && (
          <HomeScreen
            requests={requests}
            summary={summary}
            loadingData={loadingData}
            savedCount={savedCount}
          />
        )}

        {route.kind === "report" && (
          <ReportScreen
            requests={requests}
            summary={summary}
            prefillBorough={route.prefillBorough}
            onSubmitted={handleSubmitted}
          />
        )}

        {route.kind === "done" && (
          <ConfirmationScreen
            refCode={route.ref}
            receipt={lastReceipt?.ref === route.ref ? lastReceipt : null}
            requests={requests}
            loadingData={loadingData}
            onSavedChange={refreshSavedCount}
          />
        )}

        {route.kind === "track" && (
          <TrackScreen
            requests={requests}
            loadingData={loadingData}
            initialQuery={route.initialQuery}
          />
        )}

        {route.kind === "mine" && <MineScreen onSavedChange={refreshSavedCount} />}

        {route.kind === "borough" && (
          <BoroughScreen
            borough={route.borough}
            requests={requests}
            summary={summary}
            loadingData={loadingData}
          />
        )}
      </main>

      <footer className="c-footer">
        <span>
          City 311 Islands · Citizen Portal · Expectations derived from 4 August mornings of NYC 311
          sample rows (as of Dec 4, 2026).
        </span>
        <span>Not for emergencies, call 911.</span>
      </footer>
    </div>
  );
}
