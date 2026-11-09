import { NextResponse } from "next/server";
import { buildBriefingFacts, localBriefingLines } from "@/lib/briefing";
import { briefingProvider, rewriteBriefing } from "@/lib/server/ai/briefing";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { readDatabase } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

const RATE_LIMIT = 12;
const RATE_WINDOW_MS = 10 * 60 * 1_000;

/**
 * Daily briefing for the caller's workspace.
 *
 * The facts are rebuilt from the database, never taken from the request body:
 * a client cannot inject stays or amounts. The optional model rewrite only
 * rephrases the result with anonymised values (see `lib/server/ai/briefing`).
 */
export async function POST(): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(`briefing:${auth.user.id}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limit.ok) {
    return jsonResponse(
      { error: "Trop de briefings demandés. Réessayez dans quelques minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const database = await readDatabase(auth.user.tenantId);
    const facts = buildBriefingFacts(database);
    const local = localBriefingLines(facts);

    if (!briefingProvider()) {
      return jsonResponse({
        source: "local",
        lines: local,
        notice: "Aucun modèle configuré : ces actions sont calculées dans l’application.",
      });
    }

    try {
      const lines = await rewriteBriefing(local, facts);
      return jsonResponse({ source: "model", lines });
    } catch (error) {
      console.error("[api/reservations/briefing]", error);
      return jsonResponse({
        source: "local",
        lines: local,
        notice: "Le modèle n’a pas répondu : ces actions sont calculées dans l’application.",
      });
    }
  } catch (error) {
    console.error("[api/reservations/briefing]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 500 });
  }
}
