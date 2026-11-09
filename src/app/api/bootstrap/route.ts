import { NextResponse } from "next/server";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { MONGODB_DB } from "@/lib/server/mongo";
import { bootstrapDatabase, databaseCounts } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const database = await bootstrapDatabase(auth.user.tenantId);
    return jsonResponse({
      database,
      meta: {
        source: "mongodb",
        db: MONGODB_DB,
        tenantId: auth.user.tenantId,
        counts: databaseCounts(database),
        autoSeed: process.env.AUTO_SEED !== "false",
        fetchedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[api/bootstrap]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
