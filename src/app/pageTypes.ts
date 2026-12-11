import type {Request, Summary} from "../contract";
import type {SkippedRow} from "../data/load";

/** Props every full page (Compare, Data Check, All Requests) gets from App. */
export interface PageProps {
  summary: Summary;
  requests: Request[];
  skipped: SkippedRow[];
  /** Show a short toast, e.g. for a feature that comes later. */
  onNotReady: (message: string) => void;
}
