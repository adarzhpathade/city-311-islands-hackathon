// The analyst AI helpers. Each task: what the browser may send, what Gemini is told,
// the JSON shape it must answer in, and a check of that answer before it leaves the server.
//
// The rules engine stays the source of every number. AI here only:
//   columns : suggests which file column is which field, when the header names are unfamiliar
//   values  : suggests spellings for borough / agency / status values the rules don't know
//   review  : gives a second opinion on the rule's "Look here first" pick, and picks checks to run
//   ask     : answers an analyst's question from the computed facts
//   handoff : drafts the handoff note wording from the computed facts
// The browser verifies every suggestion on the real rows before showing it.

import {z} from "zod";

export const FIELDS = ["id", "created", "closed", "agency", "problem", "borough", "status"] as const;
export const BOROUGHS = ["BRONX", "BROOKLYN", "MANHATTAN", "QUEENS", "STATEN ISLAND"] as const;
export const AGENCY_CODES = [
  "DCWP", "DEP", "DHS", "DOB", "DOE", "DOHMH", "DOT", "DPR", "DSNY", "EDC", "HPD", "NYPD", "OTI", "TLC",
] as const;
/** Checks the browser knows how to run on the rows. AI may only pick from this list. */
export const CHECK_KINDS = [
  "batch-close",
  "duplicate-ids",
  "empty-days",
  "after-as-of",
  "long-open",
  "one-borough-agency",
] as const;

export const SHARED_RULES = [
  "You help a city 311 analyst. You work only from the facts given in this message.",
  "Quote numbers exactly as they appear in the facts. Never estimate, round differently, or invent a number.",
  "If the facts don't show something, say the file doesn't show it.",
  'Say "requests with no closed date" or "still open". Never say unresolved, ignored, neglected or failing.',
  "Describe what the data shows. Never guess motives or causes.",
  "Call departments by their name (e.g. Parks, Taxi & Limousine), not their code (DPR, TLC).",
  "Plain, short English. No markdown headings.",
].join("\n");

const short = (max: number) => z.string().trim().min(1).max(max);
const facts = z.record(z.string(), z.unknown());

const columnsInput = z.object({
  headers: z.array(short(80)).min(1).max(60),
  /** Up to 3 sample values per header, same order as headers. */
  samples: z.array(z.array(z.string().max(80)).max(3)).max(60),
  missing: z.array(z.enum(FIELDS)).min(1),
});

const valuesInput = z.object({
  borough: z.array(short(60)).max(60).default([]),
  agency: z.array(short(80)).max(60).default([]),
  status: z.array(short(60)).max(40).default([]),
});

const reviewInput = z.object({facts});
const askInput = z.object({
  facts,
  question: short(500),
  history: z.array(z.object({role: z.enum(["user", "model"]), text: short(2000)})).max(6).default([]),
});
const handoffInput = z.object({facts});

export const AiRequestSchema = z.discriminatedUnion("task", [
  z.object({task: z.literal("columns"), input: columnsInput}),
  z.object({task: z.literal("values"), input: valuesInput}),
  z.object({task: z.literal("review"), input: reviewInput}),
  z.object({task: z.literal("ask"), input: askInput}),
  z.object({task: z.literal("handoff"), input: handoffInput}),
]);
export type AiRequest = z.infer<typeof AiRequestSchema>;
export type AiTask = AiRequest["task"];

// ---- Replies -------------------------------------------------------------------------------

export const ColumnsReply = z.object({
  mapping: z.array(z.object({field: z.enum(FIELDS), column: z.string()})),
});
export const ValuesReply = z.object({
  borough: z.array(z.object({from: z.string(), to: z.enum([...BOROUGHS, "NONE"])})).default([]),
  agency: z.array(z.object({from: z.string(), to: z.enum([...AGENCY_CODES, "KEEP"])})).default([]),
  status: z.array(z.object({from: z.string(), to: z.enum(["Closed", "Open"])})).default([]),
});
export const ReviewReply = z.object({
  secondOpinion: z.object({
    agrees: z.boolean(),
    /** Agency code of the department the AI would look at first. */
    pick: z.string(),
    reasons: z.array(z.string()).max(3),
  }),
  checks: z.array(z.object({
    kind: z.enum(CHECK_KINDS),
    agency: z.string().optional(),
    why: z.string(),
  })).max(5),
});
export const AskReply = z.object({
  answer: z.string(),
  notInFile: z.boolean(),
});
export const HandoffReply = z.object({
  summary: z.string(),
  points: z.array(z.string()).max(6),
  next: z.array(z.string()).max(4),
});

// JSON Schemas sent to Gemini (kept by hand: small, and Gemini accepts a subset of JSON Schema).
const str = {type: "string"};
const arr = (items: unknown, maxItems?: number) => ({type: "array", items, ...(maxItems ? {maxItems} : {})});
const obj = (properties: Record<string, unknown>) => ({type: "object", properties, required: Object.keys(properties)});
const pairs = (to: readonly string[]) => arr(obj({from: str, to: {type: "string", enum: [...to]}}));

const SCHEMAS: Record<AiTask, Record<string, unknown>> = {
  columns: obj({mapping: arr(obj({field: {type: "string", enum: [...FIELDS]}, column: str}))}),
  values: obj({
    borough: pairs([...BOROUGHS, "NONE"]),
    agency: pairs([...AGENCY_CODES, "KEEP"]),
    status: pairs(["Closed", "Open"]),
  }),
  review: obj({
    secondOpinion: obj({agrees: {type: "boolean"}, pick: str, reasons: arr(str, 3)}),
    checks: arr({
      type: "object",
      properties: {kind: {type: "string", enum: [...CHECK_KINDS]}, agency: str, why: str},
      required: ["kind", "why"],
    }, 5),
  }),
  ask: obj({answer: str, notInFile: {type: "boolean"}}),
  handoff: obj({summary: str, points: arr(str, 6), next: arr(str, 4)}),
};

const REPLIES = {
  columns: ColumnsReply,
  values: ValuesReply,
  review: ReviewReply,
  ask: AskReply,
  handoff: HandoffReply,
} as const;

function factsBlock(value: unknown): string {
  return "FACTS (computed by the rules engine from the file; the only source you may use):\n" + JSON.stringify(value);
}

export function buildPrompt(request: AiRequest): {system: string; prompt: string; schema: Record<string, unknown>; maxOutputTokens: number} {
  const schema = SCHEMAS[request.task];
  switch (request.task) {
    case "columns": {
      const {headers, samples, missing} = request.input;
      const lines = headers.map((header, i) => `- "${header}": ${(samples[i] ?? []).map(v => JSON.stringify(v)).join(", ")}`);
      return {
        system: "You match CSV columns to fields of a NYC 311 service request. Use only header names exactly as given. Leave a field out if no column fits. Never use one column twice.",
        prompt: [
          "Fields: id (unique request key), created (date opened), closed (date closed, may be blank),",
          "agency (department code or name), problem (complaint type), borough (NYC borough), status (Open/Closed etc.).",
          `Fields our rules could not find: ${missing.join(", ")}.`,
          "Headers with up to 3 sample values:",
          ...lines,
        ].join("\n"),
        schema,
        maxOutputTokens: 1024,
      };
    }
    case "values": {
      const {borough, agency, status} = request.input;
      return {
        system: "You match messy NYC 311 values to standard ones. Only map a value when you are confident; otherwise map borough to NONE, agency to KEEP. Never map a value that clearly names a different place or department.",
        prompt: [
          `Standard boroughs: ${BOROUGHS.join(", ")}.`,
          `Standard agency codes: ${AGENCY_CODES.join(", ")} (e.g. DPR = Parks, HPD = Housing, DSNY = Sanitation, TLC = Taxi & Limousine).`,
          "Status: map to Closed when the value means the request is finished, Open otherwise.",
          `Unknown borough values: ${JSON.stringify(borough)}`,
          `Unknown agency values: ${JSON.stringify(agency)}`,
          `Unknown status values: ${JSON.stringify(status)}`,
        ].join("\n"),
        schema,
        maxOutputTokens: 2048,
      };
    }
    case "review":
      return {
        system: SHARED_RULES,
        prompt: [
          "The rules engine picked one department to look at first. Its rule: most requests with no closed date;",
          "share of requests still open only counts for departments with at least 30 requests.",
          "1) Give a second opinion: do you agree with the pick? If not, which department code would you look at first and why?",
          "   Give at most 2 short reasons, each quoting numbers from the facts.",
          "2) Pick up to 4 checks worth running on the rows, from this list only:",
          "   batch-close (many requests closed at the same second by one department), duplicate-ids,",
          "   empty-days (days in the range with no requests), after-as-of (dates after the as-of day),",
          "   long-open (requests open more than 30 days, for one department), one-borough-agency (a department whose requests are almost all in one borough).",
          "   Set agency to a department code when the check is about one department. One short reason each.",
          factsBlock(request.input.facts),
        ].join("\n"),
        schema,
        maxOutputTokens: 1536,
      };
    case "ask": {
      const {question, history} = request.input;
      return {
        system: SHARED_RULES + "\n" + [
          "The analyst types fast and casually: typos, short forms, and Hindi or Hinglish words (e.g. dhyan = attention, kaunsa = which, kyun = why, sabse zyada = the most). Work out what they mean and answer that.",
          "Read vague words generously: parts, fields, areas, places, things, teams or desks usually mean departments, boroughs, or department-in-borough pairs.",
          "Questions like what next, where to focus, what needs attention, top 5: answer with the departments (or department-in-borough pairs) that have the most requests with no closed date, in that order, with their numbers, after the current pick.",
          "Answer in English unless the analyst writes a whole question in Hindi; then answer in simple Hinglish.",
          "Keep it short: at most 4 sentences, or a numbered list of at most 5 lines with one number each.",
          "Set notInFile to true only when the facts truly can't answer (causes, addresses, people, the future, anything outside the computed numbers). If the question is unclear, give the most likely useful answer and say in one short clause what you took it to mean.",
          "Never say the ranking should change; you may point out what else to look at.",
        ].join("\n"),
        prompt: [
          factsBlock(request.input.facts),
          ...history.map(turn => `${turn.role === "user" ? "Analyst" : "You"}: ${turn.text}`),
          `Analyst: ${question}`,
        ].join("\n"),
        schema,
        maxOutputTokens: 1024,
      };
    }
    case "handoff":
      return {
        system: SHARED_RULES + "\nYou draft a short end-of-shift handoff note for the next analyst.",
        prompt: [
          "Write: a one-sentence summary; up to 5 points, each with its number from the facts;",
          "and up to 3 next steps an analyst could take (checks to run, rows to read), never claims about causes.",
          factsBlock(request.input.facts),
        ].join("\n"),
        schema,
        maxOutputTokens: 1536,
      };
  }
}

/** Checks Gemini's reply against the task's shape and against the input (e.g. columns must exist). */
export function checkReply(request: AiRequest, data: unknown): {ok: true; result: unknown} | {ok: false; detail: string} {
  const parsed = REPLIES[request.task].safeParse(data);
  if (!parsed.success) return {ok: false, detail: "reply did not match the expected shape"};
  if (request.task === "columns") {
    const reply = parsed.data as z.infer<typeof ColumnsReply>;
    const headers = new Set(request.input.headers);
    const usedColumns = new Set<string>();
    const usedFields = new Set<string>();
    const mapping = reply.mapping.filter(pair => {
      if (!headers.has(pair.column) || usedColumns.has(pair.column) || usedFields.has(pair.field)) return false;
      usedColumns.add(pair.column);
      usedFields.add(pair.field);
      return true;
    });
    return {ok: true, result: {mapping}};
  }
  if (request.task === "values") {
    const reply = parsed.data as z.infer<typeof ValuesReply>;
    const keep = <T extends {from: string}>(list: T[], asked: string[]) => {
      const allowed = new Set(asked);
      return list.filter(pair => allowed.has(pair.from));
    };
    return {
      ok: true,
      result: {
        borough: keep(reply.borough, request.input.borough).filter(pair => pair.to !== "NONE"),
        agency: keep(reply.agency, request.input.agency).filter(pair => pair.to !== "KEEP"),
        status: keep(reply.status, request.input.status),
      },
    };
  }
  return {ok: true, result: parsed.data};
}
