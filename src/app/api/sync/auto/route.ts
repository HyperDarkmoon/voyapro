import { z } from "zod";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { databaseSchema } from "@/lib/server/schemas";
import {
  readWorkspace,
  compareAndSwapWorkspace,
} from "@/lib/server/repository";
import { jsonResponse } from "@/lib/server/http";
import { mergeDatabases, SYNC_COLLECTIONS } from "@/lib/sync-merge";
import { inventoryConflict } from "@/lib/hotel-inventory";

const inputSchema = z.object({
  base: databaseSchema,
  database: databaseSchema,
});

export async function POST(request: Request) {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonResponse({ error: "Snapshot invalide." }, { status: 400 });
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const remote = await readWorkspace(auth.user.tenantId);
      const merged = mergeDatabases(
        parsed.data.base,
        parsed.data.database,
        remote.database,
      );
      if (merged.conflicts.length)
        return jsonResponse(
          {
            error:
              "Modifications concurrentes. Exportez vos données avant de restaurer la version serveur dans Réglages.",
            conflicts: merged.conflicts,
          },
          { status: 409 },
        );
      const database = merged.database;
      // A merge must not create dangling references or duplicate business identifiers.
      const unique = (values: string[]) =>
        new Set(values).size === values.length;
      const clientIds = new Set(database.clients.map((row) => row.id));
      const hotelIds = new Set(database.hotels.map((row) => row.id));
      const bookingIds = new Set(database.bookings.map((row) => row.id));
      const agencyIds = new Set(database.agencies.map((row) => row.id));
      if (
        SYNC_COLLECTIONS.some(
          (name) => !unique((database[name] ?? []).map((row) => row.id)),
        ) ||
        !unique(
          database.clients.map((row) => row.email.trim().toLowerCase()),
        ) ||
        !unique(database.bookings.map((row) => row.reference)) ||
        !unique(database.invoices.map((row) => row.number)) ||
        database.clients.some(
          (row) => row.agencyId && !agencyIds.has(row.agencyId),
        ) ||
        database.bookings.some(
          (row) =>
            !clientIds.has(row.clientId) ||
            !hotelIds.has(row.hotelId) ||
            (row.agencyId && !agencyIds.has(row.agencyId)),
        ) ||
        database.payments.some((row) => !bookingIds.has(row.bookingId)) ||
        database.invoices.some(
          (row) =>
            !bookingIds.has(row.bookingId) || !clientIds.has(row.clientId),
        ) ||
        (database.waitlist ?? []).some(
          (row) =>
            !clientIds.has(row.clientId) ||
            !hotelIds.has(row.hotelId) ||
            (row.agencyId && !agencyIds.has(row.agencyId)) ||
            (row.bookingId && !bookingIds.has(row.bookingId)),
        )
      ) {
        return jsonResponse(
          {
            error:
              "Le rapprochement crée un doublon ou une référence manquante. Vérifiez les données dans Réglages.",
          },
          { status: 409 },
        );
      }
      if (database.hotels.some((hotel) => inventoryConflict(database, hotel, null) !== null)) {
        return jsonResponse(
          {
            error:
              "Des réservations concurrentes dépassent la capacité d’un hôtel. Vos modifications locales restent en attente.",
          },
          { status: 409 },
        );
      }
      if (
        (database.umrahRegistrations ?? []).some(
          (row) =>
            !clientIds.has(row.clientId) ||
            (row.bookingId &&
              !database.bookings.some(
                (booking) =>
                  booking.id === row.bookingId &&
                  booking.clientId === row.clientId,
              )),
        )
      ) {
        return jsonResponse(
          { error: "Dossier Omra sans client ou réservation correspondante." },
          { status: 409 },
        );
      }
      database.outbox = database.outbox.map((row) => ({
        ...row,
        synced: true,
      }));
      if (
        await compareAndSwapWorkspace(
          auth.user.tenantId,
          remote.revision,
          database,
        )
      ) {
        return jsonResponse({ database, syncedAt: new Date().toISOString() });
      }
    }
    return jsonResponse(
      { error: "Espace occupé. Nouvelle tentative automatique." },
      { status: 503 },
    );
  } catch {
    return jsonResponse(
      { error: "Serveur indisponible. Vos données restent sur cet appareil." },
      { status: 503 },
    );
  }
}
