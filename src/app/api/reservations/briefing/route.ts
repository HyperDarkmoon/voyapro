import { localBriefingLines, parseBriefingFacts } from "@/lib/briefing";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }

  const facts = parseBriefingFacts(body);
  if (!facts) return Response.json({ error: "Requête invalide." }, { status: 400 });

  const local = localBriefingLines(facts);
  const provider = modelProvider();
  if (!provider) {
    return Response.json({
      source: "local",
      lines: local,
      notice: "Clé GROQ_API_KEY absente : ces actions sont calculées dans l'application, sans modèle.",
    });
  }

  try {
    const lines = await draftWithModel(provider, local);
    return Response.json({ source: "model", lines });
  } catch {
    return Response.json({
      source: "local",
      lines: local,
      notice: "Le modèle n'a pas répondu : ces actions sont calculées dans l'application.",
    });
  }
}

function modelProvider(): { key: string; url: string; model: string; maxTokens: number; reasoningEffort?: "low" } | null {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    return {
      key: groqKey,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: "openai/gpt-oss-20b",
      maxTokens: 1500,
      reasoningEffort: "low",
    };
  }
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    return { key: openAiKey, url: "https://api.openai.com/v1/chat/completions", model: "gpt-4.1-mini", maxTokens: 400 };
  }
  return null;
}

const BOOKING_REF = /VPY-\d{4}-\d+/g;

async function draftWithModel(
  provider: { key: string; url: string; model: string; maxTokens: number; reasoningEffort?: "low" },
  draft: string[],
): Promise<string[]> {
  const response = await fetch(provider.url, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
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
        {
          role: "system",
          content:
            "Tu reformules un briefing déjà calculé pour une agence de voyages. Tu reçois un JSON {\"draft\":[5 actions]}. Réécris chaque action, dans le même ordre, en une phrase française plus fluide. Conserve dans chaque ligne la même référence VPY, le même client, le même montant en TND et la même date. Une préparation d'arrivée reste une préparation, une relance reste une relance, un encaissement reste un encaissement. N'ajoute aucune réservation. N'écris jamais transfert ni virement. Réponds uniquement avec un objet JSON {\"lines\":[\"...\",\"...\",\"...\",\"...\",\"...\"]}.",
        },
        { role: "user", content: JSON.stringify({ draft }) },
      ],
    }),
  });

  if (!response.ok) throw new Error("model");
  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty");
  const parsed = JSON.parse(content) as { lines?: unknown };
  if (!Array.isArray(parsed.lines)) throw new Error("shape");
  const lines = parsed.lines.filter((line): line is string => typeof line === "string" && line.trim().length > 0).map((line) => line.trim());
  if (!sameActions(draft, lines)) throw new Error("drift");
  return lines;
}

function sameActions(draft: string[], lines: string[]): boolean {
  if (lines.length !== draft.length) return false;
  return draft.every((item, index) => {
    const line = lines[index] ?? "";
    const expected = item.match(BOOKING_REF) ?? [];
    const actual = line.match(BOOKING_REF) ?? [];
    if (expected.join("|") !== actual.join("|")) return false;
    return !/\b(transfert|virement)\b/i.test(line);
  });
}
