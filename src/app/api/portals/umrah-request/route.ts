import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";

/** Fallback when a departure was created before deposit amounts existed. */
export const UMRAH_DEPOSIT_FALLBACK = 200;

interface DepartureDoc {
  _id: string;
  reference: string;
  packageName: string;
  departureDate: string;
  returnDate: string;
  makkahHotel?: string;
  madinahHotel?: string;
  transport?: string;
  depositAmount?: number;
}

export interface UmrahRequestDoc {
  _id: string;
  id: string;
  tenantId: string;
  userId: string;
  departureId: string;
  departureReference: string;
  packageName: string;
  departureDate: string;
  returnDate: string;
  traveller: {
    fullName: string;
    passportNumber: string;
    emergencyContact: string;
    phone: string;
    birthDate: string;
  };
  roomType: "double" | "triple" | "quad";
  travellers: number;
  notes: string;
  depositAmount: number;
  depositPaid?: number;
  depositPaidAt?: string;
  depositSessionId?: string;
  status: "pending_payment" | "pending" | "approved" | "rejected";
  dossierId?: string;
  rejectionReason?: string;
  createdAt: string;
}

const optionalDate = z.union([z.iso.date(), z.literal("")]);

const schema = z
  .object({
    departureId: z.string().min(1).max(100),
    fullName: z.string().trim().min(2).max(200),
    passportNumber: z.string().trim().min(4).max(60),
    emergencyContact: z.string().trim().min(2).max(200),
    phone: z.string().trim().max(40).default(""),
    birthDate: optionalDate.default(""),
    roomType: z.enum(["double", "triple", "quad"]).default("double"),
    travellers: z.number().int().min(1).max(8).default(1),
    notes: z.string().trim().max(500).default(""),
  })
  .strict();

export function GET() {
  return portalRoute(["client"], async (user) => {
    const db = await getDb();
    const rows = await db
      .collection<UmrahRequestDoc>("umrah_registration_requests")
      .find({ tenantId: user.tenantId, userId: user.id })
      .sort({ createdAt: -1 })
      .toArray();
    return {
      requests: rows.map(({ _id, tenantId, ...rest }) => ({ ...rest, id: rest.id ?? _id })),
    };
  });
}

export function POST(request: Request) {
  return portalRoute(["client"], async (user) => {
    const input = await portalInput(request, schema);
    const db = await getDb();
    const collection =
      db.collection<UmrahRequestDoc>("umrah_registration_requests");

    const departure = (await db
      .collection<DepartureDoc>("umrah_departures")
      .findOne({
        _id: input.departureId,
        tenantId: user.tenantId,
        status: { $in: ["confirmed", "travelling"] },
      })) as DepartureDoc | null;
    if (!departure) throw new PortalError("Départ introuvable.", 404);

    const existing = (await collection.findOne({
      tenantId: user.tenantId,
      userId: user.id,
      departureId: input.departureId,
      status: { $in: ["pending_payment", "pending"] },
    })) as UmrahRequestDoc | null;
    if (existing) {
      if (existing.status === "pending_payment") {
        const { _id, tenantId, ...rest } = existing;
        return {
          request: rest,
          deposit: existing.depositAmount ?? UMRAH_DEPOSIT_FALLBACK,
          resumed: true,
        };
      }
      throw new PortalError(
        "Une demande est déjà en cours pour ce départ.",
        409,
      );
    }

    const depositAmount = Math.max(
      1,
      Number(departure.depositAmount) || UMRAH_DEPOSIT_FALLBACK,
    );
    const id = randomUUID();
    const record: UmrahRequestDoc = {
      _id: id,
      id,
      tenantId: user.tenantId,
      userId: user.id,
      departureId: departure._id,
      departureReference: departure.reference,
      packageName: departure.packageName,
      departureDate: departure.departureDate,
      returnDate: departure.returnDate,
      traveller: {
        fullName: input.fullName,
        passportNumber: input.passportNumber,
        emergencyContact: input.emergencyContact,
        phone: input.phone,
        birthDate: input.birthDate,
      },
      roomType: input.roomType,
      travellers: input.travellers,
      notes: input.notes,
      depositAmount,
      status: "pending_payment",
      createdAt: new Date().toISOString(),
    };
    await collection.insertOne(record);

    const { _id, tenantId, ...publicRequest } = record;
    return { request: publicRequest, deposit: depositAmount };
  });
}

/** Used by the checkout route and the payment return handler. */
export async function findDepositRequest(id: string, tenantId: string) {
  const db = await getDb();
  return (await db
    .collection<UmrahRequestDoc>("umrah_registration_requests")
    .findOne({ _id: id, tenantId })) as UmrahRequestDoc | null;
}
