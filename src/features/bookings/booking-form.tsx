"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import {
  BackHeader,
  Button,
  Card,
  Field,
  Input,
  LinkButton,
  Money,
  PageSkeleton,
  Select,
  Switch,
  Textarea,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { StayRecommendation } from "@/features/bookings/stay-recommendation";
import { availableRooms, quoteStay, type BookingDraft } from "@/lib/domain";
import { addDays, daysBetween, formatMoney, toISODate } from "@/lib/format";
import {
  createBooking,
  updateBooking,
  useDatabase,
  useStoreReady,
} from "@/lib/store";
import type { Booking } from "@/lib/types";

export function BookingFormView({ booking }: { booking?: Booking }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const router = useRouter();
  const toast = useToast();
  const mode = booking ? "edit" : "create";

  const [clientId, setClientId] = useState(booking?.clientId ?? "");
  const [hotelId, setHotelId] = useState(booking?.hotelId ?? "");
  const [agencyId, setAgencyId] = useState(booking?.agencyId ?? "");
  const [checkIn, setCheckIn] = useState(
    booking?.checkIn ?? toISODate(addDays(new Date(), 1)),
  );
  const [checkOut, setCheckOut] = useState(
    booking?.checkOut ?? toISODate(addDays(new Date(), 3)),
  );
  const [guests, setGuests] = useState(booking?.guests ?? 2);
  const [rooms, setRooms] = useState(booking?.rooms ?? 1);
  const [channel, setChannel] = useState<BookingDraft["channel"]>(
    booking?.channel ?? "direct",
  );
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [confirmNow, setConfirmNow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hotel = db.hotels.find((item) => item.id === hotelId);
  const agencies = db.agencies.filter(
    (agency) => agency.status === "active" || agency.id === booking?.agencyId,
  );

  const nights = Math.max(0, daysBetween(checkIn, checkOut));
  const quote =
    hotel && nights > 0 ? quoteStay(hotel, checkIn, checkOut, rooms) : null;
  const free =
    hotel && nights > 0
      ? availableRooms(db, hotel.id, checkIn, checkOut, booking?.id)
      : 0;
  const enoughRooms = quote ? rooms <= free : false;

  const editable =
    !booking || ["pending", "confirmed"].includes(booking.status);

  const draft: BookingDraft = useMemo(
    () => ({
      clientId,
      hotelId,
      agencyId: agencyId || null,
      checkIn,
      checkOut,
      guests,
      rooms,
      channel,
      notes,
    }),
    [
      clientId,
      hotelId,
      agencyId,
      checkIn,
      checkOut,
      guests,
      rooms,
      channel,
      notes,
    ],
  );

  if (!ready) return <PageSkeleton />;

  if (booking && !editable) {
    return (
      <div>
        <BackHeader href={`/reservations/${booking.id}`} />
        <Card className="p-6 text-center">
          <Icon name="lock" size={26} className="mx-auto text-muted" />
          <p className="mt-3 text-sm font-semibold text-ink">
            {t("Modification impossible")}
          </p>
          <p className="mt-1 text-xs text-muted">
            {t("Une réservation «")}
            {t(booking.status)}
            {t(
              "» ne peut plus être modifiée. Contactez le support pour un ajustement exceptionnel.",
            )}
          </p>
          <LinkButton
            href={`/reservations/${booking.id}`}
            className="mt-4"
            variant="outline"
          >
            {t("Retour à la réservation")}
          </LinkButton>
        </Card>
      </div>
    );
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = booking
      ? updateBooking(booking.id, draft)
      : createBooking(draft, confirmNow);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      toast(result.error, "danger");
      return;
    }
    toast(
      booking
        ? "Réservation mise à jour."
        : confirmNow
          ? "Réservation créée et confirmée."
          : "Option créée en attente.",
      "success",
    );
    router.push(asRoute(`/reservations/${result.data.id}`));
  };

  return (
    <form onSubmit={submit} className="animate-rise pb-24 lg:pb-0">
      <BackHeader
        href={booking ? `/reservations/${booking.id}` : "/reservations"}
        label={booking ? "Réservation" : "Réservations"}
      />

      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
          {t(mode === "edit" ? "Modifier" : "Nouvelle")}
        </p>
        <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-ink">
          {t(
            booking ? `Modifier ${booking.reference}` : "Créer une réservation",
          )}
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          {t(
            "Tarif, disponibilité et politiques sont vérifiés automatiquement.",
          )}
        </p>
      </div>

      {t(
        error && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl bg-red-50 px-3.5 py-3 text-[12px] font-medium text-red-700 ring-1 ring-red-100">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            {t(error)}
          </div>
        ),
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Voyageur")}
              </h2>
              <Link
                href="/clients/new"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700"
              >
                <Icon name="plus" size={11} />
                {t("Nouveau client")}
              </Link>
            </div>
            <Field label={t("Client")} required>
              <Select
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                required
              >
                <option value="">{t("Sélectionner un client…")}</option>
                {db.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.firstName} {client.lastName} — {client.email}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Canal")} hint={t("Origine")}>
                <Select
                  value={channel}
                  onChange={(event) =>
                    setChannel(event.target.value as BookingDraft["channel"])
                  }
                >
                  <option value="direct">{t("Direct")}</option>
                  <option value="agency">{t("Agence")}</option>
                  <option value="online">{t("En ligne")}</option>
                </Select>
              </Field>
              <Field label={t("Agence partenaire")} hint={t("Optionnel")}>
                <Select
                  value={agencyId}
                  onChange={(event) => setAgencyId(event.target.value)}
                >
                  <option value="">{t("Aucune")}</option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name} ({Math.round(agency.commissionRate * 100)}{" "}
                      %)
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          <Card className="space-y-4 p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Séjour")}
            </h2>
            <StayRecommendation
              selectedId={hotelId}
              checkIn={checkIn}
              checkOut={checkOut}
              rooms={rooms}
              bookingId={booking?.id}
              onPick={setHotelId}
            />
            <Field label={t("Hôtel")} required>
              <Select
                value={hotelId}
                onChange={(event) => setHotelId(event.target.value)}
                required
              >
                <option value="">{t("Sélectionner un hôtel…")}</option>
                {db.hotels.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    disabled={item.status !== "active"}
                  >
                    {item.name} · {t(item.city)} · {formatMoney(item.basePrice)}{" "}
                    / nuit
                    {t(item.status !== "active" ? " (indisponible)" : "")}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Arrivée")} required>
                <Input
                  type="date"
                  value={checkIn}
                  min={booking ? undefined : toISODate(new Date())}
                  onChange={(event) => {
                    setCheckIn(event.target.value);
                    if (event.target.value >= checkOut) {
                      setCheckOut(
                        toISODate(addDays(new Date(event.target.value), 2)),
                      );
                    }
                  }}
                  required
                />
              </Field>
              <Field label={t("Départ")} required>
                <Input
                  type="date"
                  value={checkOut}
                  min={toISODate(addDays(new Date(checkIn), 1))}
                  onChange={(event) => setCheckOut(event.target.value)}
                  required
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Chambres")} hint={t("max 4 pers./ch.")}>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label={t("Retirer une chambre")}
                    onClick={() => setRooms((value) => Math.max(1, value - 1))}
                  >
                    −
                  </Button>
                  <Input
                    type="number"
                    min={1}
                    max={hotel?.roomsTotal ?? 1}
                    value={rooms}
                    onChange={(event) =>
                      setRooms(Math.max(1, Number(event.target.value) || 1))
                    }
                    className="text-center"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label={t("Ajouter une chambre")}
                    onClick={() =>
                      setRooms((value) =>
                        Math.min(hotel?.roomsTotal ?? 9, value + 1),
                      )
                    }
                  >
                    +
                  </Button>
                </div>
              </Field>
              <Field label={t("Voyageurs")}>
                <Input
                  type="number"
                  min={1}
                  max={rooms * 4}
                  value={guests}
                  onChange={(event) =>
                    setGuests(Math.max(1, Number(event.target.value) || 1))
                  }
                />
              </Field>
            </div>

            <Field label={t("Notes internes")} hint={t("Visible en interne")}>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t(
                  "Demandes particulières, heure d’arrivée, allergies…",
                )}
                rows={3}
              />
            </Field>

            {t(
              mode === "create" && (
                <div className="rounded-xl bg-canvas px-3 py-2.5">
                  <Switch
                    checked={confirmNow}
                    onChange={setConfirmNow}
                    label={t("Confirmer immédiatement")}
                    description={t(
                      "Sinon la réservation reste en option, en attente d’acompte.",
                    )}
                  />
                </div>
              ),
            )}
          </Card>
        </div>

        <div className="space-y-3 lg:sticky lg:top-6">
          <Card className="overflow-hidden">
            <div
              className={cn(
                "p-4 text-white",
                hotel ? `cover-${hotel.tone}` : "bg-ink",
              )}
            >
              <p className="text-[10px] font-semibold tracking-[0.14em] uppercase opacity-70">
                {t("Aperçu du séjour")}
              </p>
              <p className="mt-1 text-[17px] font-semibold">
                {t(hotel?.name ?? "Choisissez un hôtel")}
              </p>
              <p className="text-[11px] opacity-75">
                {t(
                  hotel
                    ? `${hotel.city}, ${hotel.country}`
                    : "Tarifs et disponibilités",
                )}
              </p>
              {t(
                hotel && (
                  <div className="mt-2 flex items-center gap-1 text-[11px]">
                    <Icon name="star" size={11} filled />
                    {t(hotel.rating)} · {t(hotel.stars)}
                    {t("étoiles")}
                  </div>
                ),
              )}
            </div>
            <div className="space-y-2 p-4">
              {t(
                quote ? (
                  <>
                    <div className="flex items-center justify-between text-[12px] text-muted">
                      <span>
                        {formatMoney(quote.nightlyRate)} × {t(nights)}
                        {t(" nuit")}
                        {t(nights > 1 ? "s" : "")} × {t(rooms)}
                      </span>
                      <Money value={quote.subtotal} className="text-ink" />
                    </div>
                    <div className="flex items-center justify-between text-[12px] text-muted">
                      <span>{t("TVA (10 %)")}</span>
                      <Money value={quote.taxes} className="text-ink" />
                    </div>
                    <div className="my-2 h-px bg-line" />
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-ink">
                        {t("Total")}
                      </span>
                      <Money
                        value={quote.total}
                        className="text-[18px] font-semibold text-ink"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span>{t("Acompte conseillé (30 %)")}</span>
                      <Money value={quote.deposit} />
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl bg-canvas px-3 py-3 text-center text-[11.5px] text-muted">
                    {t(
                      "Renseignez l’hôtel et les dates pour calculer le tarif.",
                    )}
                  </p>
                ),
              )}

              {t(
                hotel && nights > 0 && (
                  <div
                    className={cn(
                      "mt-1 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] font-medium",
                      enoughRooms
                        ? "bg-brand-50 text-brand-800"
                        : "bg-amber-50 text-amber-800",
                    )}
                  >
                    <Icon
                      name={enoughRooms ? "check-circle" : "alert"}
                      size={14}
                      className="mt-0.5 shrink-0"
                    />
                    {t(
                      enoughRooms
                        ? `${free} chambre${free > 1 ? "s" : ""} libre${free > 1 ? "s" : ""} sur ces dates.`
                        : `Seulement ${free} chambre${free > 1 ? "s" : ""} libre${free > 1 ? "s" : ""} — réduisez la quantité.`,
                    )}
                  </div>
                ),
              )}
            </div>
          </Card>

          <Button
            type="submit"
            size="lg"
            className="hidden w-full lg:inline-flex"
            disabled={submitting}
          >
            {t(
              submitting
                ? "Enregistrement…"
                : mode === "edit"
                  ? "Enregistrer les modifications"
                  : "Créer la réservation",
            )}
            <Icon name="arrow-right" size={16} />
          </Button>

          <p className="hidden text-center text-[10px] leading-relaxed text-muted lg:block">
            {t(
              "Les disponibilités sont vérifiées chambre par chambre sur toute la période.",
            )}
          </p>
        </div>
      </div>

      <div className="glass no-print fixed inset-x-0 bottom-[68px] z-20 border-t border-line px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] text-muted">{t("Total estimé")}</p>
            <p className="text-[16px] font-semibold text-ink">
              {t(quote ? <Money value={quote.total} /> : "—")}
            </p>
          </div>
          <Button
            type="submit"
            size="lg"
            className="flex-1"
            disabled={submitting}
          >
            {t(submitting ? "…" : mode === "edit" ? "Enregistrer" : "Créer")}
          </Button>
        </div>
      </div>
    </form>
  );
}
