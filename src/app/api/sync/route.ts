import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { replaceDatabase } from "@/lib/server/repository";
import { formatZodError, syncRequestSchema } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

export async function PUT(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const parsed = syncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const counts = await replaceDatabase(parsed.data.database);
    return jsonResponse({
      ok: true,
      counts,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[api/sync]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
