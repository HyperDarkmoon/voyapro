"use client";

import { useRouter } from "next/navigation";
import { Badge, Button, Card, Money, asRoute, cn, useToast } from "@/components/ui";
import { daysBetween, formatDate, nightsLabel } from "@/lib/format";
import { getWaitlist, offeredWaitlistIds } from "@/lib/hotel-waitlist";
import { cancelWaitlist, convertWaitlist } from "@/lib/store";
import type { Database, Hotel, WaitlistEntry } from "@/lib/types";

export function HotelWaitlist({ db, hotel }: { db: Database; hotel: Hotel }) {
  const toast = useToast();
  const router = useRouter();
  const offered = offeredWaitlistIds(db, hotel.id);
  const rows = getWaitlist(db)
    .filter((entry) => entry.hotelId === hotel.id && entry.status === "waiting")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const convert = (entry: WaitlistEntry) => {
    const result = convertWaitlist(entry.id);
    if (!result.ok) {
      toast(result.error, "danger");
      return;
    }
    toast(`Réservation ${result.data.reference} créée au prix figé.`);
    router.push(asRoute(`/reservations/${result.data.id}`));
  };

  const cancel = (entry: WaitlistEntry) => {
    const result = cancelWaitlist(entry.id);
    toast(result.ok ? "Demande retirée." : result.error, result.ok ? "success" : "danger");
  };

  return (
    <Card className="p-4">
      <h2 className="text-[13px] font-semibold text-ink">Liste d’attente</h2>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">
        Première demande servie en premier. Le prix est celui du jour de l’inscription, pas le tarif du jour de la conversion.
      </p>
      <div className="mt-3 space-y-2">
        {rows.length === 0 && (
          <p className="rounded-xl bg-canvas px-3 py-3 text-center text-[11px] text-muted">Aucune demande en attente.</p>
        )}
        {rows.map((entry) => {
          const client = db.clients.find((item) => item.id === entry.clientId);
          const ready = offered.has(entry.id);
          return (
            <div key={entry.id} className="rounded-xl bg-canvas px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-ink">
                    {client ? `${client.firstName} ${client.lastName}` : "Client retiré"}
                    <Badge tone={ready ? "success" : "neutral"} className="px-2 py-0 text-[9.5px]">
                      {ready ? "Chambre libre" : "En attente"}
                    </Badge>
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {entry.roomTypeName ?? "Sans catégorie"} · {entry.rooms} chambre{entry.rooms > 1 ? "s" : ""} · {entry.guests} pers.
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {formatDate(entry.checkIn)} → {formatDate(entry.checkOut)} · {nightsLabel(daysBetween(entry.checkIn, entry.checkOut))}
                  </p>
                  <p className={cn("text-[11px] font-medium text-ink")}>
                    Prix figé <Money value={entry.total} />
                  </p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Button size="sm" disabled={!ready} onClick={() => convert(entry)}>
                  Créer la réservation
                </Button>
                <Button size="sm" variant="ghost" onClick={() => cancel(entry)}>
                  Retirer
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
