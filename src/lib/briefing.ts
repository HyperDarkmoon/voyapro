import { cancellationRisk } from "./ai";
import { BOOKING_STATUS, clientName } from "./domain";
import { addDays, formatDate, formatMoney, parseDate, toISODate } from "./format";
import type { Booking, Database } from "./types";

export interface BriefingStay {
  reference: string;
  client: string;
  hotel: string;
  city: string;
  status: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  balance: number;
  riskScore: number;
  riskLabel: string;
}

export interface BriefingFacts {
  date: string;
  arrivals: BriefingStay[];
  departures: BriefingStay[];
  pendingOptions: BriefingStay[];
  unpaidSoon: BriefingStay[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function stayOf(db: Database, booking: Booking): BriefingStay {
  const client = db.clients.find((item) => item.id === booking.clientId);
  const hotel = db.hotels.find((item) => item.id === booking.hotelId);
  const risk = booking.status === "pending" || booking.status === "confirmed" ? cancellationRisk(db, booking) : null;
  return {
    reference: booking.reference,
    client: clientName(client),
    hotel: hotel?.name ?? "Hôtel",
    city: hotel?.city ?? "",
    status: BOOKING_STATUS[booking.status].label,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    rooms: booking.rooms,
    balance: Math.max(0, Math.round(booking.total - booking.paid)),
    riskScore: risk?.score ?? 0,
    riskLabel: risk?.label ?? "",
  };
}

/** Facts already computed by the app. The model only rewrites them. */
export function buildBriefingFacts(db: Database, today = toISODate(new Date())): BriefingFacts {
  const horizon = toISODate(addDays(parseDate(today), 7));
  const arrivals = db.bookings
    .filter((booking) => booking.checkIn === today && (booking.status === "pending" || booking.status === "confirmed"))
    .slice(0, 8)
    .map((booking) => stayOf(db, booking));
  const departures = db.bookings
    .filter((booking) => booking.checkOut === today && booking.status === "checked_in")
    .slice(0, 8)
    .map((booking) => stayOf(db, booking));
  const pendingOptions = db.bookings
    .filter((booking) => booking.status === "pending" && booking.checkIn >= today)
    .map((booking) => stayOf(db, booking))
    .sort((a, b) => b.riskScore - a.riskScore || a.checkIn.localeCompare(b.checkIn))
    .slice(0, 5);
  const unpaidSoon = db.bookings
    .filter((booking) => {
      if (booking.status !== "pending" && booking.status !== "confirmed" && booking.status !== "checked_in") return false;
      if (booking.total - booking.paid <= 0) return false;
      return booking.status === "checked_in" || (booking.checkIn >= today && booking.checkIn <= horizon);
    })
    .map((booking) => stayOf(db, booking))
    .sort((a, b) => b.balance - a.balance || a.checkIn.localeCompare(b.checkIn))
    .slice(0, 5);

  return { date: today, arrivals, departures, pendingOptions, unpaidSoon };
}

function clip(value: string): string {
  return value.trim().slice(0, 80);
}

function asStay(value: unknown): BriefingStay | null {
  if (!value || typeof value !== "object") return null;
  const stay = value as Record<string, unknown>;
  if (typeof stay.reference !== "string" || typeof stay.client !== "string") return null;
  if (typeof stay.hotel !== "string" || typeof stay.city !== "string") return null;
  if (typeof stay.status !== "string" || typeof stay.checkIn !== "string" || typeof stay.checkOut !== "string") return null;
  if (!DATE.test(stay.checkIn) || !DATE.test(stay.checkOut)) return null;
  if (typeof stay.rooms !== "number" || typeof stay.balance !== "number") return null;
  if (typeof stay.riskScore !== "number" || typeof stay.riskLabel !== "string") return null;
  if (!Number.isFinite(stay.rooms) || !Number.isFinite(stay.balance) || !Number.isFinite(stay.riskScore)) return null;
  return {
    reference: clip(stay.reference),
    client: clip(stay.client),
    hotel: clip(stay.hotel),
    city: clip(stay.city),
    status: clip(stay.status),
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    rooms: Math.max(0, Math.min(99, Math.round(stay.rooms))),
    balance: Math.max(0, Math.min(1_000_000, Math.round(stay.balance))),
    riskScore: Math.max(0, Math.min(100, Math.round(stay.riskScore))),
    riskLabel: clip(stay.riskLabel),
  };
}

function asList(value: unknown): BriefingStay[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const stays: BriefingStay[] = [];
  for (const item of value) {
    const stay = asStay(item);
    if (!stay) return null;
    stays.push(stay);
  }
  return stays;
}

export function parseBriefingFacts(value: unknown): BriefingFacts | null {
  if (!value || typeof value !== "object") return null;
  const facts = value as Record<string, unknown>;
  if (typeof facts.date !== "string" || !DATE.test(facts.date)) return null;
  const arrivals = asList(facts.arrivals);
  const departures = asList(facts.departures);
  const pendingOptions = asList(facts.pendingOptions);
  const unpaidSoon = asList(facts.unpaidSoon);
  if (!arrivals || !departures || !pendingOptions || !unpaidSoon) return null;
  return { date: facts.date, arrivals, departures, pendingOptions, unpaidSoon };
}

/** Five operational lines from the facts alone, used when the model is absent. */
export function localBriefingLines(facts: BriefingFacts): string[] {
  const lines: string[] = [];
  for (const stay of facts.arrivals) {
    lines.push(
      `Préparer l'arrivée de ${stay.client} (${stay.reference}) à ${stay.hotel}${stay.city ? `, ${stay.city}` : ""}. Solde restant : ${formatMoney(stay.balance)}.`,
    );
  }
  for (const stay of facts.departures) {
    lines.push(`Préparer le départ de ${stay.client} (${stay.reference}) à ${stay.hotel}.`);
  }
  for (const stay of facts.pendingOptions) {
    lines.push(
      `Relancer ${stay.client} pour l'option ${stay.reference} : ${formatMoney(stay.balance)} restants, ${stay.riskLabel.toLowerCase()} (${stay.riskScore} %), ${stay.rooms} chambre${stay.rooms > 1 ? "s" : ""} bloquée${stay.rooms > 1 ? "s" : ""} jusqu'au ${formatDate(stay.checkIn, true)}.`,
    );
  }
  for (const stay of facts.unpaidSoon) {
    if (lines.some((line) => line.includes(stay.reference))) continue;
    lines.push(`Encaisser ${formatMoney(stay.balance)} sur ${stay.reference} (${stay.client}) avant le ${formatDate(stay.checkIn, true)}.`);
  }

  const fillers = [
    "Aucune arrivée à préparer aujourd'hui.",
    "Aucun départ à clôturer aujourd'hui.",
    "Aucune option en attente ne bloque de chambre.",
    "Aucun solde à encaisser sur les sept prochains jours.",
    "Rien d'autre à traiter en priorité sur les réservations.",
  ];
  for (const filler of fillers) {
    if (lines.length >= 5) break;
    lines.push(filler);
  }
  return lines.slice(0, 5);
}
