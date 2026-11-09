import { NextResponse } from "next/server";
import {
  askGemini,
  geminiModel,
  isGeminiEnabled,
} from "@/lib/server/ai/gemini";
import { copilotContext } from "@/lib/server/ai/context";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { readDatabase } from "@/lib/server/repository";
import { databaseSchema } from "@/lib/server/schemas";
import { redactCopilotQuestion } from "@/lib/server/ai/privacy";

export const dynamic = "force-dynamic";

const MAX_QUESTION_LENGTH = 500;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1_000;

/**
 * Server-side copilot. Sends aggregates for the caller's workspace to Gemini.
 * The client keeps the offline heuristic as a fallback whenever this route is
 * unavailable (not configured, rate-limited, network error).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  if (!isGeminiEnabled()) {
    return jsonResponse(
      {
        error: "Le copilote Gemini n’est pas configuré sur ce serveur.",
        fallback: "local",
      },
      { status: 503 },
    );
  }

  const limit = checkRateLimit(
    `ai:${auth.user.id}`,
    RATE_LIMIT,
    RATE_WINDOW_MS,
  );
  if (!limit.ok) {
    return jsonResponse(
      {
        error: "Trop de questions envoyées. Réessayez dans quelques minutes.",
        fallback: "local",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const input = (body ?? {}) as Record<string, unknown>;
  const question =
    typeof input.question === "string" ? input.question.trim() : "";
  if (!question) {
    return jsonResponse({ error: "question est requise." }, { status: 400 });
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return jsonResponse(
      {
        error: `La question ne doit pas dépasser ${MAX_QUESTION_LENGTH} caractères.`,
      },
      { status: 400 },
    );
  }

  try {
    const supplied =
      input.database === undefined
        ? null
        : databaseSchema.safeParse(input.database);
    if (supplied && !supplied.success)
      return jsonResponse(
        { error: "Snapshot local invalide." },
        { status: 400 },
      );
    const database = supplied?.success
      ? supplied.data
      : await readDatabase(auth.user.tenantId);
    const language = input.language === "en" ? "en" : "fr";
    const answer = await askGemini(
      redactCopilotQuestion(question, database),
      copilotContext(database),
      undefined,
      language,
    );
    return jsonResponse({
      source: "gemini",
      model: answer.model ?? geminiModel(),
      tenantId: auth.user.tenantId,
      answer,
      snapshot: supplied?.success ? "browser" : "server",
    });
  } catch (error) {
    console.error("[api/ai/ask]", error);
    return jsonResponse(
      { error: errorMessage(error), fallback: "local" },
      { status: 502 },
    );
  }
}
