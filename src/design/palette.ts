// Shared Gouache-on-Paper color palette & health-scale helpers for 2D charts and 3D islands.
// Matches docs/design/system.md and src/design/tokens.css.

export const GOUACHE = {
  paper: "#ffffff",
  card: "#fbf8f2",
  ink: "#2b2a27",
  inkMuted: "#5d5a54",
  umber: "#4a3528",
  clay: "#d9623b",
  rust: "#a8411f",
  moss: "#4f6a33",
  gold: "#f3b62a",
  alarm: "#a3261b",

  // 3D Island terrain & plot beds
  meadow: "#bdd394",
  meadowRich: "#9fcf62",
  cutEarth: "#e2d8c8",
  gravelPath: "#f2deac",
  cobble: "#ddd6cb",
  plank: "#dca865",
  plankLine: "#8a5a2e",
  bedSoil: "#6b4630",
  shadowTint: "#b3b5e0",
} as const;

export const BOROUGH_COLORS: Record<string, string> = {
  BRONX: "#d9623b",
  BROOKLYN: "#2f6fbe",
  MANHATTAN: "#e0a020",
  QUEENS: "#2aa585",
  "STATEN ISLAND": "#4f6a33",
};

export interface HealthTier {
  label: string;
  fill: string;
  trim: string;
}

export const HEALTH_TIERS: readonly HealthTier[] = [
  {label: "Escalate first", fill: "#c44536", trim: "#6b4630"}, // 0.00 - 0.19
  {label: "Backlogged", fill: "#d9623b", trim: "#a8411f"},     // 0.20 - 0.39
  {label: "Aging", fill: "#e0a020", trim: "#b87d14"},          // 0.40 - 0.64
  {label: "Steady", fill: "#86b04e", trim: "#4f6a33"},         // 0.65 - 0.84
  {label: "Caught up", fill: "#6cb350", trim: "#3f7f45"},      // 0.85 - 1.00
];

/** Maps a 0..1 cell health score (1 = nothing open) to its gouache visual tier. */
export function healthTier(health: number): HealthTier {
  if (health >= 0.85) return HEALTH_TIERS[4];
  if (health >= 0.65) return HEALTH_TIERS[3];
  if (health >= 0.4) return HEALTH_TIERS[2];
  if (health >= 0.2) return HEALTH_TIERS[1];
  return HEALTH_TIERS[0];
}
