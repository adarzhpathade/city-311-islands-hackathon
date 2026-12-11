// What the Ask panel may show for one AI answer, and the starter questions.
import {checkText} from "./verify";

export const QUESTION_MAX = 500;

export type AnswerView =
  | {state: "hidden"}
  | {state: "shown"; text: string; notInFile: boolean; numbersWarning: boolean};

/**
 * An answer with banned wording is hidden. An answer with numbers that aren't in the facts is shown
 * with a warning. An answer the facts can't cover is shown plainly.
 */
export function answerView(answer: string, notInFile: boolean, facts: unknown): AnswerView {
  const text = answer.trim();
  if (!text) return {state: "hidden"};
  const check = checkText(text, facts);
  if (check.bannedWord) return {state: "hidden"};
  return {state: "shown", text, notInFile, numbersWarning: check.unknownNumbers.length > 0};
}

export function starterQuestions(pickName: string | null): string[] {
  return [
    pickName ? `Why is ${pickName} first?` : "Why is this department first?",
    "Compare the boroughs fairly",
    "What should I check before escalating?",
  ];
}
