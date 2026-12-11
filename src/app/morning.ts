// Builds what the Morning Review panels show from a Summary plus the parsed rows.
// Pure functions only, so they can be tested without a browser.
import {MIN_TOTAL_FOR_SHARE, type Agency, type Request, type Summary} from "../contract";
import {openAgeDays} from "../analysis";

/** Re-exported from the shared contract (D-20) so pages can keep importing it from here. */
export {MIN_TOTAL_FOR_SHARE};

export interface Count {
  label: string;
  count: number;
}

export interface MorningView {
  agencyCode: string;
  agencyName: string;
  open: number;
  total: number;
  openShare: number;
  minAgeDays: number | null;
  maxAgeDays: number | null;
  topProblems: Count[];
  topBorough: Count | null;
  runnerUp: Agency | null;
  highestShare: Agency | null;
  nextInLine: Agency[];
  requestIds: string[];
}

function tally(values: string[]): Count[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({label, count}))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function buildMorningView(summary: Summary, requests: Request[]): MorningView | null {
  const look = summary.lookFirst;
  if (!look) return null;
  const agency = summary.agencies.find(a => a.code === look.agency);
  if (!agency) return null;

  const ids = new Set(look.requestIds);
  const rows = requests.filter(r => ids.has(r.id));
  const ages = rows
    .map(r => openAgeDays(r.createdStamp, summary.source.asOf))
    .filter((age): age is number => age !== null);

  const others = summary.agencies.filter(a => a.code !== agency.code && a.open > 0);
  const byOpen = [...others].sort((a, b) => b.open - a.open);
  const byShare = others
    .filter(a => a.total >= MIN_TOTAL_FOR_SHARE)
    .sort((a, b) => b.openShare - a.openShare);
  const highestShare = byShare[0] && byShare[0].openShare > agency.openShare ? byShare[0] : null;

  return {
    agencyCode: agency.code,
    agencyName: agency.name,
    open: agency.open,
    total: agency.total,
    openShare: agency.openShare,
    minAgeDays: ages.length ? Math.min(...ages) : null,
    maxAgeDays: ages.length ? Math.max(...ages) : null,
    topProblems: tally(rows.map(r => r.problem)).slice(0, 2),
    topBorough: tally(rows.map(r => r.borough))[0] ?? null,
    runnerUp: byOpen[0] ?? null,
    highestShare,
    nextInLine: byOpen.slice(0, 3),
    requestIds: look.requestIds,
  };
}

/** Trust issues that actually found rows, for the Data Check badge. */
export function trustIssueCount(summary: Summary): number {
  return summary.trust.filter(t => t.count > 0).length;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-04" -> "4 Dec 2026" without time-zone surprises. */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "STATEN ISLAND" -> "Staten Island" */
export function titleCase(text: string): string {
  return text.toLowerCase().replace(/(^|[\s/-])(\w)/g, (_, gap: string, ch: string) => gap + ch.toUpperCase());
}

export type IntroPhase = "islands" | "story" | "ready";
export type PanelMode = "card" | "rail" | "folded";

export const SMALL_CARD_WIDTH = 360;
export const FULL_RAIL_WIDTH = 400;
export const PANEL_INSET_GAP = 24;
export const INTRO_FALLBACK_MS = 2200;
export const INTRO_READY_DELAY_MS = 300;

/** Space reserved on the right for the card or expanded rail so the islands frame around it. */
/** Width of every right-hand panel; mirrors CSS --side-w: clamp(360px, 26vw, 400px). */
export function sidePanelWidth(viewportW: number): number {
  return Math.round(Math.min(FULL_RAIL_WIDTH, Math.max(SMALL_CARD_WIDTH, viewportW * 0.26)));
}

export function computeRightInset(
  phase: IntroPhase,
  panel: PanelMode,
  viewportW: number = typeof window === "undefined" ? 1920 : window.innerWidth,
): number {
  if (phase === "islands" || panel === "folded") return 0;
  return sidePanelWidth(viewportW) + PANEL_INSET_GAP;
}

/** One plain-English sentence explaining why this agency stands first. */
export function primaryWhyLine(view: MorningView): string {
  if (view.runnerUp) {
    return `Most waiting in the file — next is ${view.runnerUp.name} with ${fmt.format(view.runnerUp.open)}.`;
  }
  if (view.topProblems.length > 0) {
    const first = view.topProblems[0];
    return `Most waiting in the file, led by ${first.label} (${fmt.format(first.count)}).`;
  }
  return "Most waiting in the file.";
}

export const fmt = new Intl.NumberFormat("en-US");
