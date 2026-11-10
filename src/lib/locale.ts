import baseEnglish from "./locales/en.json";
import portalEnglish from "./locales/portals.en.json";
export type Language = "fr" | "en";
let language: Language = "fr";
const listeners = new Set<() => void>();
export const LANGUAGE_KEY = "voyapro.language";
const english: Record<string, string> = {
  ...(baseEnglish as Record<string, string>),
  ...(portalEnglish as Record<string, string>),
};
const patterns = Object.entries(english)
  .filter(([key]) => /\{\d+\}/.test(key))
  .sort(([a], [b]) => b.length - a.length)
  .map(([key, translation]) => ({
    expression: new RegExp(
      "^" +
        key
          .split(/\{\d+\}/)
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("([\\s\\S]*?)") +
        "$",
    ),
    translation,
    indices: [...key.matchAll(/\{(\d+)\}/g)].map((match) => Number(match[1])),
  }));
export const getLanguage = () => language;
export const getLocale = () => (language === "en" ? "en-GB" : "fr-FR");
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function setLanguage(next: Language) {
  language = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
  try {
    if (typeof localStorage !== "undefined")
      localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    /* In-memory language remains usable. */
  }
  listeners.forEach((listener) => listener());
}
/** Static catalog only: no customer text is sent to a translation service. */
export function t<T>(
  value: T,
  substitutions?: unknown[],
): T extends string ? string : T;
export function t(value: unknown, substitutions: unknown[] = []): unknown {
  if (typeof value !== "string") return value;
  const key = value.trim();
  let translated =
    language === "en" ? ((english as Record<string, string>)[key] ?? key) : key;
  if (language === "en" && translated === key && !substitutions.length) {
    for (const pattern of patterns) {
      const match = pattern.expression.exec(key);
      if (!match) continue;
      const values: string[] = [];
      pattern.indices.forEach((index, i) => {
        values[index] = match[i + 1];
      });
      translated = pattern.translation.replace(
        /\{(\d+)\}/g,
        (_, index) => values[Number(index)] ?? "",
      );
      break;
    }
  }
  const rendered = substitutions.length
    ? translated.replace(/\{(\d+)\}/g, (_, index) =>
        String(substitutions[Number(index)] ?? ""),
      )
    : translated;
  return (
    value.slice(0, value.length - value.trimStart().length) +
    rendered +
    value.slice(value.trimEnd().length)
  );
}
