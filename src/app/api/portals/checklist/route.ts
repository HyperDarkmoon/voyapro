import { z } from "zod";
import { portalInput, portalRoute } from "@/lib/server/portal-route";
import { updateChecklist } from "@/lib/server/portal-data";

export function PATCH(request: Request) {
  return portalRoute(["pilgrim"], async user => {
    const input = await portalInput(request, z.object({ departureId: z.string().min(1).max(100), item: z.string(), done: z.boolean() }).strict());
    await updateChecklist(user, input.departureId, input.item, input.done);
    return { ok: true };
  });
}
