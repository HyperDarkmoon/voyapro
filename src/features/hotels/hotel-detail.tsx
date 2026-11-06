"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  Badge,
  BackHeader,
  Button,
  Card,
  EmptyState,
  InfoRow,
  LinkButton,
  Money,
  PageSkeleton,
  Progress,
  Sheet,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { HotelForm } from "@/features/hotels/hotel-form";
import { BookingCard } from "@/features/bookings/booking-card";
import { occupancyForecast, recommendPrice } from "@/lib/ai";
import { hotelStats, roomsOccupiedOn } from "@/lib/domain";
import { formatMoney, toISODate } from "@/lib/format";
import {
  deleteHotel,
  saveHotel,
  useDatabase,
  useStoreReady,
} from "@/lib/store";

export function HotelDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const hotel = db.hotels.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!hotel) {
    return (
      <div>
        <BackHeader href="/hotels" label={t("Hôtels")} />
        <Card className="p-2">
          <EmptyState
            icon="building"
            title={t("Hôtel introuvable")}
            description={t("Cet établissement n’existe plus sur cet appareil.")}
            action={
              <LinkButton href="/hotels">{t("Retour aux hôtels")}</LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const stats = hotelStats(db, hotel.id);
  const today = toISODate(new Date());
  const occupiedToday = roomsOccupiedOn(db, hotel.id, today);
  const occupancyToday = hotel.roomsTotal
    ? occupiedToday / hotel.roomsTotal
    : 0;
  const forecast = occupancyForecast(db, hotel.id, 7);
  const advice = recommendPrice(db, hotel.id);
  const upcoming = stats.bookings
    .filter((booking) => booking.checkOut >= today)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    .slice(0, 4);

  const toggleStatus = () => {
    const result = saveHotel(
      {
        name: hotel.name,
        city: hotel.city,
        country: hotel.country,
        address: hotel.address,
        stars: hotel.stars,
        description: hotel.description,
        amenities: hotel.amenities,
        basePrice: hotel.basePrice,
        roomsTotal: hotel.roomsTotal,
        rating: hotel.rating,
        status: hotel.status === "active" ? "archived" : "active",
        tone: hotel.tone,
      },
      hotel.id,
    );
    toast(
      result.ok
        ? result.data.status === "active"
          ? "Hôtel réactivé."
          : "Hôtel archivé."
        : result.error,
      result.ok ? "success" : "danger",
    );
  };

  return (
    <div className="animate-rise space-y-4 pb-6">
      <BackHeader
        href="/hotels"
        label={t("Hôtels")}
        action={
          <Button
            size="sm"
            variant="outline"
            icon="edit"
            onClick={() => setEditOpen(true)}
          >
            {t("Modifier")}
          </Button>
        }
      />

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[23px] leading-tight font-semibold tracking-[-0.03em] text-ink">
            {hotel.name}
          </h1>
          <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-muted">
            <Icon name="map-pin" size={12} />
            {t(hotel.address || `${hotel.city}, ${hotel.country}`)}
          </p>
        </div>
        <Badge
          tone={
            hotel.status === "active"
              ? "success"
              : hotel.status === "draft"
                ? "warning"
                : "neutral"
          }
          dot
        >
          {t(
            hotel.status === "active"
              ? "Ouvert"
              : hotel.status === "draft"
                ? "Brouillon"
                : "Archivé",
          )}
        </Badge>
      </div>

      <div
        className={cn(
          "relative overflow-hidden rounded-[20px] p-5 text-white",
          `cover-${hotel.tone}`,
        )}
      >
        <div className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1">
              {Array.from({ length: hotel.stars }).map((_, index) => (
                <Icon
                  key={index}
                  name="star"
                  size={12}
                  filled
                  className="text-sun"
                />
              ))}
              <span className="ml-1.5 text-[10.5px] text-white/70">
                {t("Note ")}
                {t(hotel.rating)}/5
              </span>
            </div>
            <p className="mt-3 text-[10px] font-semibold tracking-[0.14em] uppercase opacity-65">
              {t("Tarif public")}
            </p>
            <p className="mt-0.5 text-[28px] leading-none font-semibold">
              {formatMoney(hotel.basePrice)}
              <span className="ml-1 text-[11px] font-normal opacity-70">
                / nuit
              </span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-60">
              {t("Occupation")}
            </p>
            <p className="text-[22px] font-semibold">
              {(occupancyToday * 100).toFixed(0)} %
            </p>
            <p className="text-[10px] opacity-70">
              {t(occupiedToday)} / {t(hotel.roomsTotal)}
              {t("chambres")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Revenu cumulé")}</p>
          <p className="mt-1 text-[14px] font-semibold text-ink">
            {formatMoney(stats.revenue)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Réservations")}</p>
          <p className="mt-1 text-[14px] font-semibold text-ink">
            {t(stats.count)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Libres ce soir")}</p>
          <p
            className={cn(
              "mt-1 text-[14px] font-semibold",
              stats.freeToday === 0 ? "text-red-600" : "text-ink",
            )}
          >
            {t(stats.freeToday)}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Disponibilité · 7 jours")}
              </h2>
              <span className="text-[10px] text-muted">
                {t("Occupation projetée")}
              </span>
            </div>
            <div className="mt-3 flex items-end gap-2">
              {forecast.map((point) => {
                const free = Math.max(
                  0,
                  hotel.roomsTotal -
                    Math.round(point.projected * hotel.roomsTotal),
                );
                return (
                  <div
                    key={point.date}
                    className="flex flex-1 flex-col items-center gap-1"
                  >
                    <span className="text-[9px] font-medium text-muted">
                      {Math.round(point.projected * 100)}%
                    </span>
                    <div className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-canvas">
                      <div
                        className={cn(
                          "w-full rounded-lg bg-gradient-to-t transition-all",
                          point.projected > 0.85
                            ? "from-red-500 to-coral"
                            : point.projected > 0.6
                              ? "from-amber-500 to-sun"
                              : "from-brand-600 to-brand-400",
                        )}
                        style={{
                          height: `${Math.round(point.projected * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] font-medium text-muted capitalize">
                      {t(point.label)}
                    </span>
                    <span className="text-[8.5px] text-muted">
                      {t(free)}
                      {t(" libres")}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("À propos")}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              {t(
                hotel.description ||
                  "Aucune description renseignée pour cet établissement.",
              )}
            </p>
            {t(
              hotel.amenities.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {hotel.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="rounded-full bg-canvas px-2.5 py-1 text-[10.5px] font-medium text-ink-soft"
                    >
                      {t(amenity)}
                    </span>
                  ))}
                </div>
              ),
            )}
            <div className="mt-3 border-t border-line pt-2">
              <InfoRow
                label={t("Capacité totale")}
                value={`${hotel.roomsTotal} chambres`}
                icon="bed"
              />
              <InfoRow
                label={t("Adresse")}
                value={hotel.address || "—"}
                icon="map-pin"
              />
              <InfoRow label={t("Pays")} value={hotel.country} icon="globe" />
            </div>
          </Card>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Séjours à venir")}
              </h2>
              <Link
                href="/reservations"
                className="text-[11px] font-semibold text-brand-700"
              >
                {t("Tout voir")}
              </Link>
            </div>
            <div className="space-y-2">
              {t(
                upcoming.length ? (
                  upcoming.map((booking) => (
                    <BookingCard
                      key={booking.id}
                      booking={booking}
                      db={db}
                      compact
                    />
                  ))
                ) : (
                  <Card className="p-4 text-center text-[11.5px] text-muted">
                    {t("Aucun séjour planifié.")}
                  </Card>
                ),
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <Card className="border-brand-100 bg-brand-50/50 p-4">
            <div className="flex items-center gap-2">
              <Icon name="sparkles" size={14} className="text-brand-700" />
              <h2 className="text-[12.5px] font-semibold text-ink">
                {t("Tarif conseillé")}
              </h2>
              <Badge tone="brand" className="ml-auto">
                {t("IA locale")}
              </Badge>
            </div>
            {t(
              advice ? (
                <>
                  <div className="mt-2 flex items-baseline gap-2">
                    <Money
                      value={advice.recommendedPrice}
                      className="text-[22px] font-semibold text-brand-800"
                    />
                    <span className="text-[10.5px] text-muted">/ nuit</span>
                    <span className="ml-auto text-[10.5px] font-semibold text-ink-soft">
                      {t(
                        advice.recommendedPrice > advice.currentPrice
                          ? "+"
                          : "",
                      )}
                      {Math.round(
                        ((advice.recommendedPrice - advice.currentPrice) /
                          advice.currentPrice) *
                          100,
                      )}{" "}
                      %
                    </span>
                  </div>
                  <Progress
                    value={advice.occupancy}
                    className="mt-2"
                    tone={advice.occupancy > 0.75 ? "sun" : "brand"}
                  />
                  <p className="mt-1 text-[10px] text-muted">
                    {t("Occupation projetée 7 j :")}
                    {(advice.occupancy * 100).toFixed(0)}
                    {t(" % · indice heuristique ")}
                    {(advice.confidence * 100).toFixed(0)} %
                  </p>
                  <ul className="mt-2 space-y-1">
                    {advice.factors.slice(0, 3).map((factor) => (
                      <li
                        key={factor.label}
                        className="flex items-center justify-between gap-2 text-[10.5px] text-ink-soft"
                      >
                        <span className="truncate">{t(factor.label)}</span>
                        <span
                          className={
                            factor.impact >= 0
                              ? "font-semibold text-emerald-600"
                              : "font-semibold text-red-500"
                          }
                        >
                          {t(factor.impact > 0 ? "+" : "")}
                          {t(factor.impact)} %
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-2 text-[11px] text-muted">
                  {t("Pas assez de données pour conseiller un tarif.")}
                </p>
              ),
            )}
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Gestion")}
            </h2>
            <div className="mt-3 space-y-2">
              <Button
                variant="outline"
                icon="edit"
                className="w-full justify-start"
                onClick={() => setEditOpen(true)}
              >
                {t("Modifier les informations")}
              </Button>
              <Button
                variant="outline"
                icon={hotel.status === "active" ? "lock" : "check-circle"}
                className="w-full justify-start"
                onClick={toggleStatus}
              >
                {t(
                  hotel.status === "active"
                    ? "Archiver l’hôtel"
                    : "Réactiver l’hôtel",
                )}
              </Button>
              <Button
                variant="ghost"
                icon="trash"
                className="w-full justify-start text-red-600 hover:bg-red-50"
                onClick={() => {
                  const result = deleteHotel(hotel.id);
                  toast(
                    result.ok ? "Hôtel supprimé." : result.error,
                    result.ok ? "success" : "danger",
                  );
                  if (result.ok) router.push("/hotels");
                }}
              >
                {t("Supprimer définitivement")}
              </Button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {t(
                "Un hôtel avec des réservations ne peut pas être supprimé : archivez-le pour conserver l’historique.",
              )}
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Réservations liées")}
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              {t(stats.count)}
              {t(" séjour(s) · ")}
              {formatMoney(stats.revenue)}
              {t("de volume")}
            </p>
            <Link
              href={asRoute("/reservations")}
              className="mt-2 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-semibold text-brand-700"
            >
              {t("Ouvrir le registre")}
              <Icon name="arrow-right" size={13} />
            </Link>
          </Card>
        </div>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("Modifier l’hôtel")}
        description={t(
          "Les changements s’appliquent immédiatement aux nouvelles réservations.",
        )}
        size="lg"
      >
        <HotelForm hotel={hotel} onDone={() => setEditOpen(false)} />
      </Sheet>
    </div>
  );
}
