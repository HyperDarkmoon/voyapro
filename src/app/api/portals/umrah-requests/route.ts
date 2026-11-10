import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";
import { getUserById, type UserDocument } from "@/lib/server/auth/users";
import { notify } from "@/lib/server/notifications";

interface RequestDoc {
  _id: string;
  id?: string;
  tenantId: string;
  userId: string;
  departureId: string;
  departureReference?: string;
  packageName?: string;
  departureDate?: string;
  returnDate?: string;
  traveller?: {
    fullName?: string;
    passportNumber?: string;
    emergencyContact?: string;
    phone?: string;
    birthDate?: string;
  };
  roomType?: "double" | "triple" | "quad";
  travellers?: number;
  notes?: string;
  depositAmount?: number;
  depositPaid?: number;
  depositPaidAt?: string;
  status: string;
  dossierId?: string;
  rejectionReason?: string;
  createdAt: string;
}

interface DepartureDoc {
  reference: string;
  packageName: string;
  departureDate: string;
  returnDate: string;
  makkahHotel?: string;
  madinahHotel?: string;
}

const patchSchema = z
  .object({
    id: z.string().min(1).max(100),
    action: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export function GET() {
  return portalRoute(["admin", "operations"], async (user) => {
    const db = await getDb();
    const rows = (await db
      .collection<RequestDoc>("umrah_registration_requests")
      .find({ tenantId: user.tenantId })
      .sort({ createdAt: -1 })
      .toArray()) as RequestDoc[];
    const users = await db
      .collection<UserDocument>("users")
      .find({ tenantId: user.tenantId })
      .toArray();
    const byId = new Map(
      users.map((row: { _id: string; [key: string]: unknown }) => [
        row._id,
        row,
      ]),
    );
    const departures = await db
      .collection<DepartureDoc & { _id: string }>("umrah_departures")
      .find({ tenantId: user.tenantId })
      .toArray();
    const departureById = new Map(departures.map((row) => [row._id, row]));

    return {
      requests: rows.map((row) => {
        const account = byId.get(String(row.userId));
        const departure = departureById.get(row.departureId);
        const { _id, tenantId, ...rest } = row;
        return {
          ...rest,
          id: row.id ?? _id,
          userName: account?.name,
          userEmail: account?.email,
          departureReference:
            row.departureReference ?? departure?.reference ?? row.departureId,
          packageName: row.packageName ?? departure?.packageName ?? "",
          depositPaidAt: row.depositPaidAt,
          depositPaid: row.depositPaid,
        };
      }),
    };
  });
}

export function PATCH(request: Request) {
  return portalRoute(["admin", "operations"], async (user) => {
    const input = await portalInput(request, patchSchema);
    const db = await getDb();
    const requests = db.collection<RequestDoc>(
      "umrah_registration_requests",
    );
    const requestDoc = await requests.findOne({
      _id: input.id,
      tenantId: user.tenantId,
    });
    if (!requestDoc) throw new PortalError("Demande introuvable.", 404);
    if (!["pending_payment", "pending"].includes(requestDoc.status))
      throw new PortalError("Cette demande a déjà été traitée.", 409);

    if (input.action === "reject") {
      await requests.updateOne(
        { _id: input.id, tenantId: user.tenantId },
        {
          $set: {
            status: "rejected",
            rejectionReason: input.reason ?? "",
            reviewedBy: user.id,
            reviewedAt: new Date().toISOString(),
          },
        },
      );
      await notify({
        tenantId: user.tenantId,
        userId: requestDoc.userId,
        type: "umrah_rejected",
        title: "Demande Omra refusée",
        body: input.reason ?? "",
        link: "/client/umrah",
      });
      return { ok: true };
    }

    if (requestDoc.status !== "pending")
      throw new PortalError(
        "L’acompte doit être réglé avant l’approbation de la demande.",
        409,
      );
    if (requestDoc.depositAmount && !requestDoc.depositPaidAt)
      throw new PortalError(
        "L’acompte doit être réglé avant l’approbation de la demande.",
        409,
      );

    const departure = (await db
      .collection<DepartureDoc & { _id: string }>("umrah_departures")
      .findOne({
        _id: requestDoc.departureId,
        tenantId: user.tenantId,
      })) as (DepartureDoc & { _id: string }) | null;
    if (!departure) throw new PortalError("Départ introuvable.", 404);

    const account = await getUserById(requestDoc.userId);
    if (!account || account.tenantId !== user.tenantId)
      throw new PortalError("Compte introuvable.", 404);

    const client = await db
      .collection<{ _id: string }>("clients")
      .findOne({ tenantId: user.tenantId, email: account.email });

    const dossierId = randomUUID();
    const dossier = {
      id: dossierId,
      reference: departure.reference,
      packageName: departure.packageName,
      clientId: client?._id ?? requestDoc.userId,
      departureId: requestDoc.departureId,
      departureDate: departure.departureDate,
      returnDate: departure.returnDate,
      travellers: requestDoc.travellers ?? 1,
      roomType: requestDoc.roomType ?? "double",
      status: "confirmed",
      visaStatus: "pending",
      permitStatus: "pending",
      makkahHotel: departure.makkahHotel ?? "",
      madinahHotel: departure.madinahHotel ?? "",
      bookingId: null,
      notes:
        requestDoc.notes ||
        "Inscription Omra via le portail client.",
      createdAt: new Date().toISOString(),
    };
    await db
      .collection<{ _id: string; [key: string]: unknown }>(
        "umrah_registrations",
      )
      .insertOne({ ...dossier, _id: dossier.id, tenantId: user.tenantId });

    // One assignment per (user, role). Keeping a composite id leaves the
    // account's client assignment intact so both workspaces stay usable.
    await db
      .collection<{ _id: string; [key: string]: unknown }>(
        "portal_assignments",
      )
      .deleteMany({
        _id: requestDoc.userId,
        tenantId: user.tenantId,
        kind: "pilgrim",
      });
    await db
      .collection<{ _id: string; [key: string]: unknown }>(
        "portal_assignments",
      )
      .replaceOne(
        { _id: requestDoc.userId + ":pilgrim", tenantId: user.tenantId },
        {
          _id: requestDoc.userId + ":pilgrim",
          tenantId: user.tenantId,
          userId: requestDoc.userId,
          kind: "pilgrim",
          targetId: dossier.id,
          departureId: requestDoc.departureId,
          emergencyContact: requestDoc.traveller?.emergencyContact ?? "",
          passport: requestDoc.traveller?.passportNumber ?? "",
        },
        { upsert: true },
      );

    // Keep every role the account already had: a client who becomes a pilgrim
    // must retain access to their client workspace and its Omra requests.
    const roles = [...new Set([account.role, ...(account.roles ?? []), "pilgrim" as const])];
    await db.collection<UserDocument>("users").updateOne(
      { _id: requestDoc.userId, tenantId: user.tenantId },
      { $set: { role: "pilgrim", roles } },
    );

    await requests.updateOne(
      { _id: input.id, tenantId: user.tenantId },
      {
        $set: {
          status: "approved",
          dossierId,
          reviewedBy: user.id,
          reviewedAt: new Date().toISOString(),
        },
      },
    );

    await notify({
      tenantId: user.tenantId,
      userId: requestDoc.userId,
      type: "umrah_approved",
      title: "Demande Omra approuvée",
      body: "Votre espace pèlerin est ouvert.",
      link: "/pilgrim",
    });

    return { ok: true, dossierId };
  });
}
