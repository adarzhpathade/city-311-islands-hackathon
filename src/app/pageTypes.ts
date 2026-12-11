import type {Request, Summary} from "../contract";
import type {SkippedRow} from "../data/load";

/** Props every full page (Compare, Data Check, All Requests) gets from App. */
export interface PageProps {
  summary: Summary;
  requests: Request[];
  skipped: SkippedRow[];
  /** Toggle whether a trust issue kind is included in numbers (A-4.7). */
  onToggleIssue?: (kind: string, included: boolean) => void;
  /** Show a short toast, e.g. for a feature that comes later. */
  onNotReady: (message: string) => void;
}
