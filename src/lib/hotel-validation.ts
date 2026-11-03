import { formatDate, parseDate, toISODate } from "./format";
import {
  BLOCKOUT_TYPES,
  dayInventory,
  findRoomType,
  getHotelBlockouts,
  inventoryConflict,
  stayNights,
} from "./hotel-inventory";
import type {
  Database,
  Hotel,
  HotelBlockout,
  HotelCostProfile,
  HotelLocation,
  HotelRateRule,
  HotelRoomType,
  Result,
} from "./types";

export type HotelInput = Omit<Hotel, "id" | "createdAt">;

/** Longest block-out or rate plan accepted, to keep night-by-night checks bounded. */
const MAX_PERIOD_NIGHTS = 731;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toISODate(parseDate(value)) === value;
}

function cleanList(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

/* ------------------------------------------------------------------ */
/* Room types                                                          */
/* ------------------------------------------------------------------ */

export function validateRoomTypes(types: HotelRoomType[]): Result<HotelRoomType[]> {
  const codes = new Set<string>();
  const normalized: HotelRoomType[] = [];
  for (const type of types) {
    const name = type.name.trim();
    const code = type.code.trim().toUpperCase();
    if (!name) return { ok: false, error: "Chaque type de chambre doit avoir un nom." };
    if (!code) return { ok: false, error: `Renseignez le code du type « ${name} ».` };
    if (codes.has(code)) return { ok: false, error: `Le code ${code} est utilisé par deux types de chambre.` };
    codes.add(code);
    if (!Number.isInteger(type.inventory) || type.inventory < 0) {
      return { ok: false, error: `L’inventaire de « ${name} » doit être un nombre entier positif ou nul.` };
    }
    if (!Number.isInteger(type.maxGuests) || type.maxGuests < 1) {
      return { ok: false, error: `La capacité de « ${name} » doit être d’au moins 1 voyageur.` };
    }
    if (type.maxGuests > 12) return { ok: false, error: `La capacité de « ${name} » ne peut pas dépasser 12 voyageurs.` };
    if (!isFiniteNumber(type.basePrice) || type.basePrice < 0) {
      return { ok: false, error: `Le prix de « ${name} » ne peut pas être négatif.` };
    }
    normalized.push({
      ...type,
      name,
      code,
      description: type.description.trim(),
      amenities: cleanList(type.amenities),
      basePrice: Math.round(type.basePrice * 100) / 100,
    });
  }
  if (normalized.reduce((sum, type) => sum + type.inventory, 0) < 1) {
    return { ok: false, error: "L’inventaire total des types de chambres doit être supérieur à 0." };
  }
  return { ok: true, data: normalized };
}

/* ------------------------------------------------------------------ */
/* Rate plans                                                          */
/* ------------------------------------------------------------------ */

export function validateRateRule(hotel: Hotel, rule: HotelRateRule): Result<HotelRateRule> {
  const name = rule.name.trim();
  if (!name) return { ok: false, error: "Nommez le plan tarifaire." };
  if (!isIsoDate(rule.startDate) || !isIsoDate(rule.endDate)) {
    return { ok: false, error: "Les dates du plan tarifaire sont invalides." };
  }
  if (rule.endDate < rule.startDate) {
    return { ok: false, error: "La date de fin doit être égale ou postérieure à la date de début." };
  }
  if (stayNights(rule.startDate, rule.endDate).length > MAX_PERIOD_NIGHTS) {
    return { ok: false, error: "Un plan tarifaire ne peut pas couvrir plus de deux ans." };
  }
  if (!Number.isInteger(rule.priority) || rule.priority < 0 || rule.priority > 100) {
    return { ok: false, error: "La priorité doit être un entier entre 0 et 100." };
  }
  const days = Array.from(new Set(rule.daysOfWeek)).sort((a, b) => a - b);
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    return { ok: false, error: "Jours de la semaine invalides." };
  }
  if (rule.mode !== "fixed" && rule.mode !== "percentage") {
    return { ok: false, error: "Mode de tarification inconnu." };
  }
  if (!isFiniteNumber(rule.value)) return { ok: false, error: "Saisissez une valeur de tarif valide." };
  if (rule.mode === "fixed" && rule.value < 0) return { ok: false, error: "Le prix fixe ne peut pas être négatif." };
  if (rule.mode === "percentage" && (rule.value < -90 || rule.value > 300)) {
    return { ok: false, error: "L’ajustement doit être compris entre −90 % et +300 %." };
  }
  if (rule.minStay !== null && (!Number.isInteger(rule.minStay) || rule.minStay < 1 || rule.minStay > 30)) {
    return { ok: false, error: "Le séjour minimum doit être compris entre 1 et 30 nuits." };
  }
  if (rule.roomTypeId && !findRoomType(hotel, rule.roomTypeId)) {
    return { ok: false, error: "Le type de chambre ciblé par ce plan n’existe pas." };
  }
  return {
    ok: true,
    data: { ...rule, name, daysOfWeek: days, roomTypeId: rule.roomTypeId || null },
  };
}

/* ------------------------------------------------------------------ */
/* Block-outs                                                          */
/* ------------------------------------------------------------------ */

function validateBlockoutShape(hotel: Hotel, blockout: HotelBlockout): Result<HotelBlockout> {
  if (!isIsoDate(blockout.startDate) || !isIsoDate(blockout.endDate)) {
    return { ok: false, error: "Les dates du blocage sont invalides." };
  }
  if (blockout.endDate <= blockout.startDate) {
    return { ok: false, error: "La remise en service doit être postérieure au début du blocage." };
  }
  if (stayNights(blockout.startDate, blockout.endDate).length > MAX_PERIOD_NIGHTS) {
    return { ok: false, error: "Un blocage ne peut pas dépasser deux ans." };
  }
  if (!Number.isInteger(blockout.rooms) || blockout.rooms < 1) {
    return { ok: false, error: "Bloquez au moins une chambre." };
  }
  if (!(blockout.type in BLOCKOUT_TYPES)) return { ok: false, error: "Motif de blocage inconnu." };
  if (blockout.roomTypeId && !findRoomType(hotel, blockout.roomTypeId)) {
    return { ok: false, error: "Le type de chambre bloqué n’existe pas." };
  }
  return {
    ok: true,
    data: {
      ...blockout,
      roomTypeId: blockout.roomTypeId || null,
      reason: blockout.reason.trim() || BLOCKOUT_TYPES[blockout.type].label,
      notes: blockout.notes.trim(),
    },
  };
}

/**
 * A block-out removes rooms that are free: rooms already sold to guests cannot
 * be taken out of service. Past nights are history and are not re-checked.
 */
export function validateBlockout(
  db: Database,
  hotel: Hotel,
  blockout: HotelBlockout,
  today = toISODate(new Date()),
): Result<HotelBlockout> {
  const shape = validateBlockoutShape(hotel, blockout);
  if (!shape.ok) return shape;
  const data = shape.data;
  const roomType = findRoomType(hotel, data.roomTypeId);
  const start = data.startDate > today ? data.startDate : today;
  for (const night of stayNights(start, data.endDate)) {
    const day = dayInventory(db, hotel, night, { excludeBlockoutId: data.id });
    const free = roomType ? (day.byType.find((row) => row.roomTypeId === roomType.id)?.free ?? 0) : day.free;
    if (data.rooms > free) {
      return {
        ok: false,
        error: `Le ${formatDate(night)}, seulement ${free} chambre${free > 1 ? "s" : ""}${roomType ? ` « ${roomType.name} »` : ""} libre${free > 1 ? "s" : ""} : réduisez le blocage ou décalez les dates.`,
      };
    }
  }
  return { ok: true, data };
}

/* ------------------------------------------------------------------ */
/* Cost profile & location                                             */
/* ------------------------------------------------------------------ */

export function validateCostProfile(profile: HotelCostProfile): Result<HotelCostProfile> {
  const values = [profile.variableCostPerOccupiedRoom, profile.housekeepingCostPerStay, profile.fixedMonthlyCost];
  if (values.some((value) => !isFiniteNumber(value) || value < 0)) {
    return { ok: false, error: "Les coûts doivent être des montants positifs ou nuls." };
  }
  return { ok: true, data: profile };
}

export function validateLocation(location: HotelLocation): Result<HotelLocation> {
  if (
    !isFiniteNumber(location.latitude) ||
    !isFiniteNumber(location.longitude) ||
    Math.abs(location.latitude) > 90 ||
    Math.abs(location.longitude) > 180
  ) {
    return { ok: false, error: "Coordonnées GPS invalides." };
  }
  return { ok: true, data: location };
}

/* ------------------------------------------------------------------ */
/* Hotel                                                               */
/* ------------------------------------------------------------------ */

function inventorySignature(hotel: Pick<Hotel, "roomsTotal" | "roomTypes" | "blockouts">): string {
  return JSON.stringify({
    rooms: hotel.roomsTotal,
    types: (hotel.roomTypes ?? []).map((type) => [type.id, type.inventory, type.active]),
    blocks: (hotel.blockouts ?? []).map((block) => [block.id, block.roomTypeId ?? null, block.startDate, block.endDate, block.rooms]),
  });
}

/**
 * Validates and normalises a hotel. Optional sections absent from `input` keep
 * their stored value, so callers that only change the status or the price never
 * erase room types, rate plans or block-outs.
 */
export function validateHotel(
  db: Database,
  input: HotelInput,
  id?: string,
  today = toISODate(new Date()),
): Result<HotelInput> {
  const existing = id ? db.hotels.find((item) => item.id === id) : undefined;
  if (id && !existing) return { ok: false, error: "Hôtel introuvable." };
  if (!input.name.trim()) return { ok: false, error: "Le nom de l’hôtel est obligatoire." };
  if (!isFiniteNumber(input.basePrice) || input.basePrice < 0) {
    return { ok: false, error: "Le tarif ne peut pas être négatif." };
  }
  if (!isFiniteNumber(input.rating) || input.rating < 0 || input.rating > 5) {
    return { ok: false, error: "La note client doit être comprise entre 0 et 5." };
  }
  if (!Number.isInteger(input.stars) || input.stars < 0 || input.stars > 7) {
    return { ok: false, error: "La catégorie doit être comprise entre 0 et 7 étoiles." };
  }

  const normalized: HotelInput = { ...input, name: input.name.trim(), amenities: cleanList(input.amenities) };

  if ("roomTypes" in input) {
    if (input.roomTypes?.length) {
      const types = validateRoomTypes(input.roomTypes);
      if (!types.ok) return types;
      normalized.roomTypes = types.data;
    } else {
      normalized.roomTypes = undefined;
    }
  }
  const roomTypes = "roomTypes" in input ? normalized.roomTypes : existing?.roomTypes;
  normalized.roomsTotal = roomTypes?.length
    ? roomTypes.reduce((sum, type) => sum + type.inventory, 0)
    : input.roomsTotal;
  if (!Number.isInteger(normalized.roomsTotal) || normalized.roomsTotal < 1) {
    return { ok: false, error: "Le nombre de chambres doit être supérieur à 0." };
  }

  const candidate: Hotel = {
    ...(existing ?? { id: "", createdAt: "" }),
    ...normalized,
  };

  if (existing) {
    const keptIds = new Set((roomTypes ?? []).map((type) => type.id));
    for (const removed of (existing.roomTypes ?? []).filter((type) => !keptIds.has(type.id))) {
      if (db.bookings.some((booking) => booking.hotelId === existing.id && booking.roomTypeId === removed.id)) {
        return {
          ok: false,
          error: `Le type « ${removed.name} » est utilisé par des réservations : désactivez-le plutôt que de le supprimer.`,
        };
      }
      if (getHotelBlockouts(candidate).some((block) => block.roomTypeId === removed.id)) {
        return { ok: false, error: `Le type « ${removed.name} » est utilisé par un blocage : supprimez d’abord le blocage.` };
      }
      if ((candidate.rateRules ?? []).some((rule) => rule.roomTypeId === removed.id)) {
        return { ok: false, error: `Le type « ${removed.name} » est ciblé par un plan tarifaire : modifiez d’abord le plan.` };
      }
    }
  }

  if (input.costProfile) {
    const profile = validateCostProfile(input.costProfile);
    if (!profile.ok) return profile;
  }
  if (input.location) {
    const location = validateLocation(input.location);
    if (!location.ok) return location;
  }
  if ("rateRules" in input) {
    const rules: HotelRateRule[] = [];
    for (const rule of input.rateRules ?? []) {
      const result = validateRateRule(candidate, rule);
      if (!result.ok) return result;
      rules.push(result.data);
    }
    normalized.rateRules = rules.length ? rules : undefined;
  }
  if ("blockouts" in input) {
    const blockouts: HotelBlockout[] = [];
    for (const blockout of input.blockouts ?? []) {
      const result = validateBlockoutShape(candidate, blockout);
      if (!result.ok) return result;
      blockouts.push(result.data);
    }
    normalized.blockouts = blockouts.length ? blockouts : undefined;
  }

  if (existing && inventorySignature(existing) !== inventorySignature({ ...existing, ...normalized })) {
    const conflict = inventoryConflict(db, { ...existing, ...normalized }, today);
    if (conflict) return { ok: false, error: `Impossible de modifier l’inventaire : ${conflict}.` };
  }

  return { ok: true, data: normalized };
}
