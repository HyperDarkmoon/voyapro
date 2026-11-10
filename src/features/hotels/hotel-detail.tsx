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
  PageSkeleton,
  Sheet,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { HotelForm } from "@/features/hotels/hotel-form";
import { HotelAvailabilityCalendar } from "@/features/hotels/hotel-availability-calendar";
import { HotelBlockouts } from "@/features/hotels/hotel-blockouts";
import { HotelWaitlist } from "@/features/hotels/hotel-waitlist";
import { HotelKpis } from "@/features/hotels/hotel-kpis";
import { HotelLocationCard } from "@/features/hotels/hotel-location";
import { HotelProfitability } from "@/features/hotels/hotel-profitability";
import { HotelRatePlans } from "@/features/hotels/hotel-rate-plans";
import { HotelRevenueManagement } from "@/features/hotels/hotel-revenue-management";
import { HotelRoomTypes } from "@/features/hotels/hotel-room-types";
import { HotelWeatherCard } from "@/features/hotels/hotel-weather";
import { useHotelWeather } from "@/features/hotels/use-hotel-weather";
import { BookingCard } from "@/features/bookings/booking-card";
import { useHotelHolidays } from "@/features/hotels/use-hotel-holidays";
import { occupancyForecast, recommendPrice } from "@/lib/ai";
import { hotelStats } from "@/lib/domain";
import { formatMoney, toISODate } from "@/lib/format";
import { holidayDemandSignal, holidayYears, hotelCountryCode } from "@/lib/holidays";
import { dayInventory, hasRoomTypes, hotelFromPrice } from "@/lib/hotel-inventory";
import { hotelPerformanceMetrics, metricsPeriod, type MetricsPeriodKind } from "@/lib/hotel-metrics";
import { deleteHotel, saveHotel, useDatabase, useStoreReady } from "@/lib/store";
import { weatherDemandSignal } from "@/lib/weather";

export function HotelDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [period, setPeriod] = useState<MetricsPeriodKind>("past30");
  const hotel = db.hotels.find((item) => item.id === id);
  const weatherState = useHotelWeather(hotel?.location ?? undefined);
  const holidayState = useHotelHolidays(
    hotel ? hotelCountryCode({ ...hotel, location: hotel.location ?? undefined }) : null,
    holidayYears(new Date(), 30),
  );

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
            action={<LinkButton href="/hotels">{t("Retour aux hôtels")}</LinkButton>}
          />
        </Card>
      </div>
    );
  }

  const stats = hotelStats(db, hotel.id);
  const today = toISODate(new Date());
  const tonight = dayInventory(db, hotel, today);
  const sellableTonight = Math.max(0, tonight.capacity - tonight.blocked);
  const forecast = occupancyForecast(db, hotel.id, 7);
  const projected = forecast.reduce((sum, point) => sum + point.projected, 0) / Math.max(1, forecast.length);
  const forecastReady = weatherState.status === "ready" || weatherState.status === "stale";
  const weatherSignal = forecastReady ? weatherDemandSignal(hotel, weatherState.weather, projected) : null;
  const holidaysReady = holidayState.status === "ready" || holidayState.status === "stale";
  const holidaySignal = holidaysReady ? holidayDemandSignal(holidayState.holidays) : null;
  const advice = recommendPrice(db, hotel.id, new Date(), { weather: weatherSignal, holidays: holidaySignal });
  const performance = hotelPerformanceMetrics(db, hotel, metricsPeriod(period));
  const typed = hasRoomTypes(hotel);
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
    toast(result.ok ? (result.data.status === "active" ? "Hôtel réactivé." : "Hôtel archivé.") : result.error, result.ok ? "success" : "danger");
  };

  return (
    <div className="animate-rise space-y-4 pb-6">
      <BackHeader
        href="/hotels"
        label={t("Hôtels")}
        action={
          <Button size="sm" variant="outline" icon="edit" onClick={() => setEditOpen(true)}>{t("Modifier")}</Button>
        }
      />

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[23px] leading-tight font-semibold tracking-[-0.03em] text-ink">{hotel.name}</h1>
          <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-muted">
            <Icon name="map-pin" size={12} />
            {t(hotel.address || `${hotel.city}, ${hotel.country}`)}
          </p>
        </div>
        <Badge tone={hotel.status === "active" ? "success" : hotel.status === "draft" ? "warning" : "neutral"} dot>
          {t(hotel.status === "active" ? "Ouvert" : hotel.status === "draft" ? "Brouillon" : "Archivé")}
        </Badge>
      </div>

      <div className={cn("relative overflow-hidden rounded-[20px] p-5 text-white", `cover-${hotel.tone}`)}>
        <div className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1">
              {Array.from({ length: hotel.stars }).map((_, index) => (
                <Icon key={index} name="star" size={12} filled className="text-sun" />
              ))}
              <span className="ml-1.5 text-[10.5px] text-white/70">{t("Note ")}{t(hotel.rating)}/5</span>
            </div>
            <p className="mt-3 text-[10px] font-semibold tracking-[0.14em] uppercase opacity-65">
              {t(typed ? "À partir de" : "Tarif public")}
            </p>
            <p className="mt-0.5 text-[28px] leading-none font-semibold">
              {formatMoney(typed ? hotelFromPrice(hotel) : hotel.basePrice)}
              <span className="ml-1 text-[11px] font-normal opacity-70">/ nuit</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase opacity-60">{t("Occupation")}</p>
            <p className="text-[22px] font-semibold">{(tonight.occupancy * 100).toFixed(0)} %</p>
            <p className="text-[10px] opacity-70">
              {t(tonight.sold)} / {t(sellableTonight)}{t("chambres")}{t(tonight.blocked > 0 ? ` · ${tonight.blocked} bloquée${tonight.blocked > 1 ? "s" : ""}` : "")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Revenu cumulé")}</p>
          <p className="mt-1 text-[14px] font-semibold text-ink">{formatMoney(stats.revenue)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Réservations")}</p>
          <p className="mt-1 text-[14px] font-semibold text-ink">{t(stats.count)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Libres ce soir")}</p>
          <p className={cn("mt-1 text-[14px] font-semibold", stats.freeToday === 0 ? "text-red-600" : "text-ink")}>
            {t(stats.freeToday)}
          </p>
        </Card>
      </div>

      <HotelKpis performance={performance} period={period} onPeriodChange={setPeriod} />

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <div className="min-w-0 space-y-4">
          <HotelAvailabilityCalendar db={db} hotel={hotel} holidays={holidayState.holidays} />
          <HotelRoomTypes db={db} hotel={hotel} onEdit={() => setEditOpen(true)} />
          <HotelRatePlans hotel={hotel} />
          <HotelBlockouts hotel={hotel} />
          <HotelWaitlist db={db} hotel={hotel} />

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">{t("À propos")}</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              {t(hotel.description || "Aucune description renseignée pour cet établissement.")}
            </p>
            {t(hotel.amenities.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {hotel.amenities.map((amenity) => (
                  <span key={amenity} className="rounded-full bg-canvas px-2.5 py-1 text-[10.5px] font-medium text-ink-soft">
                    {t(amenity)}
                  </span>
                ))}
              </div>
            ))}
            <div className="mt-3 border-t border-line pt-2">
              <InfoRow label={t("Capacité totale")} value={`${hotel.roomsTotal} chambres`} icon="bed" />
              <InfoRow label={t("Adresse")} value={hotel.address || "—"} icon="map-pin" />
              <InfoRow label={t("Pays")} value={hotel.country} icon="globe" />
            </div>
          </Card>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">{t("Séjours à venir")}</h2>
              <Link href="/reservations" className="text-[11px] font-semibold text-brand-700">{t("Tout voir")}</Link>
            </div>
            <div className="space-y-2">
              {t(upcoming.length ? (
                upcoming.map((booking) => <BookingCard key={booking.id} booking={booking} db={db} compact />)
              ) : (
                <Card className="p-4 text-center text-[11.5px] text-muted">{t("Aucun séjour planifié.")}</Card>
              ))}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <HotelRevenueManagement hotel={hotel} advice={advice} forecast={forecast} />
          <HotelWeatherCard state={weatherState} signal={weatherSignal} />
          <HotelLocationCard hotel={hotel} />
          <HotelProfitability performance={performance} onEdit={() => setEditOpen(true)} />

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">{t("Gestion")}</h2>
            <div className="mt-3 space-y-2">
              <Button variant="outline" icon="edit" className="w-full justify-start" onClick={() => setEditOpen(true)}>{t("Modifier les informations")}</Button>
              <Button
                variant="outline"
                icon={hotel.status === "active" ? "lock" : "check-circle"}
                className="w-full justify-start"
                onClick={toggleStatus}
              >
                {t(hotel.status === "active" ? "Archiver l’hôtel" : "Réactiver l’hôtel")}
              </Button>
              <Button
                variant="ghost"
                icon="trash"
                className="w-full justify-start text-red-600 hover:bg-red-50"
                onClick={() => {
                  const result = deleteHotel(hotel.id);
                  toast(result.ok ? "Hôtel supprimé." : result.error, result.ok ? "success" : "danger");
                  if (result.ok) router.push("/hotels");
                }}
              >{t("Supprimer définitivement")}</Button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">{t("Un hôtel avec des réservations ne peut pas être supprimé : archivez-le pour conserver l’historique.")}</p>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">{t("Réservations liées")}</h2>
            <p className="mt-1 text-[11px] text-muted">
              {t(stats.count)}{t(" séjour(s) · ")}{formatMoney(stats.revenue)}{t("de volume")}</p>
            <Link
              href={asRoute("/reservations")}
              className="mt-2 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-semibold text-brand-700"
            >{t("Ouvrir le registre")}<Icon name="arrow-right" size={13} />
            </Link>
          </Card>
        </div>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("Modifier l’hôtel")}
        description={t("Les changements s’appliquent immédiatement aux nouvelles réservations.")}
        size="lg"
      >
        <HotelForm hotel={hotel} onDone={() => setEditOpen(false)} />
      </Sheet>
    </div>
  );
}
