import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { MONGODB_DB } from "@/lib/server/mongo";
import { bootstrapDatabase, databaseCounts } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const database = await bootstrapDatabase();
    return jsonResponse({
      database,
      meta: {
        source: "mongodb",
        db: MONGODB_DB,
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
