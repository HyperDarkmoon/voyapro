import "server-only";

import type { Database } from "@/lib/types";
import {
  dashboardMetrics,
  isBookingActive,
  resolveInvoiceStatus,
} from "@/lib/domain";
import { revenueForecast } from "@/lib/ai";

/**
 * Builds the anonymised snapshot sent to Gemini.
 *
 * Only aggregates are included: no client names, emails, phone numbers or
 * booking references. Hotel and agency names stay because they are the
 * agency's own business data, not personal data.
 */
export function copilotContext(db: Database) {
  const metrics = dashboardMetrics(db);
  const forecast = revenueForecast(db);
  const today = new Date().toISOString().slice(0, 10);

  const revenueByHotel = new Map<string, number>();
  for (const booking of db.bookings) {
    if (!isBookingActive(booking)) continue;
    revenueByHotel.set(
      booking.hotelId,
      (revenueByHotel.get(booking.hotelId) ?? 0) + booking.total,
    );
  }

  const hotels = [...db.hotels]
    .sort(
      (a, b) =>
        (revenueByHotel.get(b.id) ?? 0) - (revenueByHotel.get(a.id) ?? 0),
    )
    .slice(0, 6)
    .map((hotel) => ({
      nom: hotel.name,
      ville: hotel.city,
      etoiles: hotel.stars,
      note: hotel.rating,
      statut: hotel.status,
      chambres: hotel.roomsTotal,
      prixNuit: hotel.basePrice,
      revenuReservationsActives: revenueByHotel.get(hotel.id) ?? 0,
    }));

  const overdueAmount = db.invoices
    .filter((invoice) => resolveInvoiceStatus(invoice) === "overdue")
    .reduce(
      (sum, invoice) => sum + Math.max(0, invoice.total - invoice.paid),
      0,
    );

  return {
    devise: "TND",
    umrah: {
      dossiers: (db.umrahRegistrations ?? []).length,
      clients: new Set((db.umrahRegistrations ?? []).map((row) => row.clientId))
        .size,
      statuts: Object.fromEntries(
        ["draft", "confirmed", "travelling", "completed", "cancelled"].map(
          (status) => [
            status,
            (db.umrahRegistrations ?? []).filter((row) => row.status === status)
              .length,
          ],
        ),
      ),
      visasEnAttente: (db.umrahRegistrations ?? []).filter(
        (row) =>
          !["completed", "cancelled"].includes(row.status) &&
          row.visaStatus === "pending",
      ).length,
      permisEnAttente: (db.umrahRegistrations ?? []).filter(
        (row) =>
          !["completed", "cancelled"].includes(row.status) &&
          row.permitStatus === "pending",
      ).length,
    },
    date: today,
    activite: {
      clients: metrics.totalClients,
      hotels: db.hotels.length,
      hotelsActifs: db.hotels.filter((hotel) => hotel.status === "active")
        .length,
      agencesActives: metrics.activeAgencies,
      reservationsActives: metrics.activeBookings,
      reservationsEnAttente: db.bookings.filter(
        (booking) => booking.status === "pending",
      ).length,
      arriveesAujourdhui: metrics.arrivalsToday,
      departsAujourdhui: metrics.departuresToday,
    },
    finance: {
      encaisseMois: metrics.revenueMonth,
      encaisseMoisPrecedent: metrics.revenueMonthBefore,
      resteARecouvrer: metrics.pendingRevenue,
      facturesImpayees: metrics.unpaidInvoices,
      facturesEnRetard: metrics.overdueInvoices,
      montantEnRetard: overdueAmount,
      projection30Jours: forecast.next30,
      optionsAConvertir: forecast.expected,
    },
    performance: {
      tauxOccupation: Math.round(metrics.occupancy * 100) / 100,
      tauxAnnulation30Jours: Math.round(metrics.cancellationRate * 100) / 100,
      prixMoyenNuit: metrics.averageNightlyRate,
    },
    hotels,
  };
}
