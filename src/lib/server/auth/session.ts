import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { isAuthRole, type AuthRole, type AuthUser } from "@/lib/auth";
import { getUserById } from "./users";

export const SESSION_COOKIE = "voyapro_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const DEV_SECRET = "voyapro-dev-secret-change-me-please-32-chars";
const secret = new TextEncoder().encode(process.env.AUTH_SECRET?.trim() || DEV_SECRET);

if (
  !process.env.AUTH_SECRET &&
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  console.warn("[auth] AUTH_SECRET is not set; using the insecure development secret.");
}

interface SessionPayload {
  userId: string;
  role: AuthRole;
}

function cookieOptions(expires?: Date) {
  return {
    httpOnly: true,
    secure: process.env.AUTH_COOKIE_SECURE === "true",
    sameSite: "lax" as const,
    path: "/",
    ...(expires ? { expires } : {}),
  };
}

export async function createSession(user: AuthUser): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  const token = await new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

export async function readSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    const userId = typeof payload.sub === "string" ? payload.sub : null;
    if (!userId || !isAuthRole(payload.role)) return null;
    return { userId, role: payload.role };
  } catch {
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", {
    ...cookieOptions(),
    maxAge: 0,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const session = await readSession();
  if (!session) return null;
  return getUserById(session.userId);
}
