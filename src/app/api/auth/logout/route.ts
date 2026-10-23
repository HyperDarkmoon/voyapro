import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { destroySession } from "@/lib/server/auth/session";

export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  try {
    await destroySession();
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("[api/auth/logout]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
