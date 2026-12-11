// The handoff note. The rule note is built here from the summary and the rows, so it always works.
// The AI draft is checked line by line before it is shown.
import {MIN_TOTAL_FOR_SHARE, type Request, type Summary} from "../contract";
import {textIsSafe} from "../ai/verify";
import {fmt, formatDay, titleCase} from "./morning";

export interface NoteSection {
  heading: string;
  lines: string[];
}

export interface HandoffNote {
  title: string;
  sections: NoteSection[];
}

export const NEXT_ROWS = 10;

const pct = (share: number) => `${Math.round(share * 100)}%`;

function oldestOpenIds(requests: Request[], agency: string): string[] {
  return requests
    .filter(r => r.agency === agency && r.closed.trim() === "")
    .sort((a, b) => (a.createdStamp ?? Infinity) - (b.createdStamp ?? Infinity) || a.id.localeCompare(b.id))
    .slice(0, NEXT_ROWS)
    .map(r => r.id);
}

export function buildHandoffNote(summary: Summary, requests: Request[]): HandoffNote {
  const {source} = summary;
  const asOf = formatDay(source.asOf);
  const first = source.days[0];
  const last = source.days[source.days.length - 1];
  const look = summary.lookFirst;
  const pick = look ? summary.agencies.find(a => a.code === look.agency) : undefined;

  const file: string[] = [
    `${source.name}: ${fmt.format(source.rowsRead)} rows read${source.rowsSkipped > 0 ? `, ${fmt.format(source.rowsSkipped)} skipped` : ""}.`,
    first && last
      ? `As of ${asOf}. Requests cover ${formatDay(first)} to ${formatDay(last)} (${fmt.format(source.days.length)} ${source.days.length === 1 ? "day" : "days"}).`
      : `As of ${asOf}. The file has no dated requests.`,
  ];

  const lookLines: string[] = [];
  if (pick) {
    lookLines.push(
      `${pick.name} (${pick.code}): ${fmt.format(pick.open)} requests with no closed date, ${pct(pick.openShare)} of ${fmt.format(pick.total)} requests.`,
    );
    lookLines.push(`Rule: most requests with no closed date first. Share still open counts only from ${MIN_TOTAL_FOR_SHARE} requests.`);
  } else {
    lookLines.push("No department stands out: none has requests with no closed date in this file.");
  }

  const top = summary.agencies.filter(a => a.open > 0).slice(0, 3);
  const topLines = top.length
    ? top.map((a, i) => `${i + 1}. ${a.name}: ${fmt.format(a.open)} with no closed date, of ${fmt.format(a.total)}.`)
    : ["No department has requests with no closed date."];

  const withRate = summary.boroughs.filter(b => b.per100k !== null);
  const leader = withRate.length ? withRate.reduce((best, b) => ((b.per100k ?? 0) > (best.per100k ?? 0) ? b : best)) : null;
  const boroughLines = leader
    ? [`Highest per 100k people: ${titleCase(leader.name)}, ${(leader.per100k ?? 0).toFixed(1)} requests per 100k people (all requests, 2020 Census population).`]
    : ["No borough has a per 100k figure in this file."];

  const left = summary.trust.filter(t => t.excluded && t.count > 0);
  const leftLines = left.length
    ? left.map(t => `${t.label}: ${fmt.format(t.count)} rows left out of the numbers.`)
    : ["Nothing is left out of the numbers. Every Data Check issue is counted."];

  const limitLines = summary.limits.length ? summary.limits : ["No extra limits were reported for this file."];

  const nextLines: string[] = [];
  if (pick) {
    const ids = oldestOpenIds(requests, pick.code);
    if (ids.length > 0) {
      nextLines.push(`Read the oldest ${fmt.format(ids.length)} requests with no closed date for ${pick.name}. Oldest IDs: ${ids.join(", ")}.`);
    }
  }
  nextLines.push("Run the Things to check list before escalating. Only checks that hold on the rows are listed.");
  nextLines.push("After the next file, compare the as-of day and the top department. Both can move.");

  return {
    title: `Handoff · ${asOf} · ${source.name}`,
    sections: [
      {heading: "File", lines: file},
      {heading: "Look here first", lines: lookLines},
      {heading: "Top 3 by requests with no closed date", lines: topLines},
      {heading: "Per 100k people", lines: boroughLines},
      {heading: "Data Check left out", lines: leftLines},
      {heading: "Limits", lines: limitLines},
      {heading: "What we'd do next", lines: nextLines},
    ],
  };
}

/** Plain text for the Copy button. */
export function noteToText(note: HandoffNote): string {
  const body = note.sections.flatMap(section => [section.heading, ...section.lines.map(line => `- ${line}`), ""]);
  return [note.title, "", ...body].join("\n").trimEnd() + "\n";
}

export interface AiHandoffDraft {
  summary: string | null;
  points: string[];
  next: string[];
}

/** Drops any AI line that has a banned word or a number not in the facts. */
export function verifyAiHandoff(reply: {summary: string; points: string[]; next: string[]}, facts: unknown): AiHandoffDraft {
  const keep = (lines: string[]) => lines.map(line => line.trim()).filter(line => line.length > 0 && textIsSafe(line, facts));
  const summary = reply.summary.trim();
  return {
    summary: summary && textIsSafe(summary, facts) ? summary : null,
    points: keep(reply.points),
    next: keep(reply.next),
  };
}

export function aiDraftToText(draft: AiHandoffDraft): string {
  const lines = [
    ...(draft.summary ? [draft.summary] : []),
    ...draft.points.map(p => `- ${p}`),
    ...(draft.next.length ? ["Next:", ...draft.next.map(n => `- ${n}`)] : []),
  ];
  return lines.join("\n") + "\n";
}

