import { addDays, businessDate, daysBetween, parseDate, toISODate } from "./format";
import {
  DEFAULT_MAX_GUESTS,
  availableRoomsForRoomType,
  dayInventory,
  findRoomType,
  hasRoomTypes,
  isBookingActive,
  resolveRoomTypeId,
} from "./hotel-inventory";
import { resolveStayRates, roomTypeBaseRate, stayRestrictions, type NightlyRate } from "./hotel-pricing";
import type {
  Agency,
  AgencyStatus,
  Booking,
  BookingStatus,
  Client,
  Database,
  Hotel,
  HotelRoomType,
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  Result,
} from "./types";

export { isBookingActive };

/* ------------------------------------------------------------------ */
/* Business constants                                                  */
/* ------------------------------------------------------------------ */

/** Tunisian hospitality VAT applied on top of the room subtotal. */
export const VAT_RATE = 0.1;
/** TND uses three fractional digits. */
export const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 1000) / 1000;
/** Rooms are considered sellable until this many rooms are left. */
export const LOW_AVAILABILITY_THRESHOLD = 3;
/** Deposit requested to confirm a reservation. */
export const DEPOSIT_RATE = 0.3;
/** Free cancellation window, in hours before check-in. */
export const FREE_CANCELLATION_HOURS = 48;
export const PARTIAL_CANCELLATION_HOURS = 24;

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone; description: string }> = {
  pending: { label: "En attente", tone: "warning", description: "Option posée, en attente de confirmation ou d’acompte." },
  confirmed: { label: "Confirmée", tone: "info", description: "Réservation validée, le client est attendu." },
  checked_in: { label: "En séjour", tone: "brand", description: "Le client est actuellement à l’hôtel." },
  checked_out: { label: "Terminée", tone: "success", description: "Séjour terminé, facture à solder si besoin." },
  cancelled: { label: "Annulée", tone: "danger", description: "Réservation annulée, remboursement éventuel." },
  no_show: { label: "No-show", tone: "neutral", description: "Le client ne s’est pas présenté." },
};

export const PAYMENT_METHODS: Record<string, { label: string; icon: string }> = {
  card: { label: "Carte bancaire", icon: "💳" },
  cash: { label: "Espèces", icon: "💵" },
  transfer: { label: "Virement", icon: "🏦" },
  agency_credit: { label: "Crédit agence", icon: "🤝" },
};

export const AGENCY_STATUS: Record<AgencyStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  pending: { label: "En validation", tone: "warning" },
  suspended: { label: "Suspendue", tone: "danger" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  draft: { label: "Brouillon", tone: "neutral" },
  sent: { label: "Envoyée", tone: "info" },
  paid: { label: "Payée", tone: "success" },
  overdue: { label: "En retard", tone: "danger" },
  cancelled: { label: "Annulée", tone: "neutral" },
};

export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = ["pending", "confirmed", "checked_in", "checked_out"];

/* ------------------------------------------------------------------ */
/* Pricing                                                             */
/* ------------------------------------------------------------------ */

export interface Quote {
  nights: number;
  /** Average price of one room night. Kept unrounded so `nightlyRate × room nights` equals the subtotal. */
  nightlyRate: number;
  subtotal: number;
  taxes: number;
  total: number;
  deposit: number;
  /** Price of each night for one room, with the rate rule that set it. */
  breakdown: NightlyRate[];
  roomTypeId: string | null;
}

/** Prices every night of the stay with the rate plans, then applies VAT. */
export function quoteStay(
  hotel: Hotel,
  checkIn: string,
  checkOut: string,
  rooms: number,
  roomTypeId: string | null = null,
): Quote {
  const key = resolveRoomTypeId(hotel, roomTypeId);
  const breakdown = resolveStayRates(hotel, checkIn, checkOut, key);
  const nights = breakdown.length;
  const roomCount = Number.isFinite(rooms) && rooms > 0 ? rooms : 0;
  const perRoom = breakdown.reduce((sum, night) => sum + night.rate, 0);
  const subtotal = roundMoney(perRoom * roomCount);
  const taxes = roundMoney(subtotal * VAT_RATE);
  const total = subtotal + taxes;
  const roomNights = nights * roomCount;
  return {
    nights,
    nightlyRate: roomNights > 0 ? Math.round((subtotal / roomNights) * 10_000) / 10_000 : roomTypeBaseRate(hotel, key),
    subtotal,
    taxes,
    total,
    deposit: Math.round(total * DEPOSIT_RATE),
    breakdown,
    roomTypeId: key,
  };
}

/* ------------------------------------------------------------------ */
/* Availability                                                        */
/* ------------------------------------------------------------------ */

export function roomsOccupiedOn(db: Database, hotelId: string, date: string): number {
  return db.bookings
    .filter(
      (booking) =>
        booking.hotelId === hotelId &&
        isBookingActive(booking) &&
        booking.checkIn <= date &&
        booking.checkOut > date,
    )
    .reduce((sum, booking) => sum + booking.rooms, 0);
}

/**
 * Smallest number of free rooms over the requested range, net of block-outs.
 * With `roomTypeId`, the category inventory applies; without it, the hotel-wide
 * capacity applies (historical bookings).
 */
export function availableRooms(
  db: Database,
  hotelId: string,
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string,
  roomTypeId: string | null = null,
): number {
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return 0;
  return availableRoomsForRoomType(db, hotel, roomTypeId, checkIn, checkOut, { excludeBookingId });
}

export function occupancyRate(db: Database, date = toISODate(new Date())): number {
  let sellable = 0;
  let occupied = 0;
  for (const hotel of db.hotels.filter((item) => item.status === "active")) {
    const day = dayInventory(db, hotel, date);
    sellable += Math.max(0, day.capacity - day.blocked);
    occupied += day.sold;
  }
  if (!sellable) return 0;
  return Math.min(1, occupied / sellable);
}

/* ------------------------------------------------------------------ */
/* Booking validation & lifecycle                                      */
/* ------------------------------------------------------------------ */

export interface BookingDraft {
  clientId: string;
  hotelId: string;
  agencyId: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  channel: Booking["channel"];
  notes: string;
  /** Required on hotels with room types, except to keep a historical booking unassigned. */
  roomTypeId?: string | null;
}

export function validateBooking(
  db: Database,
  draft: BookingDraft,
  excludeBookingId?: string,
): Result<{ hotel: Hotel; quote: Quote; agency: Agency | null; roomType: HotelRoomType | null }> {
  const client = db.clients.find((item) => item.id === draft.clientId);
  if (!client) return { ok: false, error: "Sélectionnez un client." };

  const hotel = db.hotels.find((item) => item.id === draft.hotelId);
  if (!hotel) return { ok: false, error: "Sélectionnez un hôtel." };
  if (hotel.status !== "active") return { ok: false, error: "Cet hôtel n’est pas ouvert à la réservation." };

  if (!draft.checkIn || !draft.checkOut) {
    return { ok: false, error: "Renseignez les dates d’arrivée et de départ." };
  }

  const nights = daysBetween(draft.checkIn, draft.checkOut);
  if (nights <= 0) return { ok: false, error: "La date de départ doit être après la date d’arrivée." };

  if (!Number.isFinite(draft.rooms) || draft.rooms < 1) {
    return { ok: false, error: "Réservez au moins une chambre." };
  }
  if (!Number.isFinite(draft.guests) || draft.guests < 1) {
    return { ok: false, error: "Indiquez au moins un voyageur." };
  }

  const existing = excludeBookingId ? db.bookings.find((item) => item.id === excludeBookingId) : undefined;
  const sameHotel = existing?.hotelId === hotel.id;
  const roomType = findRoomType(hotel, draft.roomTypeId);
  const roomTypeId = roomType?.id ?? null;
  if (draft.roomTypeId && hasRoomTypes(hotel) && !roomType) {
    return { ok: false, error: "Ce type de chambre n’existe pas dans cet hôtel." };
  }
  // An edit that keeps the dates, hotel and category and does not add rooms cannot overbook.
  const unchangedStay =
    !!existing &&
    sameHotel &&
    existing.checkIn === draft.checkIn &&
    existing.checkOut === draft.checkOut &&
    resolveRoomTypeId(hotel, existing.roomTypeId) === roomTypeId;
  const holdsInventory = unchangedStay && !!existing && isBookingActive(existing) && draft.rooms <= existing.rooms;

  if (hasRoomTypes(hotel) && !roomType) {
    const historical = sameHotel && !!existing && !resolveRoomTypeId(hotel, existing.roomTypeId);
    if (!historical) return { ok: false, error: "Choisissez un type de chambre." };
  }
  if (roomType && !roomType.active && !holdsInventory) {
    return { ok: false, error: `La catégorie « ${roomType.name} » est fermée à la vente.` };
  }

  const maxGuests = roomType?.maxGuests ?? DEFAULT_MAX_GUESTS;
  if (draft.guests > draft.rooms * maxGuests) {
    return {
      ok: false,
      error: roomType
        ? `Capacité dépassée : ${maxGuests} personne${maxGuests > 1 ? "s" : ""} maximum par chambre « ${roomType.name} ».`
        : "Capacité dépassée : 4 personnes maximum par chambre.",
    };
  }

  if (!unchangedStay) {
    const restriction = stayRestrictions(hotel, draft.checkIn, draft.checkOut, roomTypeId)[0];
    if (restriction) return { ok: false, error: restriction.message };
  }

  if (!holdsInventory) {
    const free = availableRooms(db, hotel.id, draft.checkIn, draft.checkOut, excludeBookingId, roomTypeId);
    if (draft.rooms > free) {
      const label = roomType ? ` « ${roomType.name} »` : "";
      return {
        ok: false,
        error:
          free === 0
            ? `Complet${roomType ? ` en${label}` : ""} sur ces dates. Choisissez un autre ${roomType ? "type de chambre" : "hôtel"} ou modifiez le séjour.`
            : `Il ne reste que ${free} chambre${free > 1 ? "s" : ""}${label} disponible${free > 1 ? "s" : ""} sur ces dates.`,
      };
    }
  }

  const agency = draft.agencyId ? db.agencies.find((item) => item.id === draft.agencyId) ?? null : null;
  if (draft.agencyId && !agency) return { ok: false, error: "Agence partenaire introuvable." };
  if (agency && agency.status !== "active") {
    return { ok: false, error: "Cette agence n’est pas active : impossible de poser une réservation." };
  }

  return {
    ok: true,
    data: {
      hotel,
      quote: quoteStay(hotel, draft.checkIn, draft.checkOut, draft.rooms, roomTypeId),
      agency,
      roomType,
    },
  };
}

export function allowedTransitions(status: BookingStatus): BookingStatus[] {
  switch (status) {
    case "pending":
      return ["confirmed", "cancelled"];
    case "confirmed":
      return ["checked_in", "cancelled", "no_show"];
    case "checked_in":
      return ["checked_out"];
    case "checked_out":
      return [];
    case "cancelled":
      return [];
    case "no_show":
      return [];
  }
}

export function transitionBooking(booking: Booking, status: BookingStatus): Result<Booking> {
  if (!allowedTransitions(booking.status).includes(status)) {
    return {
      ok: false,
      error: `Transition impossible : ${BOOKING_STATUS[booking.status].label} → ${BOOKING_STATUS[status].label}.`,
    };
  }
  return { ok: true, data: { ...booking, status } };
}

export interface RefundQuote {
  rate: number;
  amount: number;
  reason: string;
  hoursBefore: number;
}

/** Refund policy: 100 % before 48 h, 50 % before 24 h, none afterwards. */
export function refundQuote(booking: Booking, now = new Date()): RefundQuote {
  const checkInAt = parseDate(booking.checkIn);
  checkInAt.setHours(15, 0, 0, 0);
  const hoursBefore = (checkInAt.getTime() - now.getTime()) / 3_600_000;
  let rate = 0;
  let reason = "Annulation tardive : aucun remboursement.";
  if (hoursBefore >= FREE_CANCELLATION_HOURS) {
    rate = 1;
    reason = "Annulation à plus de 48 h : remboursement intégral.";
  } else if (hoursBefore >= PARTIAL_CANCELLATION_HOURS) {
    rate = 0.5;
    reason = "Annulation entre 24 h et 48 h : remboursement de 50 %.";
  } else if (hoursBefore > 0) {
    reason = "Annulation à moins de 24 h : aucun remboursement.";
  } else {
    reason = "Séjour déjà commencé : aucun remboursement.";
  }
  return {
    rate,
    amount: roundMoney(booking.paid * rate),
    reason,
    hoursBefore,
  };
}

/* ------------------------------------------------------------------ */
/* Invoices                                                            */
/* ------------------------------------------------------------------ */

export function invoiceTotals(lines: InvoiceLine[]): { subtotal: number; taxes: number; total: number } {
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0));
  const taxes = roundMoney(subtotal * VAT_RATE);
  return { subtotal, taxes, total: subtotal + taxes };
}

export function nextInvoiceNumber(invoices: Invoice[], year = new Date().getFullYear()): string {
  const prefix = `VPY-${year}-`;
  const last = invoices
    .map((invoice) => invoice.number)
    .filter((number) => number.startsWith(prefix))
    .map((number) => Number(number.slice(prefix.length)))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => b - a)[0];
  return `${prefix}${`${(last ?? 0) + 1}`.padStart(4, "0")}`;
}

export function resolveInvoiceStatus(
  invoice: Invoice,
  now = new Date(),
): InvoiceStatus {
  if (invoice.status === "draft" || invoice.status === "cancelled") {
    return invoice.status;
  }
  if (invoice.paid >= invoice.total) return "paid";
  return invoice.dueAt < toISODate(now)
    ? "overdue"
    : invoice.status === "paid"
      ? "sent"
      : invoice.status;
}

export function invoiceForBooking(db: Database, bookingId: string): Invoice | undefined {
  return db.invoices.find((invoice) => invoice.bookingId === bookingId && invoice.status !== "cancelled");
}

/* ------------------------------------------------------------------ */
/* Selectors & stats                                                   */
/* ------------------------------------------------------------------ */

export function clientName(client: Client | undefined): string {
  return client ? `${client.firstName} ${client.lastName}` : "Client supprimé";
}

export function clientStats(db: Database, clientId: string) {
  const bookings = db.bookings.filter((booking) => booking.clientId === clientId);
  const past = bookings.filter((booking) => booking.status === "checked_out");
  return {
    bookings,
    count: bookings.length,
    cancelled: bookings.filter((booking) => booking.status === "cancelled").length,
    nights: bookings
      .filter(isBookingActive)
      .reduce((sum, booking) => sum + daysBetween(booking.checkIn, booking.checkOut), 0),
    spend: bookings.filter(isBookingActive).reduce((sum, booking) => sum + booking.total, 0),
    lastStay: past.sort((a, b) => b.checkOut.localeCompare(a.checkOut))[0]?.checkOut ?? null,
  };
}

export function agencyStats(db: Database, agencyId: string) {
  const agency = db.agencies.find((item) => item.id === agencyId);
  const bookings = db.bookings.filter((booking) => booking.agencyId === agencyId && isBookingActive(booking));
  const revenue = bookings.reduce((sum, booking) => sum + booking.total, 0);
  return {
    bookings,
    count: bookings.length,
    clients: db.clients.filter((client) => client.agencyId === agencyId).length,
    revenue,
    commission: roundMoney(revenue * (agency?.commissionRate ?? 0)),
  };
}

export function hotelStats(db: Database, hotelId: string) {
  const bookings = db.bookings.filter((booking) => booking.hotelId === hotelId && isBookingActive(booking));
  const revenue = bookings.reduce((sum, booking) => sum + booking.total, 0);
  const hotel = db.hotels.find((item) => item.id === hotelId);
  return {
    bookings,
    count: bookings.length,
    revenue,
    freeToday: hotel ? dayInventory(db, hotel, toISODate(new Date())).free : 0,
  };
}

export interface DashboardMetrics {
  revenueMonth: number;
  revenueMonthBefore: number;
  activeBookings: number;
  occupancy: number;
  pendingRevenue: number;
  arrivalsToday: number;
  departuresToday: number;
  cancellationRate: number;
  averageNightlyRate: number;
  totalClients: number;
  activeAgencies: number;
  unpaidInvoices: number;
  overdueInvoices: number;
}

export function dashboardMetrics(
  db: Database,
  now = new Date(),
): DashboardMetrics {
  const today = toISODate(now);
  const inMonth = (date: string) =>
    businessDate(date).slice(0, 7) === today.slice(0, 7);
  const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousKey = toISODate(previousMonth).slice(0, 7);

  const paidPayments = db.payments.filter(
    (payment) =>
      (payment.status === "paid" || payment.status === "refunded") &&
      payment.method !== "agency_credit",
  );
  const cashValue = (payment: Database["payments"][number]) =>
    payment.status === "refunded" ? -payment.amount : payment.amount;
  const revenueMonth = paidPayments
    .filter((payment) => inMonth(payment.paidAt))
    .reduce((sum, payment) => roundMoney(sum + cashValue(payment)), 0);
  const revenueMonthBefore = paidPayments
    .filter(
      (payment) => businessDate(payment.paidAt).slice(0, 7) === previousKey,
    )
    .reduce((sum, payment) => roundMoney(sum + cashValue(payment)), 0);

  const active = db.bookings.filter(isBookingActive);
  const cutoff = toISODate(addDays(now, -30));
  const revenue30 = active.filter(
    (booking) => booking.checkIn >= cutoff && booking.checkIn <= today,
  );
  const created30 = db.bookings.filter(
    (booking) =>
      booking.createdAt.slice(0, 10) >= cutoff &&
      booking.createdAt.slice(0, 10) <= today,
  );
  const cancelled30 = created30.filter(
    (booking) => booking.status === "cancelled",
  );
  const roomNights = revenue30.reduce(
    (sum, booking) =>
      sum + daysBetween(booking.checkIn, booking.checkOut) * booking.rooms,
    0,
  );

  const invoices = db.invoices.map((invoice) => ({
    ...invoice,
    status: resolveInvoiceStatus(invoice, now),
  }));

  return {
    revenueMonth,
    revenueMonthBefore,
    activeBookings: db.bookings.filter((booking) =>
      ["pending", "confirmed", "checked_in"].includes(booking.status),
    ).length,
    occupancy: occupancyRate(db, today),
    pendingRevenue: Math.max(
      0,
      active.reduce(
        (sum, booking) => sum + Math.max(0, booking.total - booking.paid),
        0,
      ),
    ),
    arrivalsToday: db.bookings.filter(
      (booking) => booking.checkIn === today && isBookingActive(booking),
    ).length,
    departuresToday: db.bookings.filter(
      (booking) => booking.checkOut === today && isBookingActive(booking),
    ).length,
    cancellationRate: cancelled30.length / Math.max(1, created30.length),
    averageNightlyRate: roomNights
      ? roundMoney(
          revenue30.reduce((sum, booking) => sum + booking.subtotal, 0) /
            roomNights,
        )
      : 0,
    totalClients: db.clients.length,
    activeAgencies: db.agencies.filter((agency) => agency.status === "active")
      .length,
    unpaidInvoices: invoices.filter((invoice) =>
      ["sent", "overdue"].includes(invoice.status),
    ).length,
    overdueInvoices: invoices.filter((invoice) => invoice.status === "overdue")
      .length,
  };
}

export function upcomingBookings(db: Database, limit = 5): Booking[] {
  const today = toISODate(new Date());
  return db.bookings
    .filter((booking) => ["pending", "confirmed"].includes(booking.status) && booking.checkIn >= today)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    .slice(0, limit);
}
