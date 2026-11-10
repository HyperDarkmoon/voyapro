import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";
import { getUserById, type UserDocument } from "@/lib/server/auth/users";

const patchSchema = z.object({
  id: z.string().min(1).max(100),
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
}).strict();

export function GET(_request: Request) {
  return portalRoute(["admin", "operations"], async (user) => {
    const db = await getDb();
    const rows = await db
      .collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests")
      .find({ tenantId: user.tenantId })
      .sort({ createdAt: -1 })
      .toArray();
    const users = await db.collection<UserDocument>("users").find({ tenantId: user.tenantId }).toArray();
    const byId = new Map(users.map((row: { _id: string; [key: string]: unknown }) => [row._id, row]));
    return {
      requests: rows.map((row: { _id: string; [key: string]: unknown }) => {
        const account = byId.get(String(row.userId));
        const { _id, tenantId, ...rest } = row;
        return { ...rest, userName: account?.name, userEmail: account?.email };
      }),
    };
  });
}

export function PATCH(_request: Request) {
  return portalRoute(["admin", "operations"], async (user) => {
    const input = await portalInput(_request, patchSchema);
    const db = await getDb();
    const requestDoc = await db.collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests").findOne({ _id: input.id, tenantId: user.tenantId }) as { _id: string; departureId: string; userId: string; status: string; traveller?: { emergencyContact?: string } } | null;
    if (!requestDoc) throw new PortalError("Demande introuvable.", 404);
    if (requestDoc.status !== "pending") throw new PortalError("Cette demande a déjà été traitée.", 409);

    if (input.action === "reject") {
      await db.collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests").updateOne(
        { _id: input.id, tenantId: user.tenantId },
        { $set: { status: "rejected", rejectionReason: input.reason ?? "", reviewedBy: user.id, reviewedAt: new Date().toISOString() } },
      );
      const { notify } = await import("@/lib/server/notifications");
      await notify({ tenantId: user.tenantId, userId: requestDoc.userId, type: "umrah_rejected", title: "Demande Omra refusée", body: input.reason ?? "", link: "/client/umrah" });
      return { ok: true };
    }

    const departure = await db.collection<{ _id: string; [key: string]: unknown }>("umrah_departures").findOne({ _id: requestDoc.departureId, tenantId: user.tenantId }) as { reference: string; packageName: string; departureDate: string; returnDate: string; makkahHotel?: string; madinahHotel?: string } | null;
    if (!departure) throw new PortalError("Départ introuvable.", 404);

    const account = await getUserById(requestDoc.userId);
    if (!account || account.tenantId !== user.tenantId) throw new PortalError("Compte introuvable.", 404);

    const client = await db.collection<{ _id: string; [key: string]: unknown }>("clients").findOne({ tenantId: user.tenantId, email: account.email });
    const dossierId = randomUUID();
    const dossier = {
      id: dossierId,
      reference: departure.reference,
      packageName: departure.packageName,
      clientId: client?._id ?? requestDoc.userId,
      departureDate: departure.departureDate,
      returnDate: departure.returnDate,
      travellers: 1,
      roomType: "double",
      status: "confirmed",
      visaStatus: "pending",
      permitStatus: "pending",
      makkahHotel: departure.makkahHotel ?? "",
      madinahHotel: departure.madinahHotel ?? "",
      bookingId: null,
      notes: "Inscription Omra via le portail client.",
      createdAt: new Date().toISOString(),
    };
    await db.collection<{ _id: string; [key: string]: unknown }>("umrah_registrations").insertOne({ ...dossier, _id: dossier.id, tenantId: user.tenantId });

    await db.collection<{ _id: string; [key: string]: unknown }>("portal_assignments").replaceOne(
      { _id: requestDoc.userId, tenantId: user.tenantId },
      { _id: requestDoc.userId, tenantId: user.tenantId, kind: "pilgrim", targetId: dossier.id, departureId: requestDoc.departureId, emergencyContact: requestDoc.traveller?.emergencyContact ?? "" },
      { upsert: true },
    );

    await db.collection<UserDocument>("users").updateOne(
      { _id: requestDoc.userId, tenantId: user.tenantId },
      { $addToSet: { roles: "pilgrim" }, $set: { role: "pilgrim" } },
    );

    await db.collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests").updateOne(
      { _id: input.id, tenantId: user.tenantId },
      { $set: { status: "approved", dossierId, reviewedBy: user.id, reviewedAt: new Date().toISOString() } },
    );

    const { notify: notifyApproved } = await import("@/lib/server/notifications");
    await notifyApproved({ tenantId: user.tenantId, userId: requestDoc.userId, type: "umrah_approved", title: "Demande Omra approuvée", body: "Votre espace pèlerin est ouvert.", link: "/pilgrim" });

    return { ok: true, dossierId };
  });
}








