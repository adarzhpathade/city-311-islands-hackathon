// Checks the AI's review reply on the screen side before anything is shown.
// The rule's pick stays the headline; this only decides what the AI second opinion line may say.

import {AGENCY_NAMES, type Summary} from "../contract";
import {textIsSafe} from "./verify";

export interface ReviewReply {
  secondOpinion: {agrees: boolean; pick: string; reasons: string[]};
  checks: {kind: string; agency?: string; why: string}[];
}

export interface SecondOpinionView {
  /** True when the AI's pick is the rule's pick. */
  agrees: boolean;
  pickCode: string;
  pickName: string;
  /** Only reasons that passed the wording and number check. */
  reasons: string[];
}

/**
 * Returns what the second opinion line may show, or null when nothing should be shown.
 * - the pick must be a department in this file
 * - the agrees flag must match the pick
 * - a reason is kept only if it has no banned word and no number that isn't in the facts
 * - when the pick differs, at least one reason must survive
 */
export function verifySecondOpinion(reply: ReviewReply, summary: Summary, facts: unknown): SecondOpinionView | null {
  const look = summary.lookFirst;
  if (!look) return null;
  const pick = reply.secondOpinion.pick.trim();
  const department = summary.agencies.find(a => a.code === pick);
  if (!department) return null;
  const differs = department.code !== look.agency;
  if (reply.secondOpinion.agrees === differs) return null;
  const reasons = reply.secondOpinion.reasons
    .map(text => text.trim())
    .filter(text => text.length > 0 && textIsSafe(text, facts))
    .slice(0, 2);
  if (differs && reasons.length === 0) return null;
  return {
    agrees: !differs,
    pickCode: department.code,
    pickName: AGENCY_NAMES[department.code] ?? department.name,
    reasons,
  };
}
