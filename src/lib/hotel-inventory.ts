import { addDays, daysBetween, formatDate, parseDate, toISODate } from "./format";
import type { Booking, Database, Hotel, HotelBlockout, HotelBlockoutType, HotelRoomType, ISODate } from "./types";

/* ------------------------------------------------------------------ */
/* Room types & normalisation                                          */
/* ------------------------------------------------------------------ */

/** Identifier of the virtual category exposed by hotels without room types. */
export const DEFAULT_ROOM_TYPE_ID = "rt_standard";
/** Guests per room on hotels without room types (historical rule). */
export const DEFAULT_MAX_GUESTS = 4;

export const BLOCKOUT_TYPES: Record<HotelBlockoutType, { label: string }> = {
  maintenance: { label: "Maintenance" },
  renovation: { label: "Rénovation" },
  out_of_order: { label: "Hors service" },
  owner_use: { label: "Usage propriétaire" },
  other: { label: "Autre" },
};

export function isBookingActive(booking: Booking): boolean {
  return booking.status !== "cancelled" && booking.status !== "no_show";
}

export function hasRoomTypes(hotel: Hotel): boolean {
  return Array.isArray(hotel.roomTypes) && hotel.roomTypes.length > 0;
}

/** Real categories, or one virtual "Standard" built from `roomsTotal` and `basePrice`. */
export function getHotelRoomTypes(hotel: Hotel): HotelRoomType[] {
  if (hotel.roomTypes && hotel.roomTypes.length > 0) return hotel.roomTypes;
  return [
    {
      id: DEFAULT_ROOM_TYPE_ID,
      name: "Standard",
      code: "STD",
      inventory: Math.max(0, hotel.roomsTotal),
      maxGuests: DEFAULT_MAX_GUESTS,
      basePrice: hotel.basePrice,
      description: "Catégorie unique de l’établissement.",
      amenities: [],
      active: true,
    },
  ];
}

export function getHotelBlockouts(hotel: Hotel): HotelBlockout[] {
  return hotel.blockouts ?? [];
}

/** Category a booking or block-out consumes; `null` means the hotel-wide pool. */
export function resolveRoomTypeId(hotel: Hotel, roomTypeId: string | null | undefined): string | null {
  if (!roomTypeId || !hotel.roomTypes?.length) return null;
  return hotel.roomTypes.some((type) => type.id === roomTypeId) ? roomTypeId : null;
}

export function findRoomType(hotel: Hotel, roomTypeId: string | null | undefined): HotelRoomType | null {
  const key = resolveRoomTypeId(hotel, roomTypeId);
  return key ? (hotel.roomTypes?.find((type) => type.id === key) ?? null) : null;
}

/** Rooms that can be sold: inventory of active categories. */
export function sellableInventory(hotel: Hotel): number {
  return getHotelRoomTypes(hotel)
    .filter((type) => type.active)
    .reduce((sum, type) => sum + Math.max(0, type.inventory), 0);
}

/** Lowest active rack rate, used for "à partir de" displays. */
export function hotelFromPrice(hotel: Hotel): number {
  const prices = getHotelRoomTypes(hotel)
    .filter((type) => type.active && type.inventory > 0)
    .map((type) => type.basePrice);
  return prices.length ? Math.min(...prices) : hotel.basePrice;
}

/** Nights of a stay: `checkIn` included, `checkOut` excluded. */
export function stayNights(checkIn: ISODate, checkOut: ISODate): ISODate[] {
  const count = Math.max(0, daysBetween(checkIn, checkOut));
  const start = parseDate(checkIn);
  return Array.from({ length: count }, (_, index) => toISODate(addDays(start, index)));
}

/* ------------------------------------------------------------------ */
/* Availability engine                                                 */
/* ------------------------------------------------------------------ */

export interface InventoryOptions {
  excludeBookingId?: string;
  excludeBlockoutId?: string;
}

interface TypeTally {
  type: HotelRoomType;
  sold: number;
  blocked: number;
}

interface DayTally {
  types: TypeTally[];
  /** Historical bookings and block-outs without a category draw on the shared pool. */
  poolSold: number;
  poolBlocked: number;
}

function tallyDay(db: Database, hotel: Hotel, date: ISODate, options: InventoryOptions): DayTally {
  const types = getHotelRoomTypes(hotel).map((type) => ({ type, sold: 0, blocked: 0 }));
  const tally: DayTally = { types, poolSold: 0, poolBlocked: 0 };

  for (const booking of db.bookings) {
    if (
      booking.hotelId !== hotel.id ||
      booking.id === options.excludeBookingId ||
      !isBookingActive(booking) ||
      booking.checkIn > date ||
      booking.checkOut <= date
    ) {
      continue;
    }
    const key = resolveRoomTypeId(hotel, booking.roomTypeId);
    const row = key ? types.find((item) => item.type.id === key) : undefined;
    if (row) row.sold += booking.rooms;
    else tally.poolSold += booking.rooms;
  }

  for (const blockout of getHotelBlockouts(hotel)) {
    if (blockout.id === options.excludeBlockoutId || blockout.startDate > date || blockout.endDate <= date) continue;
    const key = resolveRoomTypeId(hotel, blockout.roomTypeId);
    const row = key ? types.find((item) => item.type.id === key) : undefined;
    if (row) row.blocked += blockout.rooms;
    else tally.poolBlocked += blockout.rooms;
  }

  return tally;
}

export interface RoomTypeDay {
  roomTypeId: string;
  name: string;
  inventory: number;
  sold: number;
  blocked: number;
  /** Rooms of this category still sellable, capped by the hotel-wide free pool. */
  free: number;
}

export interface DayInventory {
  date: ISODate;
  /** Sellable rooms (active categories). */
  capacity: number;
  sold: number;
  blocked: number;
  free: number;
  /** Sold rooms over rooms available for sale (capacity minus blocked rooms). */
  occupancy: number;
  byType: RoomTypeDay[];
}

/**
 * Real availability of one night:
 * free = inventory − active bookings − blocked rooms.
 * A category can never sell more than its own inventory, and the hotel never
 * sells more than its total: historical bookings without a category consume
 * the shared pool, which caps every category.
 */
export function dayInventory(db: Database, hotel: Hotel, date: ISODate, options: InventoryOptions = {}): DayInventory {
  const tally = tallyDay(db, hotel, date, options);
  let typeFree = 0;
  let capacity = 0;
  let sold = tally.poolSold;
  let blocked = tally.poolBlocked;

  const rows = tally.types.map(({ type, sold: typeSold, blocked: typeBlocked }) => {
    const free = type.active ? Math.max(0, type.inventory - typeSold - typeBlocked) : 0;
    typeFree += free;
    sold += typeSold;
    if (type.active) {
      capacity += Math.max(0, type.inventory);
      blocked += typeBlocked;
    }
    return { type, typeSold, typeBlocked, free };
  });

  const free = Math.max(0, typeFree - tally.poolSold - tally.poolBlocked);
  const sellable = capacity - blocked;
  const occupancy = sellable > 0 ? Math.min(1, sold / sellable) : sold > 0 ? 1 : 0;

  return {
    date,
    capacity,
    sold,
    blocked,
    free,
    occupancy,
    byType: rows.map((row) => ({
      roomTypeId: row.type.id,
      name: row.type.name,
      inventory: row.type.inventory,
      sold: row.typeSold,
      blocked: row.typeBlocked,
      free: Math.min(row.free, free),
    })),
  };
}

/**
 * Smallest number of rooms free over every night of the stay, for one category
 * (`roomTypeId`) or for the hotel-wide pool (`null`, historical behaviour).
 */
export function availableRoomsForRoomType(
  db: Database,
  hotel: Hotel,
  roomTypeId: string | null,
  checkIn: ISODate,
  checkOut: ISODate,
  options: InventoryOptions = {},
): number {
  const key = resolveRoomTypeId(hotel, roomTypeId);
  const nights = stayNights(checkIn, checkOut);
  if (!nights.length) {
    if (!key) return sellableInventory(hotel);
    const type = findRoomType(hotel, key);
    return type?.active ? type.inventory : 0;
  }
  let available = Number.POSITIVE_INFINITY;
  for (const night of nights) {
    const day = dayInventory(db, hotel, night, options);
    const free = key ? (day.byType.find((row) => row.roomTypeId === key)?.free ?? 0) : day.free;
    available = Math.min(available, free);
  }
  return Math.max(0, available);
}

/** Largest single booking possible: one category per booking on hotels with room types. */
export function maxBookableRooms(
  db: Database,
  hotel: Hotel,
  checkIn: ISODate,
  checkOut: ISODate,
  excludeBookingId?: string,
): number {
  if (!hasRoomTypes(hotel)) {
    return availableRoomsForRoomType(db, hotel, null, checkIn, checkOut, { excludeBookingId });
  }
  return getHotelRoomTypes(hotel)
    .filter((type) => type.active)
    .reduce(
      (best, type) =>
        Math.max(best, availableRoomsForRoomType(db, hotel, type.id, checkIn, checkOut, { excludeBookingId })),
      0,
    );
}

/** Rooms blocked on a night, for one category or for the whole hotel when `roomTypeId` is omitted. */
export function blockedRoomsOn(hotel: Hotel, date: ISODate, roomTypeId?: string | null): number {
  return getHotelBlockouts(hotel)
    .filter((blockout) => blockout.startDate <= date && blockout.endDate > date)
    .filter((blockout) => roomTypeId === undefined || resolveRoomTypeId(hotel, blockout.roomTypeId) === roomTypeId)
    .reduce((sum, blockout) => sum + blockout.rooms, 0);
}

export function inventoryCalendar(db: Database, hotel: Hotel, start: ISODate, days = 30): DayInventory[] {
  const first = parseDate(start);
  return Array.from({ length: days }, (_, index) => dayInventory(db, hotel, toISODate(addDays(first, index))));
}

/**
 * First night from `from` (whole history when `null`) on which stays and
 * block-outs no longer fit the physical inventory, inactive categories
 * included. `null` when everything fits.
 */
export function inventoryConflict(db: Database, hotel: Hotel, from: ISODate | null): string | null {
  const nights = new Set<ISODate>();
  const collect = (start: ISODate, end: ISODate) => {
    if (from !== null && end <= from) return;
    for (const night of stayNights(from !== null && start < from ? from : start, end)) nights.add(night);
  };
  for (const booking of db.bookings) {
    if (booking.hotelId === hotel.id && isBookingActive(booking)) collect(booking.checkIn, booking.checkOut);
  }
  for (const blockout of getHotelBlockouts(hotel)) collect(blockout.startDate, blockout.endDate);

  for (const night of [...nights].sort()) {
    const tally = tallyDay(db, hotel, night, {});
    let spare = 0;
    for (const { type, sold, blocked } of tally.types) {
      const left = type.inventory - sold - blocked;
      if (left < 0) {
        return `le ${formatDate(night)}, ${sold + blocked} chambre(s) « ${type.name} » sont déjà vendues ou bloquées pour ${type.inventory} en inventaire`;
      }
      spare += left;
    }
    if (tally.poolSold + tally.poolBlocked > spare) {
      return `le ${formatDate(night)}, les séjours et blocages existants dépassent la capacité de l’hôtel`;
    }
  }
  return null;
}
