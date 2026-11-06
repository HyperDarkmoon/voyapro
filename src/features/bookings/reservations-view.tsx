"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Fab } from "@/components/app-shell";
import { Icon } from "@/components/icons";
import {
  Button,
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
import { BookingCard } from "@/features/bookings/booking-card";
import { buildBriefingFacts, localBriefingLines } from "@/lib/briefing";
import { BOOKING_STATUS, type Tone } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { useDatabase, useStoreReady } from "@/lib/store";
import { toISODate } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

type Filter = "all" | BookingStatus | "upcoming";

const FILTERS: { value: Filter; label: string; tone?: Tone }[] = [
  { value: "all", label: "Toutes" },
  { value: "upcoming", label: "À venir" },
  { value: "checked_in", label: "En séjour" },
  { value: "pending", label: "En attente" },
  { value: "confirmed", label: "Confirmées" },
  { value: "checked_out", label: "Terminées" },
  { value: "cancelled", label: "Annulées" },
];

const PRIORITY: Record<BookingStatus, number> = {
  checked_in: 0,
  confirmed: 1,
  pending: 2,
  checked_out: 3,
  no_show: 4,
  cancelled: 5,
};

export function ReservationsView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const params = useSearchParams();
  const initial = params.get("status");
  const [filter, setFilter] = useState<Filter>(
    initial && ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'].includes(initial)
      ? (initial as Filter)
      : "all",
  );
  const [query, setQuery] = useState("");
  const [briefingPending, setBriefingPending] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<{ source: "model" | "local"; lines: string[]; notice?: string } | null>(null);

  const today = toISODate(new Date());
  const facts = useMemo(() => buildBriefingFacts(db, today), [db, today]);
  const counts = useMemo(() => {
    const map: Record<string, number> = { all: db.bookings.length, upcoming: 0 };
    for (const booking of db.bookings) {
      map[booking.status] = (map[booking.status] ?? 0) + 1;
      if (["pending", "confirmed"].includes(booking.status) && booking.checkIn >= today) map.upcoming += 1;
    }
    return map;
  }, [db.bookings, today]);

  const bookings = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return db.bookings
      .filter((booking) => {
        if (filter === "upcoming") {
          if (!["pending", "confirmed"].includes(booking.status) || booking.checkIn < today) return false;
        } else if (filter !== "all" && booking.status !== filter) {
          return false;
        }
        if (!needle) return true;
        const client = db.clients.find((item) => item.id === booking.clientId);
        const hotel = db.hotels.find((item) => item.id === booking.hotelId);
        return [booking.reference, client?.firstName, client?.lastName, client?.email, hotel?.name, hotel?.city]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(needle));
      })
      .sort((a, b) => {
        const priority = PRIORITY[a.status] - PRIORITY[b.status];
        return priority !== 0 ? priority : a.checkIn.localeCompare(b.checkIn);
      });
  }, [db, filter, query, today]);

  const arrivals = db.bookings.filter((booking) => booking.checkIn === today && ["confirmed", "pending"].includes(booking.status)).length;
  const departures = db.bookings.filter((booking) => booking.checkOut === today && booking.status === "checked_in").length;
  const soldOut = db.bookings.filter((booking) => booking.status === "checked_out").reduce((sum, booking) => sum + booking.total, 0);

  const requestBriefing = async () => {
    setBriefingPending(true);
    setBriefingError(null);
    try {
      const response = await fetch("/api/reservations/briefing", { method: "POST" });
      const payload = (await response.json()) as { error?: string; source?: "model" | "local"; lines?: string[]; notice?: string };
      if (!response.ok || !payload.lines || !payload.source) {
        setBriefingError(payload.error ?? "Briefing indisponible.");
        return;
      }
      setBriefing({ source: payload.source, lines: payload.lines, notice: payload.notice });
    } catch {
      setBriefing({
        source: "local",
        lines: localBriefingLines(facts),
        notice: "Connexion impossible : ces actions sont calculées dans l'application.",
      });
    } finally {
      setBriefingPending(false);
    }
  };

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow={t("Opérations")}
        title={t("Réservations")}
        subtitle={t("Suivez chaque séjour, de l’option à la facturation.")}
        action={
          <LinkButton href="/reservations/new" icon="plus" className="hidden lg:inline-flex">{t("Nouvelle réservation")}</LinkButton>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white p-3 ring-1 ring-line">
          <p className="text-[10px] font-medium text-muted">{t("Arrivées")}</p>
          <p className="tabular mt-0.5 text-[19px] font-semibold text-ink">{t(arrivals)}</p>
          <p className="text-[9.5px] text-muted">{t("aujourd’hui")}</p>
        </div>
        <div className="rounded-2xl bg-white p-3 ring-1 ring-line">
          <p className="text-[10px] font-medium text-muted">{t("Départs")}</p>
          <p className="tabular mt-0.5 text-[19px] font-semibold text-ink">{t(departures)}</p>
          <p className="text-[9.5px] text-muted">{t("aujourd’hui")}</p>
        </div>
        <div className="rounded-2xl bg-white p-3 ring-1 ring-line">
          <p className="text-[10px] font-medium text-muted">{t("Volume soldé")}</p>
          <p className="mt-0.5 text-[15px] font-semibold text-ink">{formatMoney(soldOut)}</p>
          <p className="text-[9.5px] text-muted">{t("historique")}</p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-ink">{t("Briefing du jour")}</p>
            <p className="text-[11px] text-muted">{t("Cinq actions tirées des réservations déjà calculées.")}</p>
          </div>
          <Button type="button" variant="secondary" size="sm" icon="sparkles" onClick={requestBriefing} disabled={briefingPending}>
            {t(briefingPending ? "Rédaction…" : "Briefing du jour")}
          </Button>
        </div>
        {t(briefing && (
          <ol className="mt-3 space-y-1.5">
            {briefing.lines.map((line, index) => (
              <li key={`${index}-${line.slice(0, 24)}`} className="text-[12.5px] leading-relaxed text-ink-soft">
                <span className="mr-2 font-semibold text-muted">{t(index + 1)}.</span>
                {t(line)}
              </li>
            ))}
          </ol>
        ))}
        {t(briefing?.notice && <p className="mt-2 text-[10.5px] text-muted">{t(briefing.notice)}</p>)}
        {t(briefingError && <p className="mt-2 text-[12px] text-red-600">{t(briefingError)}</p>)}
      </Card>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t("Client, référence, hôtel…")}
          className="w-full lg:max-w-sm"
        />
        <FilterChips options={FILTERS.map((item) => ({ ...item, count: counts[item.value] }))} value={filter} onChange={setFilter} />
      </div>

      {t(bookings.length === 0 ? (
        <Card className="p-2">
          <EmptyState
            icon="calendar"
            title={t("Aucune réservation")}
            description={t("Modifiez vos filtres ou créez une nouvelle réservation.")}
            action={
              <LinkButton href="/reservations/new" icon="plus">{t("Nouvelle réservation")}</LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between px-1">
            <p className="text-[11px] text-muted">
              {t(bookings.length)}{t(" réservation")}{t(bookings.length > 1 ? "s" : "")}
            </p>
            <p className="inline-flex items-center gap-1 text-[10px] text-muted">
              <Icon name="clock" size={11} />{t("Tri : priorité opérationnelle")}</p>
          </div>
          <div className="space-y-2">
            {bookings.map((booking) => (
              <BookingCard key={booking.id} booking={booking} db={db} />
            ))}
          </div>
        </>
      ))}

      <div className="flex flex-wrap gap-1.5 pt-1">
        {FILTERS.slice(1).map((item) => (
          <span key={item.value} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10px] text-muted ring-1 ring-line">
            <span className={cn("size-1.5 rounded-full", item.value === "pending" ? "bg-amber-500" : item.value === "cancelled" ? "bg-red-500" : "bg-ink/25")} />
            {t(BOOKING_STATUS[item.value as BookingStatus]?.label ?? item.label)}
          </span>
        ))}
      </div>

      <p className="pt-2 text-center text-[10px] text-muted">{t("Astuce : filtrez « À venir » avant d’ouvrir l’application hors ligne pour garder les séjours utiles en cache.")}</p>

      <Fab href="/reservations/new" label={t("Réserver")} />
      <LinkButton href={asRoute("/finance")} variant="ghost" size="sm" className="mx-auto flex lg:hidden">{t("Voir les paiements")}</LinkButton>
    </div>
  );
}
