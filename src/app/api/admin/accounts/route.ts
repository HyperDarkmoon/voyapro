import { z } from "zod";
import { AUTH_ROLES } from "@/lib/auth";
import { requireRole } from "@/lib/server/auth/guards";
import { registerSchema } from "@/lib/server/auth/schemas";
import { assignWorkspaceRole, createUser, listWorkspaceUsers } from "@/lib/server/auth/users";
import { jsonResponse } from "@/lib/server/http";

const role = z.enum(AUTH_ROLES.filter(value => value !== "admin"));
const create = registerSchema.extend({ role });
const assign = z.object({ userId: z.string().min(1).max(100), role }).strict();

export async function GET() {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) return auth.response;
  return jsonResponse({ users: await listWorkspaceUsers(auth.user.tenantId) });
}

export async function POST(request: Request) {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) return auth.response;
  const input = create.safeParse(await request.json().catch(() => null));
  if (!input.success) return jsonResponse({ error: input.error.issues[0].message }, { status: 400 });
  const result = await createUser(input.data, { role: input.data.role, tenantId: auth.user.tenantId });
  if (!result.ok) return jsonResponse({ error: "Cette adresse e-mail est déjà utilisée." }, { status: 409 });
  return jsonResponse({ user: result.user }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireRole(["admin"]);
  if (!auth.ok) return auth.response;
  const input = assign.safeParse(await request.json().catch(() => null));
  if (!input.success) return jsonResponse({ error: "Attribution invalide." }, { status: 400 });
  const user = await assignWorkspaceRole(auth.user.tenantId, input.data.userId, input.data.role);
  if (!user) return jsonResponse({ error: "Compte modifiable introuvable." }, { status: 404 });
  return jsonResponse({ user });
}
