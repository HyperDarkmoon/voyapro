import { addDays, daysBetween, formatMoney, formatPercent, parseDate, toISODate } from "./format";
import {
  agencyStats,
  clientStats,
  dashboardMetrics,
  isBookingActive,
  resolveInvoiceStatus,
  type Tone,
} from "./domain";
import { dayInventory, stayNights } from "./hotel-inventory";
import { getHotelRateRules, ruleCoversDate } from "./hotel-pricing";
import type { Booking, Database, Hotel } from "./types";
import type { HolidaySignal } from "./holidays";
import type { WeatherSignal } from "./weather";

/* ------------------------------------------------------------------ */
/* Local heuristic intelligence                                        */
/*                                                                     */
/* Everything below runs on-device, without an API key. The shapes are */
/* intentionally the ones an LLM/forecasting service would return, so  */
/* they can be swapped for a real model later (see docs/BLUEPRINT.md). */
/* ------------------------------------------------------------------ */

export interface OccupancyPoint {
  date: string;
  label: string;
  occupancy: number;
  projected: number;
  rooms: number;
  capacity: number;
}

export function occupancyForecast(db: Database, hotelId?: string, days = 7): OccupancyPoint[] {
  const today = new Date();
  const hotels = db.hotels.filter((hotel) => (hotelId ? hotel.id === hotelId : hotel.status === "active"));

  return Array.from({ length: days }, (_, index) => {
    const date = addDays(today, index);
    const iso = toISODate(date);
    let rooms = 0;
    let sellable = 0;
    for (const hotel of hotels) {
      const day = dayInventory(db, hotel, iso);
      rooms += day.sold;
      sellable += Math.max(0, day.capacity - day.blocked);
    }
    const capacity = sellable || 1;
    const occupancy = Math.min(1, rooms / capacity);
    const weekday = date.getDay();
    const weekendLift = weekday === 5 || weekday === 6 ? 0.06 : 0;
    const pickup = Math.max(0, (1 - occupancy) * 0.14 * (1 - index / (days + 3)));
    const projected = Math.min(1, occupancy + pickup + weekendLift);
    return {
      date: iso,
      label: new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(date).replace(".", ""),
      occupancy,
      projected,
      rooms,
      capacity,
    };
  });
}

export interface PriceAdvice {
  hotelId: string;
  hotelName: string;
  currentPrice: number;
  recommendedPrice: number;
  low: number;
  high: number;
  confidence: number;
  occupancy: number;
  /** Impact in percent, sorted by absolute weight. */
  factors: { label: string; impact: number }[];
  /** `null` when no forecast was available: the weather impact is then 0. */
  weather: WeatherSignal | null;
  /** `null` when the holiday calendar was not loaded: the holiday impact is then 0. */
  holidays: HolidaySignal | null;
}

export interface PriceAdviceOptions {
  weather?: WeatherSignal | null;
  holidays?: HolidaySignal | null;
}

/** Overall bounds of the advised change, so stacked signals stay plausible. */
const MAX_PRICE_DROP = -0.25;
const MAX_PRICE_RISE = 0.35;

const SEASON_FACTOR: Record<number, { label: string; value: number }> = {
  0: { label: "Basse saison (janvier)", value: -0.12 },
  1: { label: "Basse saison (février)", value: -0.1 },
  2: { label: "Épaule (mars)", value: -0.03 },
  3: { label: "Printemps (avril)", value: 0.08 },
  4: { label: "Printemps (mai)", value: 0.12 },
  5: { label: "Début d’été (juin)", value: 0.06 },
  6: { label: "Haute saison (juillet)", value: 0.24 },
  7: { label: "Haute saison (août)", value: 0.26 },
  8: { label: "Rentrée (septembre)", value: 0.1 },
  9: { label: "Automne (octobre)", value: 0.06 },
  10: { label: "Basse saison (novembre)", value: -0.08 },
  11: { label: "Fêtes (décembre)", value: 0.04 },
};

const clampLift = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * Explainable local price advice for the hotel reference rate. Every factor is
 * a bounded percentage; occupancy, season, availability and booking pace carry
 * the weight, weather and public holidays only nudge. Seasons and weekends already priced by an
 * active rate plan are not counted twice. No network call is needed.
 */
export function recommendPrice(
  db: Database,
  hotelId: string,
  date = new Date(),
  options: PriceAdviceOptions = {},
): PriceAdvice | null {
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return null;
  const today = toISODate(date);
  const rules = getHotelRateRules(hotel).filter((rule) => !rule.roomTypeId && ruleCoversDate(rule, today));

  const nextWeek = occupancyForecast(db, hotel.id, 7);
  const occupancy = nextWeek.reduce((sum, point) => sum + point.projected, 0) / Math.max(1, nextWeek.length);
  const occupancyLift = occupancy > 0.8 ? 0.16 : occupancy > 0.6 ? 0.08 : occupancy < 0.3 ? -0.1 : 0;

  const seasonalRule = rules.find((rule) => rule.daysOfWeek.length === 0);
  const season = SEASON_FACTOR[date.getMonth()];
  const seasonLift = seasonalRule ? 0 : season.value;
  const seasonLabel = seasonalRule ? `Saison tarifée par le plan « ${seasonalRule.name} »` : season.label;

  const isWeekend = [5, 6].includes(date.getDay());
  const weekendRule = rules.find((rule) => rule.daysOfWeek.length > 0);
  const weekend = isWeekend && !weekendRule ? 0.08 : 0;
  const weekendLabel = !isWeekend
    ? "Jour de semaine"
    : weekendRule
      ? `Week-end tarifé par le plan « ${weekendRule.name} »`
      : "Week-end (ven./sam.)";

  const ratingLift = clampLift((hotel.rating - 4) * 0.12, 0.12);

  const sameCity = db.hotels.filter(
    (item) => item.city === hotel.city && item.status === "active" && item.id !== hotel.id,
  );
  const marketPrice = sameCity.length
    ? sameCity.reduce((sum, item) => sum + item.basePrice, 0) / sameCity.length
    : hotel.basePrice;
  const marketLift = sameCity.length && hotel.basePrice > 0 ? clampLift(((marketPrice - hotel.basePrice) / hotel.basePrice) * 0.35, 0.1) : 0;

  const week = Array.from({ length: 7 }, (_, index) => dayInventory(db, hotel, toISODate(addDays(date, index))));
  const capacity = Math.max(1, ...week.map((day) => day.capacity));
  const minFree = Math.min(...week.map((day) => day.free));
  const freeRatio = minFree / capacity;
  const availabilityLift = freeRatio < 0.1 ? 0.06 : freeRatio < 0.25 ? 0.03 : freeRatio > 0.7 ? -0.03 : 0;

  const horizon = toISODate(addDays(date, 30));
  const recentCutoff = toISODate(addDays(date, -14));
  const hotelBookings = db.bookings.filter((booking) => booking.hotelId === hotel.id && isBookingActive(booking));
  const pickupNights = hotelBookings
    .filter((booking) => booking.createdAt.slice(0, 10) >= recentCutoff)
    .reduce(
      (sum, booking) =>
        sum + stayNights(booking.checkIn, booking.checkOut).filter((night) => night >= today && night < horizon).length * booking.rooms,
      0,
    );
  const pace = pickupNights / Math.max(1, capacity * 30);
  const paceLift = pace > 0.08 ? 0.04 : pace < 0.01 ? -0.03 : 0;

  const leadTimes = hotelBookings
    .filter((booking) => booking.createdAt.slice(0, 10) >= toISODate(addDays(date, -60)))
    .map((booking) => Math.max(0, daysBetween(booking.createdAt.slice(0, 10), booking.checkIn)));
  const leadTime = leadTimes.length ? Math.round(leadTimes.reduce((sum, value) => sum + value, 0) / leadTimes.length) : null;
  const leadLift = leadTime === null ? 0 : leadTime >= 21 ? 0.02 : leadTime <= 3 && occupancy < 0.5 ? -0.02 : 0;

  const weather = options.weather ?? null;
  const weatherLift = weather ? clampLift(weather.impact, 0.03) : 0;
  const holidays = options.holidays ?? null;
  const holidayLift = holidays ? clampLift(holidays.impact, 0.02) : 0;

  const raw =
    occupancyLift + seasonLift + weekend + ratingLift + marketLift + availabilityLift + paceLift + leadLift + weatherLift + holidayLift;
  const total = Math.max(MAX_PRICE_DROP, Math.min(MAX_PRICE_RISE, raw));
  const recommended = Math.max(Math.min(50, hotel.basePrice), Math.round((hotel.basePrice * (1 + total)) / 5) * 5);
  const confidence = Math.min(
    0.94,
    0.62 + Math.min(0.2, db.bookings.length / 200) + Math.min(0.12, nextWeek.length / 60) + (weather ? 0.02 : 0),
  );

  // One decimal so a bounded weather nudge (for example −0.3 %) stays visible.
  const percent = (value: number) => Math.round(value * 1000) / 10;
  const factors = [
    { label: "Taux d’occupation projeté 7 jours", impact: percent(occupancyLift) },
    { label: seasonLabel, impact: percent(seasonLift) },
    { label: weekendLabel, impact: percent(weekend) },
    { label: `Disponibilité minimale 7 j : ${minFree} chambre${minFree > 1 ? "s" : ""}`, impact: percent(availabilityLift) },
    { label: `Rythme de réservation 14 j (${pickupNights} nuitée${pickupNights > 1 ? "s" : ""})`, impact: percent(paceLift) },
    ...(leadTime === null ? [] : [{ label: `Délai moyen de réservation ${leadTime} j`, impact: percent(leadLift) }]),
    { label: `Note client ${hotel.rating.toFixed(1)}/5`, impact: percent(ratingLift) },
    {
      label: sameCity.length ? `Positionnement vs ${sameCity.length} hôtel(s) de ${hotel.city}` : "Pas de comparatif local",
      impact: percent(marketLift),
    },
    { label: weather ? weather.label : "Météo non disponible (sans impact)", impact: percent(weatherLift) },
    { label: holidays ? holidays.label : "Jours fériés non disponibles (sans impact)", impact: percent(holidayLift) },
  ].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return {
    hotelId: hotel.id,
    hotelName: hotel.name,
    currentPrice: hotel.basePrice,
    recommendedPrice: recommended,
    low: Math.round(recommended * 0.92),
    high: Math.round(recommended * 1.12),
    confidence,
    occupancy,
    factors,
    weather,
    holidays,
  };
}

export interface RiskAssessment {
  score: number;
  level: "low" | "medium" | "high";
  label: string;
  factors: { label: string; points: number }[];
}

export function cancellationRisk(db: Database, booking: Booking): RiskAssessment {
  const client = db.clients.find((item) => item.id === booking.clientId);
  const history = client ? clientStats(db, client.id) : null;
  const leadTime = daysBetween(toISODate(new Date()), booking.checkIn);
  const paidRatio = booking.total > 0 ? booking.paid / booking.total : 0;

  const factors: { label: string; points: number }[] = [];
  let score = 18;

  if (booking.status === "pending") {
    score += 16;
    factors.push({ label: "Option non confirmée", points: 16 });
  }
  if (booking.channel === "online") {
    score += 14;
    factors.push({ label: "Canal direct en ligne", points: 14 });
  }
  if (booking.channel === "agency") {
    score -= 6;
    factors.push({ label: "Réservation via agence partenaire", points: -6 });
  }
  if (paidRatio < 0.2) {
    score += 20;
    factors.push({ label: "Aucun acompte encaissé", points: 20 });
  } else if (paidRatio < 0.5) {
    score += 8;
    factors.push({ label: "Acompte partiel", points: 8 });
  } else if (paidRatio >= 0.99) {
    score -= 18;
    factors.push({ label: "Séjour intégralement payé", points: -18 });
  }
  if (leadTime > 45) {
    score += 12;
    factors.push({ label: `${leadTime} jours avant l’arrivée`, points: 12 });
  } else if (leadTime > 21) {
    score += 6;
    factors.push({ label: `${leadTime} jours avant l’arrivée`, points: 6 });
  } else if (leadTime <= 2 && leadTime >= 0) {
    score -= 10;
    factors.push({ label: "Arrivée imminente", points: -10 });
  }
  if (history && history.cancelled > 0) {
    const points = Math.min(24, history.cancelled * 8);
    score += points;
    factors.push({ label: `${history.cancelled} annulation(s) passée(s)`, points });
  }

  score = Math.max(2, Math.min(98, Math.round(score)));
  const level = score >= 60 ? "high" : score >= 35 ? "medium" : "low";
  return {
    score,
    level,
    label: level === "high" ? "Risque élevé" : level === "medium" ? "À surveiller" : "Risque faible",
    factors: factors.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
  };
}

export function revenueForecast(db: Database): { next30: number; confirmed: number; expected: number } {
  const today = new Date();
  const horizon = toISODate(addDays(today, 30));
  const upcoming = db.bookings.filter(
    (booking) => isBookingActive(booking) && booking.checkIn >= toISODate(today) && booking.checkIn <= horizon,
  );
  const confirmed = upcoming
    .filter((booking) => booking.status !== "pending")
    .reduce((sum, booking) => sum + booking.total, 0);
  const pending = upcoming
    .filter((booking) => booking.status === "pending")
    .reduce((sum, booking) => sum + booking.total, 0);
  return { next30: confirmed + Math.round(pending * 0.55), confirmed, expected: Math.round(pending * 0.55) };
}

export interface Insight {
  id: string;
  tone: Tone;
  title: string;
  description: string;
  href: string;
  cta: string;
}

export function businessInsights(db: Database): Insight[] {
  const today = toISODate(new Date());
  const insights: Insight[] = [];

  const overdue = db.invoices.filter((invoice) => resolveInvoiceStatus(invoice) === "overdue");
  if (overdue.length) {
    const amount = overdue.reduce((sum, invoice) => sum + (invoice.total - invoice.paid), 0);
    insights.push({
      id: "overdue",
      tone: "danger",
      title: `${overdue.length} facture${overdue.length > 1 ? "s" : ""} en retard`,
      description: `${formatMoney(amount)} à recouvrer. Relance recommandée aujourd’hui.`,
      href: "/finance?tab=invoices",
      cta: "Voir les factures",
    });
  }

  const lowAvailability = db.hotels
    .filter((hotel) => hotel.status === "active")
    .map((hotel) => ({
      hotel,
      free: dayInventory(db, hotel, today).free,
    }))
    .filter((item) => item.free <= 3)
    .sort((a, b) => a.free - b.free);
  if (lowAvailability.length) {
    const first = lowAvailability[0];
    insights.push({
      id: "availability",
      tone: "warning",
      title: `${first.hotel.name} : ${first.free} chambre${first.free > 1 ? "s" : ""} libre${first.free > 1 ? "s" : ""}`,
      description: "La demande dépasse l’offre ce soir. Activez le tarif dynamique conseillé.",
      href: `/hotels/${first.hotel.id}`,
      cta: "Ajuster le tarif",
    });
  }

  const pending = db.bookings.filter((booking) => booking.status === "pending");
  if (pending.length) {
    insights.push({
      id: "pending",
      tone: "info",
      title: `${pending.length} option${pending.length > 1 ? "s" : ""} à confirmer`,
      description: "Sans acompte sous 24 h, ces réservations risquent d’être perdues.",
      href: "/reservations?status=pending",
      cta: "Confirmer",
    });
  }

  const suspended = db.agencies.filter((agency) => agency.status === "suspended");
  if (suspended.length) {
    insights.push({
      id: "agency",
      tone: "neutral",
      title: `${suspended[0].name} suspendue`,
      description: "Contactez le partenaire pour régulariser avant de réactiver son compte.",
      href: `/agencies/${suspended[0].id}`,
      cta: "Ouvrir la fiche",
    });
  }

  return insights;
}

/* ------------------------------------------------------------------ */
/* Assistant (intent-based, offline)                                   */
/* ------------------------------------------------------------------ */

export interface AssistantAnswer {
  text: string;
  bullets: string[];
  chips: string[];
}

const CHIPS = [
  "Chiffre d’affaires du mois",
  "Taux d’occupation",
  "Réservations à confirmer",
  "Factures impayées",
  "Meilleur hôtel",
  "Risque d’annulation",
  "Prix conseillé",
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, " ");
}

export function assistantAnswer(db: Database, question: string): AssistantAnswer {
  const metrics = dashboardMetrics(db);
  const query = normalize(question);
  const has = (...words: string[]) => words.some((word) => query.includes(word));

  if (has("chiffre", "ca ", "revenu", "gagn", "marge", "benefice")) {
    const delta = metrics.revenueMonthBefore
      ? Math.round(((metrics.revenueMonth - metrics.revenueMonthBefore) / metrics.revenueMonthBefore) * 100)
      : 0;
    const forecast = revenueForecast(db);
    return {
      text: `Ce mois-ci, vous avez encaissé ${formatMoney(metrics.revenueMonth)}.`,
      bullets: [
        `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)} % vs le mois dernier (${formatMoney(metrics.revenueMonthBefore)}).`,
        `Projection 30 jours : ${formatMoney(forecast.next30)} dont ${formatMoney(forecast.expected)} d’options à convertir.`,
        `Reste à encaisser sur les séjours actifs : ${formatMoney(metrics.pendingRevenue)}.`,
      ],
      chips: ["Factures impayées", "Meilleur hôtel", "Réservations à confirmer"],
    };
  }

  if (has("occupation", "remplissage", "complet", "disponib")) {
    const points = occupancyForecast(db, undefined, 7);
    const best = [...points].sort((a, b) => b.projected - a.projected)[0];
    const worst = [...points].sort((a, b) => a.projected - b.projected)[0];
    return {
      text: `Le taux d’occupation est de ${formatPercent(metrics.occupancy)} aujourd’hui.`,
      bullets: [
        `Pic prévu ${best.label} : ${formatPercent(best.projected)}.`,
        `Point bas ${worst.label} : ${formatPercent(worst.projected)} — bonne fenêtre pour une promotion.`,
        `${metrics.arrivalsToday} arrivée(s) et ${metrics.departuresToday} départ(s) aujourd’hui.`,
      ],
      chips: ["Prix conseillé", "Meilleur hôtel", "Chiffre d’affaires du mois"],
    };
  }

  if (has("confirmer", "attente", "option", "pending")) {
    const pending = db.bookings
      .filter((booking) => booking.status === "pending")
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    return {
      text: `${pending.length} réservation(s) attendent une confirmation.`,
      bullets: pending.slice(0, 3).map((booking) => {
        const client = db.clients.find((item) => item.id === booking.clientId);
        return `${booking.reference} · ${client ? `${client.firstName} ${client.lastName}` : "client"} · arrivée ${booking.checkIn}.`;
      }),
      chips: ["Risque d’annulation", "Factures impayées", "Taux d’occupation"],
    };
  }

  if (has("impaye", "facture", "retard", "recouvr", "paiement")) {
    const invoices = db.invoices
      .map((invoice) => ({ invoice, status: resolveInvoiceStatus(invoice) }))
      .filter((item) => item.status === "overdue" || item.status === "sent");
    const due = invoices.reduce((sum, item) => sum + (item.invoice.total - item.invoice.paid), 0);
    return {
      text: `${invoices.length} facture(s) restent à encaisser pour ${formatMoney(due)}.`,
      bullets: invoices
        .filter((item) => item.status === "overdue")
        .slice(0, 3)
        .map((item) => `${item.invoice.number} · ${formatMoney(item.invoice.total - item.invoice.paid)} en retard depuis le ${item.invoice.dueAt}.`),
      chips: ["Chiffre d’affaires du mois", "Meilleur hôtel", "Prix conseillé"],
    };
  }

  if (has("agence", "partenaire", "b2b", "commission")) {
    const active = db.agencies.filter((agency) => agency.status === "active");
    const total = active.reduce((sum, agency) => sum + agencyStats(db, agency.id).revenue, 0);
    const top = [...active].sort((a, b) => agencyStats(db, b.id).revenue - agencyStats(db, a.id).revenue)[0];
    return {
      text: `${metrics.activeAgencies} agence(s) partenaire(s) sont actives.`,
      bullets: [
        `Volume généré : ${formatMoney(total)}.`,
        top ? `Meilleure agence : ${top.name} (${formatMoney(agencyStats(db, top.id).revenue)}, commission ${formatPercent(top.commissionRate)}).` : "Aucune agence active.",
        `${db.agencies.filter((agency) => agency.status === "pending").length} dossier(s) en attente de validation.`,
      ],
      chips: ["Factures impayées", "Réservations à confirmer", "Chiffre d’affaires du mois"],
    };
  }

  if (has("hotel", "meilleur", "top", "classement")) {
    const ranking = db.hotels
      .map((hotel) => ({ hotel, revenue: db.bookings.filter((booking) => booking.hotelId === hotel.id && isBookingActive(booking)).reduce((sum, booking) => sum + booking.total, 0) }))
      .sort((a, b) => b.revenue - a.revenue);
    return {
      text: ranking[0] ? `${ranking[0].hotel.name} est votre hôtel le plus performant.` : "Aucun hôtel enregistré.",
      bullets: ranking.slice(0, 3).map((item, index) => `${index + 1}. ${item.hotel.name} · ${formatMoney(item.revenue)} · note ${item.hotel.rating}/5`),
      chips: ["Prix conseillé", "Taux d’occupation", "Chiffre d’affaires du mois"],
    };
  }

  if (has("risque", "annul", "annuler", "fiable")) {
    const scored = db.bookings
      .filter((booking) => ["pending", "confirmed"].includes(booking.status))
      .map((booking) => ({ booking, risk: cancellationRisk(db, booking) }))
      .sort((a, b) => b.risk.score - a.risk.score)
      .slice(0, 3);
    return {
      text: `${scored.length} réservation(s) méritent une attention particulière.`,
      bullets: scored.map(({ booking, risk }) => {
        const client = db.clients.find((item) => item.id === booking.clientId);
        return `${booking.reference} · ${client ? `${client.firstName} ${client.lastName}` : "client"} · ${risk.score} % de risque (${risk.label}).`;
      }),
      chips: ["Réservations à confirmer", "Prix conseillé", "Factures impayées"],
    };
  }

  if (has("prix", "tarif", "augmenter", "recommand")) {
    const hotel = [...db.hotels]
      .filter((item) => item.status === "active")
      .map((item) => ({ item, revenue: db.bookings.filter((booking) => booking.hotelId === item.id && isBookingActive(booking)).reduce((sum, booking) => sum + booking.total, 0) }))
      .sort((a, b) => b.revenue - a.revenue)[0]?.item;
    const advice = hotel ? recommendPrice(db, hotel.id) : null;
    if (!advice) return { text: "Aucun hôtel actif à analyser pour le moment.", bullets: [], chips: CHIPS };
    return {
      text: `Tarif conseillé pour ${advice.hotelName} : ${formatMoney(advice.recommendedPrice)} / nuit.`,
      bullets: [
        `Fourchette : ${formatMoney(advice.low)} – ${formatMoney(advice.high)} (actuel ${formatMoney(advice.currentPrice)}).`,
        ...advice.factors.slice(0, 3).map((factor) => `${factor.impact > 0 ? "+" : ""}${factor.impact} % · ${factor.label}.`),
        `Confiance du modèle local : ${formatPercent(advice.confidence)}.`,
      ],
      chips: ["Taux d’occupation", "Meilleur hôtel", "Chiffre d’affaires du mois"],
    };
  }

  if (has("client", "fidele", "historique", "voyageur")) {
    const ranking = db.clients
      .map((client) => ({ client, stats: clientStats(db, client.id) }))
      .sort((a, b) => b.stats.spend - a.stats.spend);
    return {
      text: `${db.clients.length} clients sont enregistrés, dont ${db.clients.filter((client) => client.tier === "gold").length} en tier Gold.`,
      bullets: ranking.slice(0, 3).map((item, index) => `${index + 1}. ${item.client.firstName} ${item.client.lastName} · ${formatMoney(item.stats.spend)} · ${item.stats.count} séjour(s)`),
      chips: ["Chiffre d’affaires du mois", "Réservations à confirmer", "Factures impayées"],
    };
  }

  if (has("aide", "peux", "comment", "bonjour", "salut")) {
    return {
      text: "Je suis Voya, votre copilote local. Je lis vos données sans les envoyer sur Internet.",
      bullets: [
        "Je calcule vos revenus, votre occupation et vos impayés.",
        "Je repère les réservations à risque et propose un tarif par hôtel.",
        "Je fonctionne hors ligne, avec les mêmes données que le tableau de bord.",
      ],
      chips: CHIPS,
    };
  }

  return {
    text: "Voici l’essentiel de votre activité aujourd’hui.",
    bullets: [
      `${metrics.activeBookings} réservation(s) active(s), ${formatPercent(metrics.occupancy)} d’occupation.`,
      `${formatMoney(metrics.revenueMonth)} encaissés ce mois-ci, ${formatMoney(metrics.pendingRevenue)} restent à recouvrer.`,
      `${metrics.overdueInvoices} facture(s) en retard.`,
    ],
    chips: CHIPS,
  };
}

export function hotelLabel(hotel: Hotel): string {
  return `${hotel.name} · ${hotel.city}`;
}

export function checkInLabel(booking: Booking): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" }).format(parseDate(booking.checkIn));
}
