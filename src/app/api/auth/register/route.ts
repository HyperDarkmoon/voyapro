import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { registerSchema } from "@/lib/server/auth/schemas";
import { createSession } from "@/lib/server/auth/session";
import { createUser } from "@/lib/server/auth/users";
import { formatZodError } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const result = await createUser(parsed.data);
    if (!result.ok) {
      return jsonResponse(
        { error: "Un compte existe déjà avec cette adresse e-mail." },
        { status: 409 },
      );
    }

    await createSession(result.user);
    return jsonResponse({ user: result.user }, { status: 201 });
  } catch (error) {
    console.error("[api/auth/register]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
