import "server-only";

import type { NextResponse } from "next/server";
import type { AuthRole, AuthUser } from "@/lib/auth";
import { jsonResponse } from "../http";
import { getCurrentUser } from "./session";

export type GuardResult =
  | { ok: true; user: AuthUser }
  | { ok: false; response: NextResponse };

/** Requires a valid session cookie. Returns 401 otherwise. */
export async function requireUser(): Promise<GuardResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: jsonResponse({ error: "Authentification requise." }, { status: 401 }),
    };
  }
  return { ok: true, user };
}

/** Requires a valid session with one of the given roles. Returns 401/403 otherwise. */
export async function requireRole(roles: readonly AuthRole[]): Promise<GuardResult> {
  const result = await requireUser();
  if (!result.ok) return result;

  const granted = new Set([result.user.role, ...(result.user.roles ?? [])]);
  if (!roles.some((role) => granted.has(role))) {
    return {
      ok: false,
      response: jsonResponse({ error: "Accès refusé pour ce rôle." }, { status: 403 }),
    };
  }
  return result;
}

/** The resource owner must come from a tenant-scoped server lookup. */
export async function requireSelfOrRole(
  owner: { userId: string; tenantId: string },
  roles: readonly AuthRole[],
): Promise<GuardResult> {
  const result = await requireUser();
  if (!result.ok) return result;
  const granted = new Set([result.user.role, ...(result.user.roles ?? [])]);
  if (
    result.user.tenantId === owner.tenantId &&
    (roles.some((role) => granted.has(role)) ||
      (granted.has("pilgrim") && result.user.id === owner.userId))
  ) return result;
  return { ok: false, response: jsonResponse({ error: "Accès refusé." }, { status: 403 }) };
}
