// Data-quality checks (owner: Khushi). Detects every TrustKind in src/contract.ts
// with request IDs and the default include/exclude flags from docs/DECISIONS.md (D-19).
import {closeTimeIssues, noBoroughIds, statusDateMismatchIds} from "../counts.js";
import type {Request, TrustIssue} from "./contract";
import type {SkippedRow} from "./data/load";

/** Detect all data-quality issues in a parsed set of requests and skipped CSV rows. */
export function detectTrustIssues(
  requests: Request[],
  skipped: SkippedRow[] = [],
): TrustIssue[] {
  const {closedBeforeCreated, closedSameSecond} = closeTimeIssues(requests);
  const mismatches = statusDateMismatchIds(requests);
  const missingBoroughs = noBoroughIds(requests);

  return [
    {
      kind: "closed-before-created",
      label: "Closed before it was created",
      count: closedBeforeCreated.length,
      requestIds: closedBeforeCreated,
      excluded: true,
    },
    {
      kind: "closed-same-second",
      label: "Closed in the same second it was created",
      count: closedSameSecond.length,
      requestIds: closedSameSecond,
      excluded: true,
    },
    {
      kind: "status-date-mismatch",
      label: "Status and closed date disagree",
      count: mismatches.length,
      requestIds: mismatches,
      excluded: false,
    },
    {
      kind: "no-borough",
      label: "No borough given",
      count: missingBoroughs.length,
      requestIds: missingBoroughs,
      excluded: false,
    },
    {
      kind: "skipped-row",
      label: "Malformed rows skipped",
      count: skipped.length,
      requestIds: skipped.map(item => `Line ${item.line}: ${item.reason}`),
      excluded: true,
    },
  ];
}
