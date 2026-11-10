import { z } from "zod";
import { portalData, departureInput, saveDeparture, assignmentInput, saveAssignment, portalCollections, PortalError, recordCommissionPayout, removeAssignment } from "@/lib/server/portal-data";
import { portalRoute, portalInput, PORTAL_ROLES } from "@/lib/server/portal-route";

export function GET(request: Request) {
  return portalRoute(PORTAL_ROLES, async user => {
    const requested = new URL(request.url).searchParams.get("portal");
    const granted = new Set<string>([user.role, ...(user.roles ?? [])]);
    const portal = requested && (PORTAL_ROLES as readonly string[]).includes(requested) && granted.has(requested)
      ? requested as (typeof PORTAL_ROLES)[number]
      : user.role;
    return portalData(user, portal);
  });
}

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("departure"), data: departureInput }),
  z.object({ action: z.literal("assignment"), data: assignmentInput }),
  z.object({ action: z.literal("archive"), id: z.string().min(1).max(100) }),
  z.object({ action: z.literal("payout"), id: z.string().min(1).max(100) }),
  z.object({ action: z.literal("unlink"), id: z.string().min(1).max(100), kind: z.enum(["pilgrim", "client", "partnerships"]).optional() }),
]);

export function POST(request: Request) {
  return portalRoute(["admin"], async user => {
    const input = await portalInput(request, command);
    if (input.action === "departure") await saveDeparture(user, input.data);
    else if (input.action === "assignment") await saveAssignment(user, input.data);
    else if (input.action === "payout") await recordCommissionPayout(user, input.id);
    else {
      const ctx = await portalCollections();
      if (input.action === "unlink") await removeAssignment(input.id, user.tenantId, input.kind);
      else {
        const result = await ctx.departures.updateOne({ _id: input.id, tenantId: user.tenantId }, { $set: { status: "cancelled" } });
        if (!result.matchedCount) throw new PortalError("Départ introuvable.", 404);
      }
    }
    return { ok: true };
  });
}
