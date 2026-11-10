"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { Card, Field, Input, PageHeader, Button, useToast } from "@/components/ui";
import { portalRequest } from "./portal-client";
import type { PortalData } from "./portal-client";


export function ClientReserve({ data, refresh }: { data?: PortalData; refresh: () => void }) {
  useLanguage();
  const toast = useToast();
  const [hotelId, setHotelId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await portalRequest("/api/portals/reservations", "POST", { hotelId, checkIn, checkOut, roomType: "double", travellers: 1 });
      toast(t("Demande de réservation envoyée."), "success");
      refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : t("Modification impossible."), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-rise space-y-4">
      <PageHeader eyebrow={t("Mes voyages")} title={t("Réserver un hôtel")} subtitle={t("Choisissez un hôtel et vos dates. La demande sera confirmée par l’agence.")} />
      <Card className="space-y-4 p-5">
        <form className="space-y-3" onSubmit={submit}>
          <Field label={t("Hôtel")} htmlFor="reserve-hotel">
            <select id="reserve-hotel" value={hotelId} onChange={(event) => setHotelId(event.target.value)} className="h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px]" required>
              <option value="">{t("Choisir un hôtel")}</option>
              {(data?.hotels ?? []).map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name} · {hotel.city} · {hotel.basePrice} TND/nuit
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Arrivée")} htmlFor="reserve-in">
              <Input id="reserve-in" type="date" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required />
            </Field>
            <Field label={t("Départ")} htmlFor="reserve-out">
              <Input id="reserve-out" type="date" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required />
            </Field>
          </div>
          <Button type="submit" disabled={busy} size="sm" icon="check">
            {busy ? t("Mise à jour…") : t("Envoyer la demande")}
          </Button>
        </form>
      </Card>
    </div>
  );
}
