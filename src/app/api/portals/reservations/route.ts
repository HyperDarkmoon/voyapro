import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";
import { readDatabase } from "@/lib/server/repository";

const schema = z.object({
  hotelId: z.string().min(1).max(100),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  roomType: z.enum(["double", "triple", "quad"]).default("double"),
  travellers: z.number().int().min(1).max(10).default(1),
}).strict();

export function GET(_request: Request) {
  return portalRoute(["client"], async (user) => {
    const db = await getDb();
    const assignment = await db.collection<{ _id: string; [key: string]: unknown }>("portal_assignments").findOne({ _id: user.id, tenantId: user.tenantId, kind: "client" });
    const client = assignment?.targetId ? await db.collection<{ _id: string; [key: string]: unknown }>("clients").findOne({ _id: assignment.targetId, tenantId: user.tenantId }) : null;
    const bookings = client
      ? (await readDatabase(user.tenantId)).bookings.filter((row) => (row as { clientId?: string; status?: string }).clientId === client._id && (row as { status?: string }).status === "draft")
      : [];
    return { bookings };
  });
}

export function POST(_request: Request) {
  return portalRoute(["client"], async (user) => {
    const input = await portalInput(_request, schema);
    if (input.checkOut <= input.checkIn) throw new PortalError("Dates invalides.", 400);
    const db = await getDb();
    const assignment = await db.collection<{ _id: string; [key: string]: unknown }>("portal_assignments").findOne({ _id: user.id, tenantId: user.tenantId, kind: "client" });
    const client = assignment?.targetId ? await db.collection<{ _id: string; [key: string]: unknown }>("clients").findOne({ _id: assignment.targetId, tenantId: user.tenantId }) : null;
    if (!client) throw new PortalError("Aucun dossier client lié.", 404);

    const database = await readDatabase(user.tenantId);
    const hotel = database.hotels.find((row) => row.id === input.hotelId);
    if (!hotel) throw new PortalError("Hôtel introuvable.", 404);

    const nights = Math.max(1, Math.round((Date.parse(input.checkOut) - Date.parse(input.checkIn)) / 86400000));
    const total = Math.round(hotel.basePrice * nights * 1000) / 1000;
    const id = randomUUID();
    const booking = {
      id,
      reference: "CLT-" + id.slice(0, 6).toUpperCase(),
      clientId: client._id,
      hotelId: input.hotelId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      roomType: input.roomType,
      travellers: input.travellers,
      status: "draft",
      total,
      paid: 0,
      createdBy: "client",
      createdAt: new Date().toISOString(),
    };
    await db.collection<{ _id: string; [key: string]: unknown }>("bookings").insertOne({ ...booking, _id: id, tenantId: user.tenantId });
    return { booking };
  });
}






