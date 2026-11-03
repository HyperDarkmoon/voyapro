import { z } from "zod";
import { GUIDE_STEPS, GUIDE_TOPICS, type GuideTopic } from "@/lib/umrah-guide";
import { requireUser } from "@/lib/server/auth/guards";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { askGemini, isGeminiEnabled } from "@/lib/server/ai/gemini";
import { jsonResponse } from "@/lib/server/http";

const input = z
  .object({
    topic: z.enum(Object.keys(GUIDE_TOPICS) as [GuideTopic, ...GuideTopic[]]),
    language: z.enum(["fr", "en"]).optional(),
  })
  .strict();
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonResponse(
      { error: "Choisissez un thème du guide." },
      { status: 400 },
    );
  const topic = GUIDE_TOPICS[parsed.data.topic];
  if (!isGeminiEnabled())
    return jsonResponse({ source: "local", answer: topic.answer });
  const limit = checkRateLimit(`umrah:${auth.user.id}`, 20, 600000);
  if (!limit.ok)
    return jsonResponse(
      { error: "Limite atteinte. Le guide local reste disponible." },
      { status: 429 },
    );
  try {
    const answer = await askGemini(
      topic.title,
      { topic, steps: GUIDE_STEPS },
      [
        "Tu es un accompagnateur pratique de l’Omra. Réponds en français à partir du guide fourni uniquement.",
        "Reformule et explique simplement. N’ajoute pas d’obligation religieuse, de règle médicale, de condition de visa ou de fait absent du guide.",
        "Pour les cas personnels, renvoie à l’accompagnateur et aux autorités compétentes. N’invente ni citation, ni verset, ni disponibilité, ni affluence.",
        "Retourne JSON : text (explication courte), bullets (repères pratiques), chips (questions de suivi).",
      ].join("\n"),
      parsed.data.language ?? "fr",
    );
    return jsonResponse({
      source: "gemini",
      answer: [answer.text, ...answer.bullets].join("\n\n"),
    });
  } catch {
    return jsonResponse({ source: "local", answer: topic.answer });
  }
}
