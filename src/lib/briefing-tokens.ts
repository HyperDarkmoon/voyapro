import type { BriefingFacts } from "./briefing";

/**
 * Privacy filter for the optional briefing rewrite.
 *
 * Client names, booking references, dates and amounts are replaced by opaque
 * `[[C1]]` / `[[R2]]` / `[[D3]]` / `[[N4]]` tokens before the text leaves the
 * server. The model answer is accepted only if every line carries back exactly
 * the same tokens and digits: it can rephrase, not invent or drop a value.
 */

export interface TokenisedBriefing {
  draft: string[];
  restore: (line: string) => string;
}

const TOKEN_PATTERN = /\[\[([CRDN])(\d+)\]\]/g;
const DIGITS = /\d+/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function clientNames(facts: BriefingFacts): string[] {
  const names = new Set<string>();
  for (const list of [facts.arrivals, facts.departures, facts.pendingOptions, facts.unpaidSoon]) {
    for (const stay of list) {
      if (stay.client.trim()) names.add(stay.client.trim());
    }
  }
  return [...names].sort((a, b) => b.length - a.length);
}

/** Replaces names, references, dates and amounts with opaque tokens. */
export function tokeniseBriefing(lines: string[], facts: BriefingFacts): TokenisedBriefing {
  const originals = new Map<string, string>();
  const tokens = new Map<string, string>();
  const counters: Record<"C" | "R" | "D" | "N", number> = { C: 0, R: 0, D: 0, N: 0 };

  function token(kind: "C" | "R" | "D" | "N", value: string): string {
    const known = tokens.get(value);
    if (known) return known;
    counters[kind] += 1;
    const created = `[[${kind}${counters[kind]}]]`;
    tokens.set(value, created);
    originals.set(created, value);
    return created;
  }

  const names = clientNames(facts);
  const pattern = new RegExp(
    [
      names.length > 0 ? `(?<client>${names.map(escapeRegExp).join("|")})` : null,
      "(?<ref>VPY-\\d{4}-\\d+)",
      "(?<date>\\d{1,2}\\s+[a-zà-ÿ]+\\.?\\s+\\d{4})",
      "(?<number>\\d+(?:[\\u00a0\\u202f ]\\d{3})*(?:[.,]\\d+)?)",
    ]
      .filter(Boolean)
      .join("|"),
    "gi",
  );

  function tokeniseLine(line: string): string {
    return line.replace(pattern, (...args: unknown[]) => {
      const match = String(args[0]);
      const groups = args[args.length - 1] as Record<string, string | undefined>;
      if (groups.client) return token("C", match);
      if (groups.ref) return token("R", match);
      if (groups.date) return token("D", match);
      return token("N", match);
    });
  }

  return {
    draft: lines.map(tokeniseLine),
    restore: (line) => line.replace(TOKEN_PATTERN, (match) => originals.get(match) ?? match),
  };
}

function multiset(values: string[]): string {
  return [...values].sort().join("|");
}

/** Removes a leading list marker ("1.", "-", "•") the model may add on its own. */
export function stripListMarker(line: string): string {
  return line.replace(/^\s*(?:[-•*]|\d{1,2}[.)])\s+/, "").trim();
}

function digitsOutsideTokens(line: string): string[] {
  return line.replace(TOKEN_PATTERN, " ").match(DIGITS) ?? [];
}

export function validateRewrite(draft: string[], lines: string[]): boolean {
  if (lines.length !== draft.length) return false;
  return draft.every((item, index) => {
    const line = lines[index];
    if (!line) return false;
    if (multiset(item.match(TOKEN_PATTERN) ?? []) !== multiset(line.match(TOKEN_PATTERN) ?? [])) return false;
    if (multiset(digitsOutsideTokens(item)) !== multiset(digitsOutsideTokens(line))) return false;
    return !/\b(transfert|virement)\b/i.test(line);
  });
}
