import {AGENCY_NAMES, type Request} from "../contract";

export const COMPLAINT_GROUPS = [
  "Trees & parks",
  "Noise",
  "Streets & parking",
  "Building & heat",
  "Sanitation",
  "Other",
] as const;

export type ComplaintGroupName = (typeof COMPLAINT_GROUPS)[number];

export interface ComplaintCatalogItem {
  rawProblem: string;
  label: string;
  agency: string;
  agencyName: string;
  group: ComplaintGroupName;
  count: number;
}

export interface ComplaintCatalogGroup {
  name: ComplaintGroupName;
  items: ComplaintCatalogItem[];
}

export function formatProblemLabel(rawProblem: string): string {
  const trimmed = rawProblem.trim();
  if (!trimmed) return "";

  const lettersOnly = trimmed.replace(/[^A-Za-z]/g, "");
  const isAllCaps = lettersOnly.length > 0 && lettersOnly === lettersOnly.toUpperCase();
  if (!isAllCaps) {
    return trimmed.replace(/\//g, " / ").replace(/\s+/g, " ");
  }

  const lowerWords = new Set(["of", "or", "in", "on", "at", "to", "for", "and"]);
  return trimmed
    .toLowerCase()
    .replace(/\//g, " / ")
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word, index) => {
      if (word === "/") return "/";
      if (index > 0 && lowerWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function classifyComplaintGroup(problem: string, agency: string): ComplaintGroupName {
  if (/\bnoise\b/i.test(problem)) return "Noise";
  if (agency === "DPR" || /\b(tree|park|stump|wood pile)\b/i.test(problem)) {
    return "Trees & parks";
  }
  if (agency === "HPD" || agency === "DOB") return "Building & heat";
  if (
    agency === "DSNY" ||
    /\b(rodent|dirty|missed collection|dumping|litter|disposal|dumpster|dead animal|graffiti|street sweeping|sewage|pigeon|standing water|mosquitoes)\b/i.test(
      problem,
    )
  ) {
    return "Sanitation";
  }
  if (
    agency === "DOT" ||
    /\b(parking|driveway|abandoned vehicle|traffic|street sign|highway|sidewalk|curb|bike|meter|bus stop|outdoor dining)\b/i.test(
      problem,
    )
  ) {
    return "Streets & parking";
  }
  return "Other";
}

export function buildComplaintCatalog(requests: Request[]): ComplaintCatalogGroup[] {
  const problemStats = new Map<
    string,
    {total: number; agencyCounts: Map<string, number>}
  >();

  for (const row of requests) {
    const problem = row.problem.trim();
    const agency = row.agency.trim().toUpperCase();
    if (!problem || !(agency in AGENCY_NAMES)) continue;

    let entry = problemStats.get(problem);
    if (!entry) {
      entry = {total: 0, agencyCounts: new Map()};
      problemStats.set(problem, entry);
    }
    entry.total += 1;
    entry.agencyCounts.set(agency, (entry.agencyCounts.get(agency) ?? 0) + 1);
  }

  const grouped = new Map<ComplaintGroupName, ComplaintCatalogItem[]>();
  for (const name of COMPLAINT_GROUPS) {
    grouped.set(name, []);
  }

  for (const [rawProblem, stats] of problemStats) {
    const primaryAgency = [...stats.agencyCounts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0];
    if (!primaryAgency) continue;

    const group = classifyComplaintGroup(rawProblem, primaryAgency);
    grouped.get(group)!.push({
      rawProblem,
      label: formatProblemLabel(rawProblem),
      agency: primaryAgency,
      agencyName: AGENCY_NAMES[primaryAgency] ?? primaryAgency,
      group,
      count: stats.total,
    });
  }

  return COMPLAINT_GROUPS.map(name => ({
    name,
    items: grouped
      .get(name)!
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  }));
}
