import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { getCurrentUser } from "@/lib/server/auth/session";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getCurrentUser();
    return jsonResponse({ user });
  } catch (error) {
    console.error("[api/auth/me]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
