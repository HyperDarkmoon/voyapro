import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { MONGODB_DB, pingDatabase } from "@/lib/server/mongo";
import { collectionCounts } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    await pingDatabase();
    const counts = await collectionCounts();
    return jsonResponse({
      status: "ok",
      database: "connected",
      db: MONGODB_DB,
      collections: counts,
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
