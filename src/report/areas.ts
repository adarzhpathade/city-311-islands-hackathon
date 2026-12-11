import {AGENCY_NAMES} from "../contract";
import {formatProblemLabel} from "../citizen/catalog";
import {TOP_PROBLEMS} from "./topProblems";

/** One QR code = one area. The neighbourhood is only a label for the location;
 *  the problem list comes from the borough, because the sample file has no neighbourhoods. */
export interface Area {
  slug: string;
  name: string;
  borough: string;
  boroughLabel: string;
  accent: string;
}

export const AREAS: Area[] = [
  {slug: "jackson-heights", name: "Jackson Heights", borough: "QUEENS", boroughLabel: "Queens", accent: "var(--boro-queens)"},
  {slug: "park-slope", name: "Park Slope", borough: "BROOKLYN", boroughLabel: "Brooklyn", accent: "var(--boro-brooklyn)"},
  {slug: "harlem", name: "Harlem", borough: "MANHATTAN", boroughLabel: "Manhattan", accent: "var(--boro-manhattan)"},
  {slug: "fordham", name: "Fordham", borough: "BRONX", boroughLabel: "Bronx", accent: "var(--boro-bronx)"},
  {slug: "st-george", name: "St. George", borough: "STATEN ISLAND", boroughLabel: "Staten Island", accent: "var(--boro-staten)"},
];

export function areaFromSlug(slug: string | null | undefined): Area | null {
  if (!slug) return null;
  const key = slug.trim().toLowerCase();
  return AREAS.find(a => a.slug === key) ?? null;
}

export interface ProblemTile {
  type: string;
  label: string;
  agency: string;
  agencyName: string;
  count: number;
  share: number;
}

const SHORT_LABELS: Record<string, string> = {
  "Noise - Residential": "Noise from a home",
  "Noise - Street/Sidewalk": "Noise on the street",
  "Noise - Commercial": "Noise from a shop or bar",
  "UNSANITARY CONDITION": "Unsanitary building",
  "Homeless Person Assistance": "Someone needs shelter help",
  "Street Light Condition": "Street light out",
  "Missed Collection": "Trash not collected",
};

export function tilesFor(area: Area): ProblemTile[] {
  const list = TOP_PROBLEMS[area.borough] ?? [];
  const max = Math.max(1, ...list.map(p => p.count));
  return list.map(p => ({
    type: p.raw,
    label: SHORT_LABELS[p.raw] ?? formatProblemLabel(p.raw),
    agency: p.agency,
    agencyName: AGENCY_NAMES[p.agency] ?? p.agency,
    count: p.count,
    share: p.count / max,
  }));
}
