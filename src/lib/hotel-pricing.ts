import { daysBetween, formatDate, parseDate } from "./format";
import { getHotelRoomTypes, hasRoomTypes, resolveRoomTypeId, stayNights } from "./hotel-inventory";
import type { Hotel, HotelRateRule, ISODate } from "./types";

export const WEEKDAYS = [
  { value: 1, short: "Lun", label: "Lundi" },
  { value: 2, short: "Mar", label: "Mardi" },
  { value: 3, short: "Mer", label: "Mercredi" },
  { value: 4, short: "Jeu", label: "Jeudi" },
  { value: 5, short: "Ven", label: "Vendredi" },
  { value: 6, short: "Sam", label: "Samedi" },
  { value: 0, short: "Dim", label: "Dimanche" },
] as const;

export function getHotelRateRules(hotel: Hotel): HotelRateRule[] {
  return hotel.rateRules ?? [];
}

/** True when the rule is active and covers the night starting on `date`. */
export function ruleCoversDate(rule: HotelRateRule, date: ISODate): boolean {
  if (!rule.active || date < rule.startDate || date > rule.endDate) return false;
  return rule.daysOfWeek.length === 0 || rule.daysOfWeek.includes(parseDate(date).getDay());
}

function ruleMatchesRoomType(rule: HotelRateRule, roomTypeId: string | null): boolean {
  return !rule.roomTypeId || rule.roomTypeId === roomTypeId;
}

function compareRules(a: HotelRateRule, b: HotelRateRule): number {
  return (
    b.priority - a.priority ||
    Number(Boolean(b.roomTypeId)) - Number(Boolean(a.roomTypeId)) ||
    daysBetween(a.startDate, a.endDate) - daysBetween(b.startDate, b.endDate) ||
    Number(b.daysOfWeek.length > 0) - Number(a.daysOfWeek.length > 0) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Rule that sets the price of one night. When several rules match:
 * 1. the highest `priority` wins;
 * 2. then a rule restricted to the room type beats a hotel-wide rule;
 * 3. then the shortest date range (the most specific period);
 * 4. then a rule limited to some weekdays beats an every-day rule;
 * 5. then identifier order, so the result never depends on array order.
 * Prices never stack: only the winner applies. Without a match, the room type
 * base rate applies.
 */
export function pickRateRule(rules: HotelRateRule[], date: ISODate, roomTypeId: string | null): HotelRateRule | null {
  const matches = rules.filter((rule) => ruleMatchesRoomType(rule, roomTypeId) && ruleCoversDate(rule, date));
  return matches.sort(compareRules)[0] ?? null;
}

/** Rack rate of a category, or the hotel base price for the hotel-wide pool. */
export function roomTypeBaseRate(hotel: Hotel, roomTypeId: string | null): number {
  const key = resolveRoomTypeId(hotel, roomTypeId);
  if (!key) return hotel.basePrice;
  return getHotelRoomTypes(hotel).find((type) => type.id === key)?.basePrice ?? hotel.basePrice;
}

const money = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value * 1000) / 1000) : 0);

function applyRule(rule: HotelRateRule, base: number, hotel: Hotel): number {
  if (rule.mode === "percentage") return base * (1 + rule.value / 100);
  // A hotel-wide fixed price is the reference rate; categories keep their premium ratio.
  if (!rule.roomTypeId && hotel.basePrice > 0) return rule.value * (base / hotel.basePrice);
  return rule.value;
}

export interface NightlyRate {
  date: ISODate;
  /** Price of one room for the night, before taxes. */
  rate: number;
  baseRate: number;
  ruleId: string | null;
  ruleName: string | null;
}

export function resolveNightlyRate(hotel: Hotel, date: ISODate, roomTypeId: string | null = null): NightlyRate {
  const key = resolveRoomTypeId(hotel, roomTypeId);
  const baseRate = roomTypeBaseRate(hotel, key);
  const rule = pickRateRule(getHotelRateRules(hotel), date, key);
  return {
    date,
    rate: money(rule ? applyRule(rule, baseRate, hotel) : baseRate),
    baseRate,
    ruleId: rule?.id ?? null,
    ruleName: rule?.name ?? null,
  };
}

export function resolveStayRates(
  hotel: Hotel,
  checkIn: ISODate,
  checkOut: ISODate,
  roomTypeId: string | null = null,
): NightlyRate[] {
  return stayNights(checkIn, checkOut).map((night) => resolveNightlyRate(hotel, night, roomTypeId));
}

/* ------------------------------------------------------------------ */
/* Revenue management restrictions                                     */
/* ------------------------------------------------------------------ */

export type StayRestrictionKind = "min_stay" | "closed_to_arrival" | "closed_to_departure";

export interface StayRestriction {
  kind: StayRestrictionKind;
  ruleId: string;
  ruleName: string;
  message: string;
}

/**
 * Restrictions are cumulative, unlike prices: every active rule matching the
 * room type counts, whatever its priority. A minimum stay applies as soon as
 * one night of the stay is covered; closed-to-arrival is read on the arrival
 * date and closed-to-departure on the departure date.
 */
export function stayRestrictions(
  hotel: Hotel,
  checkIn: ISODate,
  checkOut: ISODate,
  roomTypeId: string | null = null,
): StayRestriction[] {
  const nights = stayNights(checkIn, checkOut);
  if (!nights.length) return [];
  const key = resolveRoomTypeId(hotel, roomTypeId);
  const rules = getHotelRateRules(hotel)
    .filter((rule) => ruleMatchesRoomType(rule, key))
    .sort(compareRules);
  const restrictions: StayRestriction[] = [];

  const minStay = rules
    .filter((rule) => rule.minStay !== null && rule.minStay > nights.length)
    .filter((rule) => nights.some((night) => ruleCoversDate(rule, night)))
    .sort((a, b) => (b.minStay ?? 0) - (a.minStay ?? 0))[0];
  if (minStay?.minStay) {
    restrictions.push({
      kind: "min_stay",
      ruleId: minStay.id,
      ruleName: minStay.name,
      message: `Cette période impose un séjour minimum de ${minStay.minStay} nuits.`,
    });
  }

  const arrival = rules.find((rule) => rule.closedToArrival && ruleCoversDate(rule, checkIn));
  if (arrival) {
    restrictions.push({
      kind: "closed_to_arrival",
      ruleId: arrival.id,
      ruleName: arrival.name,
      message: `Arrivées fermées le ${formatDate(checkIn)} (${arrival.name}). Choisissez une autre date d’arrivée.`,
    });
  }

  const departure = rules.find((rule) => rule.closedToDeparture && ruleCoversDate(rule, checkOut));
  if (departure) {
    restrictions.push({
      kind: "closed_to_departure",
      ruleId: departure.id,
      ruleName: departure.name,
      message: `Départs fermés le ${formatDate(checkOut)} (${departure.name}). Choisissez une autre date de départ.`,
    });
  }

  return restrictions;
}

/* ------------------------------------------------------------------ */
/* Base price changes                                                  */
/* ------------------------------------------------------------------ */

export interface PriceChangePreview {
  current: number;
  next: number;
  /** Relative change, 0.14 = +14 %. */
  variation: number;
  roomTypes: { id: string; name: string; from: number; to: number }[];
}

/**
 * New rack rates when the reference price changes. Categories move by the same
 * ratio so their premium over Standard is kept. Existing bookings are not
 * touched: they carry their own price snapshot.
 */
export function previewPriceChange(hotel: Hotel, nextPrice: number): PriceChangePreview {
  const next = Math.max(0, Math.round(nextPrice));
  const ratio = hotel.basePrice > 0 ? next / hotel.basePrice : null;
  return {
    current: hotel.basePrice,
    next,
    variation: hotel.basePrice > 0 ? (next - hotel.basePrice) / hotel.basePrice : 0,
    roomTypes:
      hasRoomTypes(hotel) && ratio !== null
        ? getHotelRoomTypes(hotel).map((type) => ({
            id: type.id,
            name: type.name,
            from: type.basePrice,
            to: Math.max(0, Math.round(type.basePrice * ratio)),
          }))
        : [],
  };
}
