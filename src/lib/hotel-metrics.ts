import { addDays, parseDate, toISODate } from "./format";
import { dayInventory, isBookingActive, stayNights, type DayInventory } from "./hotel-inventory";
import type { Booking, Database, Hotel, ISODate } from "./types";

/** Average month length used to prorate fixed monthly costs. */
const DAYS_PER_MONTH = 30.4375;

export type MetricsPeriodKind = "past30" | "next30";

export interface MetricsPeriod {
  kind: MetricsPeriodKind;
  /** Inclusive. */
  from: ISODate;
  /** Exclusive. */
  to: ISODate;
  days: number;
  label: string;
}

export function metricsPeriod(kind: MetricsPeriodKind, now = new Date()): MetricsPeriod {
  const today = parseDate(toISODate(now));
  return kind === "past30"
    ? { kind, from: toISODate(addDays(today, -30)), to: toISODate(today), days: 30, label: "30 derniers jours" }
    : { kind, from: toISODate(today), to: toISODate(addDays(today, 30)), days: 30, label: "30 prochains jours" };
}

const ratio = (value: number, base: number) => (base > 0 && Number.isFinite(value) ? value / base : 0);

/** Room revenue of one night, excluding VAT, from the booking price snapshot. */
function nightRevenue(booking: Booking, index: number, nights: number): number {
  const rate = booking.nightlyRates?.length === nights ? booking.nightlyRates[index] : undefined;
  if (rate !== undefined && Number.isFinite(rate)) return rate * booking.rooms;
  return nights > 0 ? booking.subtotal / nights : 0;
}

export interface HotelCosts {
  hasProfile: boolean;
  variable: number;
  housekeeping: number;
  fixed: number;
  total: number;
  grossMargin: number;
  /** Gross margin over room revenue. */
  marginRate: number;
}

export interface HotelPerformance {
  period: MetricsPeriod;
  occupancy: number;
  /** Average Daily Rate = room revenue / occupied room nights. */
  adr: number;
  /** Revenue per available room = room revenue / available room nights. */
  revpar: number;
  /** Average length of stay = nights / stays arriving in the period. */
  alos: number;
  cancellationRate: number;
  roomRevenue: number;
  roomNightsSold: number;
  roomNightsAvailable: number;
  /** Active stays arriving in the period. */
  stays: number;
  cancelled: number;
  /** Bookings arriving in the period, whatever their status. */
  bookingsConsidered: number;
  costs: HotelCosts;
}

/**
 * Operating KPIs of one hotel over `[period.from, period.to)`. Revenue is the
 * room revenue excluding VAT, attributed night by night. Available room nights
 * exclude blocked rooms (out-of-order rooms are not for sale). Costs are an
 * operational estimate from the hotel cost profile, not accounting figures.
 */
export function hotelPerformanceMetrics(db: Database, hotel: Hotel, period: MetricsPeriod): HotelPerformance {
  let roomNightsSold = 0;
  let roomRevenue = 0;
  const hotelBookings = db.bookings.filter((booking) => booking.hotelId === hotel.id);

  for (const booking of hotelBookings) {
    if (!isBookingActive(booking)) continue;
    const nights = stayNights(booking.checkIn, booking.checkOut);
    nights.forEach((night, index) => {
      if (night < period.from || night >= period.to) return;
      roomNightsSold += booking.rooms;
      roomRevenue += nightRevenue(booking, index, nights.length);
    });
  }

  let roomNightsAvailable = 0;
  const start = parseDate(period.from);
  for (let index = 0; index < period.days; index += 1) {
    const day = dayInventory(db, hotel, toISODate(addDays(start, index)));
    roomNightsAvailable += Math.max(0, day.capacity - day.blocked);
  }

  const arrivals = hotelBookings.filter((booking) => booking.checkIn >= period.from && booking.checkIn < period.to);
  const stays = arrivals.filter(isBookingActive);
  const stayNightsTotal = stays.reduce((sum, booking) => sum + stayNights(booking.checkIn, booking.checkOut).length, 0);
  const cancelled = arrivals.filter((booking) => booking.status === "cancelled").length;

  const profile = hotel.costProfile;
  const variable = roomNightsSold * (profile?.variableCostPerOccupiedRoom ?? 0);
  const housekeeping = stays.length * (profile?.housekeepingCostPerStay ?? 0);
  const fixed = ((profile?.fixedMonthlyCost ?? 0) * period.days) / DAYS_PER_MONTH;
  const total = variable + housekeeping + fixed;
  const revenue = Math.round(roomRevenue);

  return {
    period,
    occupancy: Math.min(1, ratio(roomNightsSold, roomNightsAvailable)),
    adr: Math.round(ratio(roomRevenue, roomNightsSold)),
    revpar: Math.round(ratio(roomRevenue, roomNightsAvailable)),
    alos: Math.round(ratio(stayNightsTotal, stays.length) * 10) / 10,
    cancellationRate: ratio(cancelled, arrivals.length),
    roomRevenue: revenue,
    roomNightsSold,
    roomNightsAvailable,
    stays: stays.length,
    cancelled,
    bookingsConsidered: arrivals.length,
    costs: {
      hasProfile: Boolean(profile),
      variable: Math.round(variable),
      housekeeping: Math.round(housekeeping),
      fixed: Math.round(fixed),
      total: Math.round(total),
      grossMargin: Math.round(roomRevenue - total),
      marginRate: ratio(roomRevenue - total, roomRevenue),
    },
  };
}

export type OccupancyLevel = "low" | "normal" | "high" | "full";

export const OCCUPANCY_LEVELS: Record<OccupancyLevel, { label: string; tone: "info" | "success" | "warning" | "danger" }> = {
  low: { label: "Faible occupation", tone: "info" },
  normal: { label: "Normal", tone: "success" },
  high: { label: "Presque complet", tone: "warning" },
  full: { label: "Complet", tone: "danger" },
};

/** Thresholds shared by the hotel list and the availability calendar. */
export function occupancyLevel(day: Pick<DayInventory, "free" | "capacity" | "occupancy">): OccupancyLevel {
  if (day.capacity > 0 && day.free === 0) return "full";
  if (day.occupancy >= 0.85) return "high";
  if (day.occupancy < 0.4) return "low";
  return "normal";
}
