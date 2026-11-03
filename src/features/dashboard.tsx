"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import {
  Avatar,
  Badge,
  Card,
  LinkButton,
  Money,
  PageSkeleton,
  Progress,
  SectionHeading,
  Stat,
  asRoute,
  cn,
} from "@/components/ui";
import { Icon, type IconName } from "@/components/icons";
import { InstallCard } from "@/components/pwa";
import { useAuth } from "@/components/auth-provider";
import { useDatabase, useStoreReady } from "@/lib/store";
import {
  BOOKING_STATUS,
  dashboardMetrics,
  upcomingBookings,
  clientName,
} from "@/lib/domain";
import { businessInsights, occupancyForecast, revenueForecast } from "@/lib/ai";
import {
  daysBetween,
  formatDate,
  formatLongDate,
  formatMoney,
  formatPercent,
  nightsLabel,
} from "@/lib/format";
import type { Booking, Database } from "@/lib/types";

const QUICK_ACTIONS: {
  href: string;
  label: string;
  icon: IconName;
  tone: string;
}[] = [
  {
    href: "/reservations/new",
    label: "Réserver",
    icon: "calendar",
    tone: "bg-brand-50 text-brand-700",
  },
  {
    href: "/clients/new",
    label: "Client",
    icon: "users",
    tone: "bg-amber-50 text-amber-700",
  },
  {
    href: "/finance?tab=payments",
    label: "Encaisser",
    icon: "wallet",
    tone: "bg-sky-50 text-sky-700",
  },
  {
    href: "/hotels/new",
    label: "Hôtel",
    icon: "building",
    tone: "bg-rose-50 text-rose-700",
  },
];

function OccupancyRing({ value }: { value: number }) {
  useLanguage();
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative grid size-[104px] shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="#F2A93B"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${Math.max(0, value) * circumference} ${circumference}`}
        />
      </svg>
      <div className="text-center">
        <p className="tabular text-[26px] leading-none font-semibold text-white">
          {formatPercent(value)}
        </p>
        <p className="mt-1 text-[9px] font-medium tracking-[0.1em] text-white/55 uppercase">
          {t("occupé")}
        </p>
      </div>
    </div>
  );
}

function MiniForecast({ db }: { db: Database }) {
  useLanguage();
  const points = occupancyForecast(db, undefined, 7);
  return (
    <div className="flex items-end gap-1.5">
      {points.map((point) => (
        <div
          key={point.date}
          className="flex w-full flex-col items-center gap-1"
        >
          <div className="flex h-12 w-full items-end rounded-md bg-white/10">
            <div
              className="w-full rounded-md bg-gradient-to-t from-brand-300 to-sun/90 transition-all duration-500"
              style={{
                height: `${Math.round(point.projected * 100)}%`,
              }}
            />
          </div>
          <span className="text-[8.5px] font-medium text-white/55 capitalize">
            {t(point.label)}
          </span>
        </div>
      ))}
    </div>
  );
}

function BookingRow({ booking, db }: { booking: Booking; db: Database }) {
  useLanguage();
  const client = db.clients.find((item) => item.id === booking.clientId);
  const hotel = db.hotels.find((item) => item.id === booking.hotelId);
  const status = BOOKING_STATUS[booking.status];
  const nights = daysBetween(booking.checkIn, booking.checkOut);

  return (
    <Link
      href={asRoute(`/reservations/${booking.id}`)}
      className="group flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.995]"
    >
      <Avatar
        name={client ? `${client.firstName} ${client.lastName}` : "Client"}
        tone={booking.id.length}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[13px] font-semibold text-ink">
            {clientName(client)}
          </p>
          <Badge tone={status.tone} className="hidden sm:inline-flex">
            {t(status.label)}
          </Badge>
        </div>
        <p className="mt-0.5 truncate text-[11.5px] text-muted">
          {t(hotel?.name ?? "Hôtel")} · {t(hotel?.city)}
        </p>
        <div className="mt-1 flex items-center gap-2 text-[10.5px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Icon name="calendar" size={11} />
            {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
          </span>
          <span className="size-0.5 rounded-full bg-line" />
          <span>{nightsLabel(nights)}</span>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <Money
          value={booking.total}
          className="text-[13px] font-semibold text-ink"
        />
        <div className="mt-1 flex justify-end sm:hidden">
          <Badge tone={status.tone}>{t(status.label)}</Badge>
        </div>
        <p className="mt-1 hidden text-[10px] text-muted sm:block">
          {t("Reste ")}
          {formatMoney(booking.total - booking.paid)}
        </p>
      </div>
      <Icon
        name="chevron-right"
        size={15}
        className="shrink-0 text-muted/60 transition group-hover:text-brand-600"
      />
    </Link>
  );
}

export function DashboardView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const { user } = useAuth();
  const metrics = dashboardMetrics(db);
  const forecast = revenueForecast(db);
  const insights = businessInsights(db);
  const stays = upcomingBookings(db, 3);
  const delta =
    metrics.revenueMonthBefore > 0
      ? Math.round(
          ((metrics.revenueMonth - metrics.revenueMonthBefore) /
            metrics.revenueMonthBefore) *
            100,
        )
      : 0;
  const occupiedRooms = Math.round(
    metrics.occupancy *
      db.hotels
        .filter((hotel) => hotel.status === "active")
        .reduce((sum, hotel) => sum + hotel.roomsTotal, 0),
  );

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
            {formatLongDate(new Date().toISOString())}
          </p>
          <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[32px]">
            {t("Bonjour")}
            {t(user ? `, ${user.name.split(" ")[0]}` : "")}
            <span className="ml-1.5 inline-block align-middle text-[22px]">
              👋
            </span>
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            {t("Voici l’état de vos opérations aujourd’hui.")}
          </p>
        </div>
        <LinkButton
          href="/reservations/new"
          icon="plus"
          className="hidden lg:inline-flex"
        >
          {t("Nouvelle réservation")}
        </LinkButton>
      </header>

      {/* Occupancy hero */}
      <Card className="cover-sea relative overflow-hidden border-0 p-5 text-white shadow-lg sm:p-6">
        <div className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 size-52 rounded-full bg-sun/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <OccupancyRing value={metrics.occupancy} />
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">
                {t("Aujourd’hui")}
              </p>
              <p className="mt-1.5 text-[15px] font-semibold text-white">
                {t(occupiedRooms)}
                {t("chambres réservées")}
              </p>
              <p className="mt-0.5 text-[11.5px] text-white/60">
                {db.hotels
                  .filter((hotel) => hotel.status === "active")
                  .reduce((sum, hotel) => sum + hotel.roomsTotal, 0)}
                {t("chambres en portefeuille")}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-semibold ring-1 ring-white/15">
                  <Icon name="arrow-right" size={11} className="text-sun" />
                  {t(metrics.arrivalsToday)}
                  {t(" arrivée")}
                  {t(metrics.arrivalsToday > 1 ? "s" : "")}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-semibold ring-1 ring-white/15">
                  <Icon
                    name="arrow-up-right"
                    size={11}
                    className="text-brand-200"
                  />
                  {t(metrics.departuresToday)}
                  {t(" départ")}
                  {t(metrics.departuresToday > 1 ? "s" : "")}
                </span>
              </div>
            </div>
          </div>

          <div className="w-full sm:w-[210px]">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10.5px] font-medium text-white/60">
                {t("Occupation projetée · 7 jours")}
              </p>
              <Link
                href="/assistant"
                className="text-[10px] font-semibold text-sun"
              >
                {t("Détails")}
              </Link>
            </div>
            <MiniForecast db={db} />
          </div>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={t("Encaissé ce mois")}
          value={<Money value={metrics.revenueMonth} />}
          trend={{ value: delta }}
          hint={t("vs mois dernier")}
          icon="coins"
          tone="brand"
        />
        <Stat
          label={t("Réservations actives")}
          value={metrics.activeBookings}
          hint={`${metrics.arrivalsToday} arrivée(s) aujourd’hui`}
          icon="calendar"
          tone="blue"
        />
        <Stat
          label={t("Reste à encaisser")}
          value={<Money value={metrics.pendingRevenue} />}
          hint={`${metrics.unpaidInvoices} facture(s) ouverte(s)`}
          icon="wallet"
          tone="sun"
        />
        <Stat
          label={t("Factures en retard")}
          value={metrics.overdueInvoices}
          hint={
            metrics.overdueInvoices ? "Relance recommandée" : "Tout est à jour"
          }
          icon="alert"
          tone={metrics.overdueInvoices ? "coral" : "neutral"}
        />
      </div>

      {/* AI insight */}
      <div className="overflow-hidden rounded-[20px] border border-brand-100 bg-gradient-to-br from-brand-50 to-white p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-700 text-white shadow-sm">
            <Icon name="sparkles" size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-semibold text-ink">
                {t("Copilote Voya")}
              </p>
              <Badge tone="brand" dot>
                {t("IA locale")}
              </Badge>
              <span className="text-[10px] text-muted">
                {t("sans envoi de données")}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
              {t(insights[0]?.title ?? "Votre activité est stable.")}{" "}
              <span className="text-muted">{t(insights[0]?.description)}</span>
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Link
                href={asRoute(insights[0]?.href ?? "/assistant")}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-[11.5px] font-semibold text-white"
              >
                {t(insights[0]?.cta ?? "Ouvrir le copilote")}
                <Icon name="arrow-right" size={12} />
              </Link>
              <Link
                href="/assistant"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-ink-soft ring-1 ring-line"
              >
                {t("Poser une question")}
              </Link>
              <span className="ml-auto hidden text-[10.5px] text-muted sm:block">
                {t("Projection 30 j ·")}
                {formatMoney(forecast.next30)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-4 gap-2">
        {QUICK_ACTIONS.map((action) => (
          <Link
            key={action.href}
            href={asRoute(action.href)}
            className="flex flex-col items-center gap-2 rounded-2xl bg-white px-1 py-3 ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.98]"
          >
            <span
              className={cn(
                "grid size-9 place-items-center rounded-xl",
                action.tone,
              )}
            >
              <Icon name={action.icon} size={17} />
            </span>
            <span className="text-[10.5px] font-semibold text-ink-soft">
              {t(action.label)}
            </span>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section>
          <SectionHeading
            title={t("Prochains séjours")}
            hint={`${stays.length} arrivée(s) à venir`}
            action={
              <Link
                href="/reservations"
                className="text-[11.5px] font-semibold text-brand-700"
              >
                {t("Tout voir")}
              </Link>
            }
          />
          <div className="space-y-2">
            {t(
              stays.length ? (
                stays.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} db={db} />
                ))
              ) : (
                <Card className="p-5 text-center text-[12px] text-muted">
                  {t("Aucune arrivée planifiée.")}
                </Card>
              ),
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Card className="p-4">
              <p className="text-[11px] font-medium text-muted">
                {t("Prix moyen / nuit")}
              </p>
              <p className="mt-1">
                <Money
                  value={metrics.averageNightlyRate}
                  className="text-[19px] font-semibold text-ink"
                />
              </p>
              <Progress
                value={Math.min(1, metrics.averageNightlyRate / 450)}
                className="mt-2.5"
              />
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-medium text-muted">
                {t("Taux d’annulation · 30 j")}
              </p>
              <p className="mt-1">
                <span className="tabular text-[19px] font-semibold text-ink">
                  {formatPercent(metrics.cancellationRate, 1)}
                </span>
              </p>
              <Progress
                value={metrics.cancellationRate}
                tone="coral"
                className="mt-2.5"
              />
            </Card>
          </div>
        </section>

        <section>
          <SectionHeading
            title={t("Signaux à traiter")}
            hint={t("Priorisés par le copilote")}
            action={
              <Link
                href="/assistant"
                className="text-[11.5px] font-semibold text-brand-700"
              >
                {t("Analyser")}
              </Link>
            }
          />
          <div className="space-y-2">
            {insights.slice(0, 3).map((insight) => (
              <Link
                key={insight.id}
                href={asRoute(insight.href)}
                className="group flex items-start gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-line transition hover:ring-brand-200"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
                    insight.tone === "danger"
                      ? "bg-red-50 text-red-600"
                      : insight.tone === "warning"
                        ? "bg-amber-50 text-amber-600"
                        : insight.tone === "info"
                          ? "bg-sky-50 text-sky-600"
                          : "bg-brand-50 text-brand-700",
                  )}
                >
                  <Icon
                    name={
                      insight.id === "availability"
                        ? "bed"
                        : insight.id === "overdue"
                          ? "alert"
                          : insight.id === "pending"
                            ? "clock"
                            : "info"
                    }
                    size={16}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-ink">
                    {t(insight.title)}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    {t(insight.description)}
                  </p>
                </div>
                <Icon
                  name="chevron-right"
                  size={14}
                  className="mt-1 shrink-0 text-muted/60 group-hover:text-brand-600"
                />
              </Link>
            ))}
            {t(
              insights.length === 0 && (
                <Card className="p-5 text-center">
                  <Icon
                    name="check-circle"
                    size={22}
                    className="mx-auto text-emerald-500"
                  />
                  <p className="mt-2 text-[12px] font-medium text-ink">
                    {t("Aucun signal critique")}
                  </p>
                  <p className="text-[11px] text-muted">
                    {t("Tout est sous contrôle.")}
                  </p>
                </Card>
              ),
            )}
          </div>

          <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-line">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Icon name="users" size={15} className="text-brand-700" />
                <p className="text-[12px] font-semibold text-ink">
                  {t("Partenaires B2B")}
                </p>
              </div>
              <Badge tone="success" dot>
                {t(metrics.activeAgencies)}
                {t("actives")}
              </Badge>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
              <span>
                {t(db.agencies.length)}
                {t(" agences au total")}
              </span>
              <Link href="/agencies" className="font-semibold text-brand-700">
                {t("Gérer")}
              </Link>
            </div>
          </div>
        </section>
      </div>

      <InstallCard compact />

      <p className="pt-1 pb-2 text-center text-[10px] text-muted">
        {t(
          user
            ? "Données de votre espace sur cet appareil"
            : "Données de démonstration locales",
        )}{" "}
        · {t(db.bookings.length)}
        {t(" réservations · ")}
        {t(db.clients.length)}
        {t("clients")}
      </p>
    </div>
  );
}
