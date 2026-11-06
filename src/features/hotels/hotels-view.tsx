"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Fab } from "@/components/app-shell";
import { Icon } from "@/components/icons";
import {
  Card,
  EmptyState,
  FilterChips,
  LinkButton,
  PageHeader,
  PageSkeleton,
  SearchInput,
  asRoute,
  cn,
} from "@/components/ui";
import { useDatabase, useStoreReady } from "@/lib/store";
import { hotelStats, occupancyRate, roomsOccupiedOn } from "@/lib/domain";
import { formatMoney, toISODate } from "@/lib/format";

type CityFilter = string;

export function HotelsView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<CityFilter>("all");
  const [status, setStatus] = useState<"all" | "active" | "draft" | "archived">(
    "all",
  );

  const cities = useMemo(
    () => Array.from(new Set(db.hotels.map((hotel) => hotel.city))).sort(),
    [db.hotels],
  );
  const today = toISODate(new Date());
  const occupancy = occupancyRate(db);

  const hotels = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return db.hotels
      .filter((hotel) => {
        if (city !== "all" && hotel.city !== city) return false;
        if (status !== "all" && hotel.status !== status) return false;
        if (!needle) return true;
        return [hotel.name, hotel.city, hotel.country, ...hotel.amenities].some(
          (value) => value.toLowerCase().includes(needle),
        );
      })
      .sort(
        (a, b) =>
          Number(b.status === "active") - Number(a.status === "active") ||
          a.name.localeCompare(b.name),
      );
  }, [db.hotels, query, city, status]);

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow={t("Portefeuille")}
        title={t("Hôtels")}
        subtitle={t(
          "Tarifs, capacité et disponibilités de vos établissements.",
        )}
        action={
          <LinkButton
            href="/hotels/new"
            icon="plus"
            className="hidden lg:inline-flex"
          >
            {t("Ajouter un hôtel")}
          </LinkButton>
        }
      />

      <Card className="flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[11px] text-muted">
            {t("Occupation moyenne aujourd’hui")}
          </p>
          <p className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-ink">
            {(occupancy * 100).toFixed(0)} %
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted">{t("Établissements actifs")}</p>
          <p className="mt-1 text-[15px] font-semibold text-ink">
            {t(db.hotels.filter((hotel) => hotel.status === "active").length)} /{" "}
            {t(db.hotels.length)}
          </p>
          <p className="text-[10px] text-muted">
            {db.hotels.reduce((sum, hotel) => sum + hotel.roomsTotal, 0)}
            {t("chambres au total")}
          </p>
        </div>
      </Card>

      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder={t("Nom, ville, équipement…")}
      />
      <FilterChips
        options={[
          { value: "all", label: "Toutes les villes", count: db.hotels.length },
          ...cities.map((item) => ({
            value: item,
            label: item,
            count: db.hotels.filter((hotel) => hotel.city === item).length,
          })),
        ]}
        value={city}
        onChange={setCity}
      />
      <FilterChips
        options={[
          { value: "all", label: "Tous statuts" },
          { value: "active", label: "Ouverts" },
          { value: "draft", label: "Brouillons" },
          { value: "archived", label: "Archivés" },
        ]}
        value={status}
        onChange={setStatus}
      />

      {t(
        hotels.length === 0 ? (
          <Card className="p-2">
            <EmptyState
              icon="building"
              title={t("Aucun hôtel")}
              description={t(
                "Ajoutez votre premier établissement pour commencer à réserver.",
              )}
              action={
                <LinkButton href="/hotels/new" icon="plus">
                  {t("Ajouter un hôtel")}
                </LinkButton>
              }
            />
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {hotels.map((hotel) => {
              const occupied = roomsOccupiedOn(db, hotel.id, today);
              const free = Math.max(0, hotel.roomsTotal - occupied);
              const stats = hotelStats(db, hotel.id);
              return (
                <Link
                  key={hotel.id}
                  href={asRoute(`/hotels/${hotel.id}`)}
                  className="group overflow-hidden rounded-2xl bg-white ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.997]"
                >
                  <div
                    className={cn(
                      "relative h-[104px] p-3 text-white",
                      `cover-${hotel.tone}`,
                    )}
                  >
                    <div className="pointer-events-none absolute -top-8 -right-4 size-24 rounded-full bg-white/10 blur-lg" />
                    <div className="relative flex items-start justify-between">
                      <span className="rounded-full bg-black/20 px-2 py-0.5 text-[9.5px] font-semibold backdrop-blur-sm">
                        {t(
                          hotel.status === "active"
                            ? "Ouvert"
                            : hotel.status === "draft"
                              ? "Brouillon"
                              : "Archivé",
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 text-[9.5px] font-semibold backdrop-blur-sm">
                        <Icon
                          name="star"
                          size={9}
                          filled
                          className="text-sun"
                        />
                        {t(hotel.rating)}
                      </span>
                    </div>
                    <div className="absolute inset-x-3 bottom-2.5">
                      <p className="text-[15px] leading-tight font-semibold">
                        {hotel.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-white/75">
                        <Icon name="map-pin" size={10} />
                        {t(hotel.city)}, {t(hotel.country)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2 p-3">
                    <div>
                      <p className="text-[15px] font-semibold text-ink">
                        {formatMoney(hotel.basePrice)}
                        <span className="ml-1 text-[10px] font-normal text-muted">
                          / nuit
                        </span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {t(stats.count)}
                        {t(" réservation(s) · ")}
                        {t(
                          stats.revenue > 0 ? formatMoney(stats.revenue) : "—",
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={cn(
                          "text-[11px] font-semibold",
                          free === 0
                            ? "text-red-600"
                            : free <= 3
                              ? "text-amber-600"
                              : "text-emerald-600",
                        )}
                      >
                        {t(
                          free === 0
                            ? "Complet"
                            : `${free} libre${free > 1 ? "s" : ""}`,
                        )}
                      </p>
                      <p className="text-[9.5px] text-muted">{t("ce soir")}</p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ),
      )}

      <p className="pt-1 text-center text-[10px] text-muted">
        {t(
          "Les disponibilités sont recalculées à partir des séjours en cours et à venir.",
        )}
      </p>

      <Fab href="/hotels/new" label={t("Hôtel")} icon="plus" />
    </div>
  );
}
