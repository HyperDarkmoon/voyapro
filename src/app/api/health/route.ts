import { hasWorkspaceAccess } from "@/lib/access";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth/session";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { MONGODB_DB, pingDatabase } from "@/lib/server/mongo";
import { collectionCounts } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    await pingDatabase();

    const user = await getCurrentUser().catch(() => null);
    const collections = user && hasWorkspaceAccess(user.role) ? await collectionCounts(user.tenantId) : undefined;

    return jsonResponse({
      status: "ok",
      database: "connected",
      db: MONGODB_DB,
      authenticated: Boolean(user),
      ...(collections ? { collections } : {}),
      features: {
        payments: { provider: "stripe", enabled: Boolean(process.env.STRIPE_SECRET_KEY?.trim()) },
        ai: { provider: "gemini", enabled: Boolean(process.env.GEMINI_API_KEY?.trim()) },
      },
      time: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[api/health]", error);
    return jsonResponse(
      {
        status: "error",
        database: "disconnected",
        db: MONGODB_DB,
        error: errorMessage(error),
        time: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
