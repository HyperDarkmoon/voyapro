import { NextResponse } from "next/server";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { seedDatabase } from "@/lib/server/repository";
import { DEFAULT_TENANT_ID } from "@/lib/server/tenant";

export const dynamic = "force-dynamic";

function hasValidSeedToken(request: Request): boolean {
  const token = process.env.SEED_TOKEN?.trim();
  if (!token) return false;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return request.headers.get("x-seed-token") === token || bearer === token;
}

export async function POST(request: Request): Promise<NextResponse> {
  // Deployment-level token for automation; otherwise an admin session is required.
  let tenantId = DEFAULT_TENANT_ID;

  if (!hasValidSeedToken(request)) {
    const auth = await requireRole(["admin"]);
    if (!auth.ok) return auth.response;
    tenantId = auth.user.tenantId;
  }

  try {
    const counts = await seedDatabase(tenantId);
    return jsonResponse({
      ok: true,
      counts,
      seededAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[api/seed]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
