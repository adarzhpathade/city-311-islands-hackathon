// OWNER: island worker 2 (A-6.6). Shows the hover card for the lot under the pointer.
import type {Request, Summary} from "../contract";
import type {LotHover} from "./islandTypes";

export interface LotHoverCardProps {
  hover: LotHover | null;
  summary: Summary;
  requests: Request[];
}

export function LotHoverCard(_props: LotHoverCardProps) {
  return null;
}
