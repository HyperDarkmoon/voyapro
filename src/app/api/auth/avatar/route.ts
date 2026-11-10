import { z } from "zod";
import { requireRole } from "@/lib/server/auth/guards";
import { jsonResponse } from "@/lib/server/http";
import { PortalError } from "@/lib/server/portal-data";
import { updateUserAvatar } from "@/lib/server/auth/users";
const ALL_ROLES = ["admin", "operations", "finance", "partnerships", "guide", "client", "pilgrim"] as const;

const schema = z.object({
  image: z.string().max(500000).nullable(),
});

const dataUrl = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export async function PATCH(request: Request) {
  try {
    const auth = await requireRole(ALL_ROLES);
    if (!auth.ok) return auth.response;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Image invalide." }, { status: 400 });
    const { image } = parsed.data;
    if (image && !dataUrl.test(image)) throw new PortalError("Format d’image invalide.", 400);
    const updated = await updateUserAvatar(auth.user.id, auth.user.tenantId, image);
    if (!updated) throw new PortalError("Compte introuvable.", 404);
    return jsonResponse({ user: updated });
  } catch (error) {
    if (error instanceof PortalError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("[api/auth/avatar]", error);
    return jsonResponse({ error: "Service temporairement indisponible." }, { status: 503 });
  }
}
