import "server-only";
import { z } from "zod";
import type { AuthRole, AuthUser } from "@/lib/auth";
import { requireRole } from "./auth/guards";
import { jsonResponse } from "./http";
import { PortalError } from "./portal-data";

export const PORTAL_ROLES = ["admin", "guide", "pilgrim", "client", "partnerships"] as const;
export const CHAT_ROLES = ["admin", "guide", "pilgrim"] as const;

export async function portalRoute(roles: readonly AuthRole[], action: (user: AuthUser) => Promise<unknown>) {
  try {
    const auth = await requireRole(roles);
    if (!auth.ok) return auth.response;
    return jsonResponse(await action(auth.user));
  } catch (error) {
    if (error instanceof PortalError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("[portal]", error instanceof Error ? error.name : "unknown");
    return jsonResponse({ error: "Service temporairement indisponible." }, { status: 503 });
  }
}

export async function portalInput<T>(request: Request, schema: z.ZodType<T>) {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) throw new PortalError(result.error.issues[0].message);
  return result.data;
}
