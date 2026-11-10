import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";

const schema = z.object({
  departureId: z.string().min(1).max(100),
  fullName: z.string().trim().min(2).max(200),
  passportNumber: z.string().trim().min(4).max(60),
  emergencyContact: z.string().trim().max(200),
}).strict();

export function GET(_request: Request) {
  return portalRoute(["client"], async (user) => {
    const db = await getDb();
    const rows = await db
      .collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests")
      .find({ tenantId: user.tenantId, userId: user.id })
      .sort({ createdAt: -1 })
      .toArray();
    return {
      requests: rows.map(({ _id, tenantId, ...rest }) => rest),
    };
  });
}

export function POST(_request: Request) {
  return portalRoute(["client"], async (user) => {
    const input = await portalInput(_request, schema);
    const db = await getDb();
    const departure = await db
      .collection<{ _id: string; [key: string]: unknown }>("umrah_departures")
      .findOne({ _id: input.departureId, tenantId: user.tenantId, status: { $in: ["confirmed", "travelling"] } });
    if (!departure) throw new PortalError("Départ introuvable.", 404);

    const existing = await db
      .collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests")
      .findOne({ tenantId: user.tenantId, userId: user.id, departureId: input.departureId, status: "pending" });
    if (existing) throw new PortalError("Une demande est déjà en cours pour ce départ.", 409);

    const record = {
      id: randomUUID(),
      tenantId: user.tenantId,
      userId: user.id,
      departureId: input.departureId,
      traveller: {
        fullName: input.fullName,
        passportNumber: input.passportNumber,
        emergencyContact: input.emergencyContact,
      },
      status: "pending" as const,
      createdAt: new Date().toISOString(),
    };
    await db.collection<{ _id: string; [key: string]: unknown }>("umrah_registration_requests").insertOne({ ...record, _id: record.id });

    const admins = await db.collection<{ _id: string; [key: string]: unknown }>("users").find({ tenantId: user.tenantId, role: { $in: ["admin", "operations"] } }).toArray();
    const { notify } = await import("@/lib/server/notifications");
    await Promise.allSettled(admins.map((admin) => notify({ tenantId: user.tenantId, userId: admin._id, type: "umrah_request", title: "Nouvelle demande Omra", body: record.traveller.fullName, link: "/settings/portals" })));

    return { request: record };
  });
}





