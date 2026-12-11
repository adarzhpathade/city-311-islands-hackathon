// Checks AI wording before it is shown: no banned words, and every number must appear in the facts.

const BANNED = /\b(unresolved|ignored|ignoring|neglect(?:ed|ing)?|failing|failed to)\b/i;

export interface TextCheck {
  bannedWord: string | null;
  /** Numbers in the text that are not in the facts (after removing thousands separators). */
  unknownNumbers: string[];
}

function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(n => n.replace(/,/g, ""));
}

export function knownNumbers(facts: unknown): Set<string> {
  const known = new Set<string>();
  const walk = (value: unknown) => {
    if (typeof value === "number") {
      known.add(String(value));
      known.add(String(Math.round(value)));
      known.add(value.toFixed(1));
    } else if (typeof value === "string") {
      for (const n of numbersIn(value)) known.add(n);
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(facts);
  return known;
}

/** Small numbers (list counts like "2 reasons", "30 days") are allowed; everything else must be in the facts. */
export function checkText(text: string, facts: unknown, allowBelow = 31): TextCheck {
  const known = knownNumbers(facts);
  const banned = text.match(BANNED);
  const unknownNumbers = numbersIn(text).filter(n => !known.has(n) && !(Number(n) < allowBelow && Number.isInteger(Number(n))));
  return {bannedWord: banned ? banned[0] : null, unknownNumbers: [...new Set(unknownNumbers)]};
}

export function textIsSafe(text: string, facts: unknown): boolean {
  const check = checkText(text, facts);
  return check.bannedWord === null && check.unknownNumbers.length === 0;
}
