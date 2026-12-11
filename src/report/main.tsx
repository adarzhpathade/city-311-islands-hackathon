import {StrictMode} from "react";
import {createRoot} from "react-dom/client";
import {ReportApp} from "./App";
import "./report.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ReportApp />
  </StrictMode>,
);
