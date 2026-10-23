import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import { loginSchema } from "@/lib/server/auth/schemas";
import { createSession } from "@/lib/server/auth/session";
import {
  findUserForLogin,
  hashPassword,
  toPublicUser,
  verifyPassword,
} from "@/lib/server/auth/users";
import { formatZodError } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

let dummyHash: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword("voyapro-dummy-password-42");
  return dummyHash;
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const document = await findUserForLogin(parsed.data.email);
    const storedHash = document?.passwordHash ?? (await getDummyHash());
    const valid = await verifyPassword(parsed.data.password, storedHash);

    if (!document || !valid) {
      return jsonResponse(
        { error: "Adresse e-mail ou mot de passe incorrect." },
        { status: 401 },
      );
    }

    const user = toPublicUser(document);
    await createSession(user);
    return jsonResponse({ user });
  } catch (error) {
    console.error("[api/auth/login]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 503 });
  }
}
