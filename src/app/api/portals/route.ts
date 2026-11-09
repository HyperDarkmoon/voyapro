import { z } from "zod";
import { portalData, departureInput, saveDeparture, assignmentInput, saveAssignment, portalCollections, PortalError, recordCommissionPayout } from "@/lib/server/portal-data";
import { portalRoute, portalInput, PORTAL_ROLES } from "@/lib/server/portal-route";

export function GET() { return portalRoute(PORTAL_ROLES, portalData); }

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("departure"), data: departureInput }),
  z.object({ action: z.literal("assignment"), data: assignmentInput }),
  z.object({ action: z.literal("archive"), id: z.string().min(1).max(100) }),
  z.object({ action: z.literal("payout"), id: z.string().min(1).max(100) }),
  z.object({ action: z.literal("unlink"), id: z.string().min(1).max(100) }),
]);

export function POST(request: Request) {
  return portalRoute(["admin"], async user => {
    const input = await portalInput(request, command);
    if (input.action === "departure") await saveDeparture(user, input.data);
    else if (input.action === "assignment") await saveAssignment(user, input.data);
    else if (input.action === "payout") await recordCommissionPayout(user, input.id);
    else {
      const ctx = await portalCollections();
      if (input.action === "unlink") await ctx.assignments.deleteOne({ _id: input.id, tenantId: user.tenantId });
      else {
        const result = await ctx.departures.updateOne({ _id: input.id, tenantId: user.tenantId }, { $set: { status: "cancelled" } });
        if (!result.matchedCount) throw new PortalError("Départ introuvable.", 404);
      }
    }
    return { ok: true };
  });
}
