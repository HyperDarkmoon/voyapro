import { toISODate } from "./format";
import { availableRooms } from "./domain";
import { stayRestrictions } from "./hotel-pricing";
import type { Booking, Database, WaitlistEntry } from "./types";

export function getWaitlist(db: Database): WaitlistEntry[] {
  return db.waitlist ?? [];
}

/**
 * Requests that can be offered a room right now, oldest first.
 * An offer holds the rooms for the requests behind it, so two guests are not
 * promised the same last room. Nothing is removed from the real inventory
 * until the request becomes a booking.
 */
export function offeredWaitlistIds(db: Database, hotelId: string, today = toISODate(new Date())): Set<string> {
  const queue = getWaitlist(db)
    .filter((entry) => entry.hotelId === hotelId && entry.status === "waiting" && entry.checkOut > today)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const held: Booking[] = [];
  const offered = new Set<string>();
  for (const entry of queue) {
    const hotel = db.hotels.find((item) => item.id === hotelId);
    if (!hotel) continue;
    if (stayRestrictions(hotel, entry.checkIn, entry.checkOut, entry.roomTypeId).length) continue;
    const view: Database = { ...db, bookings: [...db.bookings, ...held] };
    const free = availableRooms(view, hotelId, entry.checkIn, entry.checkOut, undefined, entry.roomTypeId);
    if (free < entry.rooms) continue;
    offered.add(entry.id);
    held.push({
      id: `hold_${entry.id}`,
      reference: "",
      clientId: entry.clientId,
      hotelId,
      agencyId: entry.agencyId,
      checkIn: entry.checkIn,
      checkOut: entry.checkOut,
      guests: entry.guests,
      rooms: entry.rooms,
      status: "pending",
      roomTypeId: entry.roomTypeId,
      nightlyRate: entry.nightlyRate,
      nightlyRates: entry.nightlyRates,
      subtotal: entry.subtotal,
      taxes: entry.taxes,
      total: entry.total,
      paid: 0,
      channel: entry.channel,
      notes: "",
      createdAt: entry.createdAt,
      cancellation: null,
    });
  }
  return offered;
}
