import { randomUUID } from "node:crypto";
import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { findAssignment, PortalError } from "@/lib/server/portal-data";
import type { AuthUser } from "@/lib/auth";
import {
  mutateWorkspace,
  readDatabase,
} from "@/lib/server/repository";
import type { Booking } from "@/lib/types";

const schema = z.object({
  hotelId: z.string().min(1).max(100),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  roomType: z.enum(["double", "triple", "quad"]).default("double"),
  travellers: z.number().int().min(1).max(10).default(1),
}).strict();

async function clientFor(user: AuthUser) {
  const assignment = await findAssignment(user.id, user.tenantId, "client");
  if (!assignment?.targetId) return null;
  const database = await readDatabase(user.tenantId);
  return database.clients.find((row) => row.id === assignment.targetId) ?? null;
}

export function GET() {
  return portalRoute(["client"], async (user) => {
    const client = await clientFor(user);
    const bookings = client
      ? (await readDatabase(user.tenantId)).bookings.filter(
          (row) => row.clientId === client.id && row.status === "pending",
        )
      : [];
    return { bookings };
  });
}

export function POST(request: Request) {
  return portalRoute(["client"], async (user) => {
    const input = await portalInput(request, schema);
    if (input.checkOut <= input.checkIn)
      throw new PortalError("Dates invalides.", 400);
    const client = await clientFor(user);
    if (!client) throw new PortalError("Aucun dossier client lié.", 404);

    const database = await readDatabase(user.tenantId);
    const hotel = database.hotels.find((row) => row.id === input.hotelId);
    if (!hotel) throw new PortalError("Hôtel introuvable.", 404);

    const nights = Math.max(
      1,
      Math.round(
        (Date.parse(input.checkOut) - Date.parse(input.checkIn)) / 86400000,
      ),
    );
    const id = randomUUID();
    const total = Math.round(hotel.basePrice * nights * 1000) / 1000;
    const booking: Booking = {
      id,
      reference: "CLT-" + id.replace(/-/g, "").slice(0, 8).toUpperCase(),
      clientId: client.id,
      hotelId: input.hotelId,
      agencyId: null,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.travellers,
      rooms: 1,
      status: "pending",
      roomTypeId: null,
      roomTypeName: "",
      nightlyRate: hotel.basePrice,
      nightlyRates: Array.from({ length: nights }, () => hotel.basePrice),
      subtotal: total,
      taxes: 0,
      total,
      paid: 0,
      channel: "direct",
      notes: `Demande client · ${input.roomType}`,
      createdAt: new Date().toISOString(),
      cancellation: null,
    };

    await mutateWorkspace(user.tenantId, (snapshot) => ({
      ...snapshot,
      bookings: [booking, ...snapshot.bookings],
    }));

    return { booking };
  });
}
