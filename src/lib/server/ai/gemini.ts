import "server-only";

/**
 * Gemini copilot, called through the REST `generateContent` endpoint.
 *
 * No SDK dependency: one fetch with an API key header. The model is
 * configurable because Google retires model ids regularly; the default is
 * overridable with `GEMINI_MODEL`.
 */

const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";
const REQUEST_TIMEOUT_MS = 12_000;
const DEFAULT_MODEL = "gemini-3.1-flash-lite";

export const DEFAULT_CHIPS = [
  "Chiffre d’affaires du mois",
  "Taux d’occupation",
  "Réservations à confirmer",
  "Factures impayées",
  "Prix conseillé",
];

export interface CopilotAnswer {
  model?: string;
  text: string;
  bullets: string[];
  chips: string[];
}

export function isGeminiEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

interface GeminiPart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

const SYSTEM_PROMPT = [
  "Tu es Voya, le copilote d’une agence de voyage en Tunisie.",
  "Réponds toujours en français, de façon concise, professionnelle et actionnable.",
  "Appuie-toi uniquement sur les agrégats fournis : n’invente aucun chiffre.",
  "Ne cite jamais de nom de client, d’email, de téléphone ni de référence de réservation.",
  "Les montants sont en dinars tunisiens (TND).",
  "Retourne un objet JSON avec :",
  "- text : 1 à 2 phrases de synthèse ;",
  "- bullets : 2 à 4 puces chiffrées et concrètes ;",
  "- chips : 2 à 3 questions de suivi courtes en français.",
].join("\n");

function stringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    )
    .map((item) => item.trim())
    .slice(0, max);
}

function sanitizeAnswer(value: unknown): CopilotAnswer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const text = typeof candidate.text === "string" ? candidate.text.trim() : "";
  if (!text) return null;

  const bullets = stringArray(candidate.bullets, 4);
  const chips = stringArray(candidate.chips, 3);
  return {
    text: text.slice(0, 800),
    bullets: bullets.map((bullet) => bullet.slice(0, 240)),
    chips:
      chips.length > 0
        ? chips.map((chip) => chip.slice(0, 60))
        : DEFAULT_CHIPS.slice(0, 3),
  };
}

/** Strips optional ```json fences before parsing. */
function parseAnswer(raw: string): CopilotAnswer {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  try {
    const parsed = sanitizeAnswer(JSON.parse(trimmed));
    if (parsed) return parsed;
  } catch {
    // Plain-text answer: keep it as the synthesis, without bullets.
  }

  return {
    text:
      trimmed.slice(0, 800) ||
      "Je n’ai pas de réponse exploitable pour cette question.",
    bullets: [],
    chips: DEFAULT_CHIPS.slice(0, 3),
  };
}

export async function askGemini(
  question: string,
  context: unknown,
  systemPrompt = SYSTEM_PROMPT,
  language: "fr" | "en" = "fr",
): Promise<CopilotAnswer> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("Le copilote Gemini n’est pas configuré.");

  const model = geminiModel();
  const prompt = [
    "Contexte agrégé de l’agence (aucune donnée personnelle) :",
    JSON.stringify(context),
    "",
    `Question de l’utilisateur : ${question}`,
  ].join("\n");

  const models = [
    ...new Set([
      model,
      process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite",
    ]),
  ];
  let response: Response | undefined;
  let usedModel = model;
  for (const candidateModel of models) {
    usedModel = candidateModel;
    try {
      response = await fetch(
        `${GEMINI_API}/${encodeURIComponent(candidateModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          cache: "no-store",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          body: JSON.stringify({
            system_instruction: {
              parts: [
                {
                  text:
                    language === "en"
                      ? systemPrompt.replaceAll("en français", "en anglais") +
                        "\nAll answer text, bullets and follow-up questions must be in English."
                      : systemPrompt,
                },
              ],
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.35,
              maxOutputTokens: 700,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  text: { type: "STRING" },
                  bullets: { type: "ARRAY", items: { type: "STRING" } },
                  chips: { type: "ARRAY", items: { type: "STRING" } },
                },
                required: ["text", "bullets", "chips"],
              },
            },
          }),
        },
      );
    } catch (error) {
      if (candidateModel !== models.at(-1)) continue;
      throw error;
    }
    if (
      response.ok ||
      ![404, 408, 429, 500, 502, 503, 504].includes(response.status)
    )
      break;
    if (candidateModel !== models.at(-1)) await response.body?.cancel();
  }
  if (!response) throw new Error("Gemini unavailable.");
  const payload = (await response
    .json()
    .catch(() => null)) as GeminiResponse | null;

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ??
        `Gemini a répondu ${response.status} (modèle ${model}).`,
    );
  }
  if (payload?.promptFeedback?.blockReason) {
    throw new Error(
      `Gemini a bloqué la requête (${payload.promptFeedback.blockReason}).`,
    );
  }

  const raw = (payload?.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!raw) throw new Error("Gemini n’a renvoyé aucune réponse.");

  return { ...parseAnswer(raw), model: usedModel };
}
