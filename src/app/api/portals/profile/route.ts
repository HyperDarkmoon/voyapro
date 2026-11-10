import { z } from "zod";
import { findUserForLogin, hashPassword, verifyPassword, type UserDocument } from "@/lib/server/auth/users";
import { portalInput, portalRoute, PORTAL_ROLES } from "@/lib/server/portal-route";
import { PortalError, portalCollections } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";

const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("password"), current: z.string().min(1).max(200), password: z.string().min(8).max(200).regex(/[A-Za-z]/).regex(/[0-9]/) }).strict(),
  z.object({ action: z.literal("emergency"), contact: z.string().trim().max(200) }).strict(),
]);

export function PATCH(request: Request) {
  return portalRoute(PORTAL_ROLES, async user => {
    const input = await portalInput(request, inputSchema);
    if (input.action === "emergency") {
      if (!(user.roles ?? [user.role]).includes("pilgrim")) throw new PortalError("Accès refusé.", 403);
      const { assignments } = await portalCollections();
      const result = await assignments.updateMany(
        { tenantId: user.tenantId, kind: "pilgrim", $or: [{ _id: user.id }, { _id: user.id + ":pilgrim" }] },
        { $set: { emergencyContact: input.contact } },
      );
      if (!result.matchedCount) throw new PortalError("Aucun dossier attribué.", 404);
    } else {
      const account = await findUserForLogin(user.email);
      if (!account || account._id !== user.id || !await verifyPassword(input.current, account.passwordHash))
        throw new PortalError("Mot de passe actuel incorrect.", 403);
      const db = await getDb();
      const result = await db.collection<UserDocument>("users").updateOne(
        { _id: user.id, tenantId: user.tenantId, passwordHash: account.passwordHash },
        { $set: { passwordHash: await hashPassword(input.password) } },
      );
      if (!result.matchedCount) throw new PortalError("Le compte a changé. Réessayez.", 409);
    }
    return { ok: true };
  });
}
