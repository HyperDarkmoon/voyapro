import { z } from "zod";
import { getBadge, revokeBadge } from "@/lib/server/portal-badges";
import { portalInput, portalRoute } from "@/lib/server/portal-route";

export function POST(request: Request) {
  return portalRoute(["admin"], async user => {
    const { pilgrimId, revoke } = await portalInput(request, z.object({ pilgrimId: z.string().min(1).max(100), revoke: z.boolean().optional() }).strict());
    if (revoke) { await revokeBadge(user, pilgrimId); return { ok: true }; }
    return { badge: await getBadge(user, pilgrimId, true) };
  });
}
