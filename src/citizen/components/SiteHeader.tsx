import type {CitizenRoute} from "../router";
import {boroughToSlug} from "../router";

interface Props {
  route: CitizenRoute;
  savedCount: number;
  activeBorough?: string;
}

export function SiteHeader({route, savedCount, activeBorough = "QUEENS"}: Props) {
  const boroughHref = `#/borough/${boroughToSlug(activeBorough)}`;

  return (
    <header className="c-header">
      <div className="c-header-inner">
        <a href="#/" className="c-brand">
          <span className="c-brand-title">City 311 Islands</span>
          <span className="c-brand-sub">Report it. Track it.</span>
        </a>

        <nav className="c-nav" aria-label="Citizen navigation">
          <a
            href="#/report"
            className="c-nav-link"
            aria-current={route.kind === "report" || route.kind === "done" ? "page" : undefined}
          >
            Report
          </a>
          <a
            href="#/track"
            className="c-nav-link"
            aria-current={route.kind === "track" ? "page" : undefined}
          >
            Track
          </a>
          <a
            href="#/mine"
            className="c-nav-link"
            aria-current={route.kind === "mine" ? "page" : undefined}
          >
            My complaints
            {savedCount > 0 && <span className="c-nav-badge">{savedCount}</span>}
          </a>
          <a
            href={boroughHref}
            className="c-nav-link"
            aria-current={route.kind === "borough" ? "page" : undefined}
          >
            My borough
          </a>
        </nav>

        <span className="c-emergency-pill">Not for emergencies · Call 911</span>
      </div>
    </header>
  );
}
