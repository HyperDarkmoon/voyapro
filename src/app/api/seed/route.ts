import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { seedDatabase } from "@/lib/server/repository";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const token = process.env.SEED_TOKEN?.trim();
  if (!token) return true;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return request.headers.get("x-seed-token") === token || bearer === token;
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAuthorized(request)) {
    return jsonResponse({ error: "Jeton de seed invalide." }, { status: 401 });
  }

  try {
    const counts = await seedDatabase();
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
