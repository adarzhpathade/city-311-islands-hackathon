export type CitizenRoute =
  | {kind: "home"}
  | {kind: "report"; prefillBorough?: string}
  | {kind: "done"; ref: string}
  | {kind: "track"; initialQuery?: string}
  | {kind: "mine"}
  | {kind: "borough"; borough: string};

const SLUG_TO_BOROUGH: Record<string, string> = {
  bronx: "BRONX",
  brooklyn: "BROOKLYN",
  manhattan: "MANHATTAN",
  queens: "QUEENS",
  "staten-island": "STATEN ISLAND",
  "staten island": "STATEN ISLAND",
  staten: "STATEN ISLAND",
};

const BOROUGH_TO_SLUG: Record<string, string> = {
  BRONX: "bronx",
  BROOKLYN: "brooklyn",
  MANHATTAN: "manhattan",
  QUEENS: "queens",
  "STATEN ISLAND": "staten-island",
};

export function boroughToSlug(borough: string): string {
  const key = borough.trim().toUpperCase();
  return BOROUGH_TO_SLUG[key] ?? encodeURIComponent(key.toLowerCase().replace(/\s+/g, "-"));
}

export function slugToBorough(slug: string): string | null {
  const cleaned = decodeURIComponent(slug).trim().toLowerCase();
  return SLUG_TO_BOROUGH[cleaned] ?? null;
}

export function parseCitizenHash(rawHash: string): CitizenRoute {
  const stripped = rawHash.replace(/^#/, "");
  const [rawPath = "", rawQuery = ""] = stripped.split("?");
  const path = rawPath.replace(/^\/+|\/+$/g, "");
  const params = new URLSearchParams(rawQuery);

  if (!path) {
    return {kind: "home"};
  }

  const segments = path.split("/").filter(Boolean);
  const head = segments[0]?.toLowerCase() ?? "";

  if (head === "report") {
    const boroughParam = params.get("borough");
    const prefill = boroughParam ? slugToBorough(boroughParam) ?? undefined : undefined;
    return {kind: "report", prefillBorough: prefill};
  }

  if (head === "done" && segments[1]) {
    return {kind: "done", ref: decodeURIComponent(segments[1]).trim().toUpperCase()};
  }

  if (head === "track") {
    const q = params.get("q")?.trim();
    const extra = segments[1] ? decodeURIComponent(segments[1]).trim() : undefined;
    return {kind: "track", initialQuery: q || extra || undefined};
  }

  if (head === "mine") {
    return {kind: "mine"};
  }

  if (head === "borough") {
    const resolved = segments[1] ? slugToBorough(segments[1]) : null;
    return {kind: "borough", borough: resolved ?? "QUEENS"};
  }

  return {kind: "home"};
}

export function buildCitizenHash(route: CitizenRoute): string {
  switch (route.kind) {
    case "home":
      return "#/";
    case "report": {
      if (route.prefillBorough) {
        return `#/report?borough=${encodeURIComponent(boroughToSlug(route.prefillBorough))}`;
      }
      return "#/report";
    }
    case "done":
      return `#/done/${encodeURIComponent(route.ref.trim().toUpperCase())}`;
    case "track":
      return route.initialQuery
        ? `#/track?q=${encodeURIComponent(route.initialQuery.trim())}`
        : "#/track";
    case "mine":
      return "#/mine";
    case "borough":
      return `#/borough/${boroughToSlug(route.borough)}`;
  }
}
