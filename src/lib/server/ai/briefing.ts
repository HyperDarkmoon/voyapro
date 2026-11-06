import "server-only";

import type { BriefingFacts } from "@/lib/briefing";
import { stripListMarker, tokeniseBriefing, validateRewrite } from "@/lib/briefing-tokens";

/**
 * Optional rewrite of the daily briefing by an external LLM.
 *
 * The briefing itself is computed locally; the model only rephrases it. Values
 * that identify a client or must not drift (names, references, dates, amounts)
 * are tokenised first — see `lib/briefing-tokens` — so the model never sees
 * personal data and its answer is rejected if any value changes.
 */

const REQUEST_TIMEOUT_MS = 12_000;

interface BriefingProvider {
  label: string;
  key: string;
  url: string;
  model: string;
  maxTokens: number;
  reasoningEffort?: "low";
}

export function briefingProvider(): BriefingProvider | null {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    return {
      label: "groq",
      key: groqKey,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: "openai/gpt-oss-20b",
      maxTokens: 1500,
      reasoningEffort: "low",
    };
  }
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    return {
      label: "openai",
      key: openAiKey,
      url: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4.1-mini",
      maxTokens: 400,
    };
  }
  return null;
}

const SYSTEM_PROMPT = [
  "Tu reformules un briefing déjà calculé pour une agence de voyages.",
  "Tu reçois un JSON {\"draft\":[5 actions]}.",
  "Réécris chaque action, dans le même ordre, en une phrase française plus fluide.",
  "Chaque ligne contient des jetons entre doubles crochets, par exemple [[C1]], [[R2]], [[D3]], [[N4]].",
  "Recopie ces jetons à l'identique : ne les traduis pas, ne les fusionnes pas, ne les supprimes pas et n'en inventes pas.",
  "N'ajoute aucun chiffre, aucune date et aucune réservation.",
  "Une préparation d'arrivée reste une préparation, une relance reste une relance, un encaissement reste un encaissement.",
  "N'écris jamais transfert ni virement.",
  "Réponds uniquement avec un objet JSON {\"lines\":[\"...\",\"...\",\"...\",\"...\",\"...\"]}.",
].join(" ");

export async function rewriteBriefing(lines: string[], facts: BriefingFacts): Promise<string[]> {
  const provider = briefingProvider();
  if (!provider) throw new Error("Aucun fournisseur de modèle configuré.");

  const { draft, restore } = tokeniseBriefing(lines, facts);

  const response = await fetch(provider.url, {
    method: "POST",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${provider.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: provider.model,
      temperature: 0.2,
      max_tokens: provider.maxTokens,
      ...(provider.reasoningEffort ? { reasoning_effort: provider.reasoningEffort } : {}),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify({ draft }) },
      ],
    }),
  });

  if (!response.ok) throw new Error(`${provider.label} a répondu ${response.status}.`);

  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("Le modèle n'a renvoyé aucune réponse.");

  const parsed = JSON.parse(content) as { lines?: unknown };
  if (!Array.isArray(parsed.lines)) throw new Error("Réponse du modèle invalide.");

  const rewritten = parsed.lines
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => stripListMarker(item))
    .filter((item) => item.length > 0);
  if (!validateRewrite(draft, rewritten)) throw new Error("Réponse du modèle trop éloignée du briefing.");

  return rewritten.map(restore);
}
