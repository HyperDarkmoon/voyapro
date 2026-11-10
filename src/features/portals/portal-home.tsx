"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { AvatarUploader } from "@/components/avatar-uploader";
import { ClientReserve } from "./client-reserve";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LinkButton,
  Money,
  Progress,
  SectionHeading,
  Stat,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { formatDate, toISODate } from "@/lib/format";
import { CHECKLIST, type Departure } from "@/lib/portals";
import {
  portalCacheKey,
  portalRequest,
  readPortalCache,
  writePortalCache,
  usePortalData,
  type PortalData,
} from "./portal-client";
import { PortalBadge, BadgeVerifier } from "./portal-badge";
import { PortalChat } from "./portal-chat";
import {
  HeroPill,
  HeroRing,
  MiniProgress,
  PortalHeader,
  PortalHero,
  QuickAction,
  StatusBadge,
  countdownText,
  daysUntil,
  statusLabel,
} from "./portal-ui";
import type { AuthUser } from "@/lib/auth";

const PORTAL_LABEL = {
  guide: "Espace accompagnateur",
  pilgrim: "Mon Omra",
  client: "Mes voyages",
  partnerships: "Espace partenaire",
} as const;

const PORTAL_SUBTITLE = {
  guide: "Vos groupes, votre programme et vos messages.",
  pilgrim: "Votre voyage, vos étapes et votre accompagnateur.",
  client: "Vos séjours, vos paiements et vos documents.",
  partnerships: "Votre activité, vos commissions et vos clients.",
} as const;

type RosterRow = NonNullable<PortalData["roster"]>[number];
type Trip = NonNullable<PortalData["trips"]>[number];

function greeting(user: AuthUser) {
  return `${t("Bonjour")}, ${user.name.split(" ")[0]} 👋`;
}

function prepFor(rows: RosterRow[]) {
  const total = rows.length * Object.keys(CHECKLIST).length;
  const done = rows.reduce(
    (sum, row) => sum + Object.values(row.items).filter(Boolean).length,
    0,
  );
  return { done, total, ratio: total > 0 ? done / total : 0 };
}

function ownPrep(row: RosterRow | undefined, queued?: Record<string, boolean>) {
  const items = { ...(row?.items ?? {}), ...(queued ?? {}) };
  const total = Object.keys(CHECKLIST).length;
  const done = Object.values(items).filter(Boolean).length;
  return { items, done, total, ratio: total > 0 ? done / total : 0 };
}

function nextSchedule(departure: Departure) {
  const today = toISODate(new Date());
  return [...departure.schedule]
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .find((item) => item.date >= today);
}

function Section({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <SectionHeading title={title} hint={hint} action={action} />
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Guide                                                               */
/* ------------------------------------------------------------------ */

function GuideHome({
  user,
  departures,
  roster,
}: {
  user: AuthUser;
  departures: Departure[];
  roster: RosterRow[];
}) {
  useLanguage();
  const prep = prepFor(roster);
  const upcoming = departures
    .filter((row) => !["cancelled", "completed"].includes(row.status))
    .sort((a, b) => a.departureDate.localeCompare(b.departureDate));
  const next = upcoming[0] ?? departures[0];
  const nextRoster = next
    ? roster.filter((row) => row.departureId === next.id)
    : [];
  const complete = roster.filter(
    (row) => row.visaStatus === "approved" && row.permitStatus === "approved",
  ).length;
  const activity = next ? nextSchedule(next) : undefined;

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t(PORTAL_LABEL.guide)}
        title={greeting(user)}
        subtitle={PORTAL_SUBTITLE.guide}
      />

      {next ? (
        <PortalHero
          tone="sea"
          eyebrow="Prochain départ"
          title={next.packageName}
          subtitle={`${next.reference} · ${formatDate(next.departureDate)} – ${formatDate(next.returnDate)}`}
          aside={<HeroRing value={prep.ratio} label="Préparation du groupe" />}
        >
          <div className="mt-3 flex flex-wrap gap-1.5">
            <HeroPill icon="users">
              {nextRoster.length} {t(nextRoster.length > 1 ? "pèlerins" : "pèlerin")}
            </HeroPill>
            <HeroPill icon="clock">{countdownText(next.departureDate)}</HeroPill>
            <HeroPill icon="map-pin">
              {next.makkahHotel || t("À confirmer")}
            </HeroPill>
            <HeroPill icon="map-pin">
              {next.madinahHotel || t("Médine")}
            </HeroPill>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <LinkButton
              href={`/guide/departures/${next.id}`}
              variant="sun"
              size="sm"
              iconRight="arrow-right"
            >
              {t("Ouvrir le groupe")}
            </LinkButton>
            <LinkButton
              href="/guide/chat"
              size="sm"
              className="bg-white/12 text-white ring-1 ring-white/20 hover:bg-white/20"
              icon="send"
            >
              {t("Messages")}
            </LinkButton>
          </div>
        </PortalHero>
      ) : (
        <EmptyState
          icon="compass"
          title="Aucun départ attribué."
          description="Votre administrateur peut vous affecter un départ depuis les réglages des portails."
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Départs attribués"
          value={departures.length}
          hint={t("Groupes à accompagner")}
          icon="calendar"
          tone="brand"
        />
        <Stat
          label="Pèlerins"
          value={roster.length}
          hint={t("Toutes affectations")}
          icon="users"
          tone="blue"
        />
        <Stat
          label="Préparation"
          value={`${Math.round(prep.ratio * 100)}%`}
          hint={`${prep.done}/${prep.total} ${t("étapes")}`}
          icon="check-circle"
          tone="sun"
        />
        <Stat
          label="Dossiers complets"
          value={complete}
          hint={t("Visa et permis validés")}
          icon="shield"
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr] lg:items-start">
        <Section
          title="Mes départs"
          hint={t("Ouvrez un groupe pour voir les pèlerins et le programme.")}
        >
          {departures.length ? (
            departures.map((departure) => (
              <DepartureCard
                key={departure.id}
                departure={departure}
                roster={roster.filter((row) => row.departureId === departure.id)}
                href={`/guide/departures/${departure.id}`}
              />
            ))
          ) : (
            <Card className="p-5 text-center text-[12px] text-muted">
              {t("Aucun départ à venir.")}
            </Card>
          )}
        </Section>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-600">
                <Icon name="clock" size={17} />
              </span>
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  {t("Prochaine activité du groupe")}
                </p>
                <p className="text-[10.5px] text-muted">
                  {next?.reference ?? "—"}
                </p>
              </div>
            </div>
            {activity ? (
              <div className="mt-3 rounded-xl bg-canvas p-3">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-brand-700 uppercase">
                  {formatDate(activity.date)} · {activity.time}
                </p>
                <p className="mt-1 text-[13px] font-semibold text-ink">
                  {activity.title}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-[12px] text-muted">
                {t("Aucune activité planifiée.")}
              </p>
            )}
          </Card>

          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">
              {t("Actions rapides")}
            </p>
            <div className="mt-2.5 space-y-2">
              <QuickAction
                href="/guide/chat"
                icon="send"
                label="Messages"
                hint="Groupe et conversations privées"
                tone="brand"
              />
              <QuickAction
                href="/guide/verify"
                icon="shield"
                label="Vérifier un badge"
                hint="Contrôler un QR code"
                tone="sun"
              />
              <QuickAction
                href="/guide"
                icon="calendar"
                label="Mes départs"
                hint="Programme et pèlerins"
                tone="blue"
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function DepartureCard({
  departure,
  roster,
  href,
}: {
  departure: Departure;
  roster: RosterRow[];
  href: string;
}) {
  useLanguage();
  const prep = prepFor(roster);
  const next = nextSchedule(departure);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-brand-700 uppercase">
            {departure.reference}
          </p>
          <h3 className="mt-0.5 truncate text-[15px] font-semibold text-ink">
            {departure.packageName}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {formatDate(departure.departureDate)} – {formatDate(departure.returnDate)}
          </p>
        </div>
        <StatusBadge status={departure.status} />
      </div>

      <div className="grid grid-cols-2 gap-2 px-4 pb-3 text-[11px] sm:grid-cols-4">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Icon name="map-pin" size={12} className="text-brand-600" />
          {departure.makkahHotel || t("À confirmer")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Icon name="map-pin" size={12} className="text-brand-600" />
          {departure.madinahHotel || t("À confirmer")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Icon name="plane" size={12} className="text-brand-600" />
          {departure.transport || t("À confirmer")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Icon name="users" size={12} className="text-brand-600" />
          {roster.length} {t(roster.length > 1 ? "pèlerins" : "pèlerin")}
        </span>
      </div>

      <div className="border-t border-line bg-canvas/50 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex -space-x-2">
            {roster.slice(0, 4).map((row) => (
              <Avatar
                key={row.userId}
                name={row.name}
                size="sm"
                tone={row.userId.length}
                className="ring-2 ring-white"
              />
            ))}
            {roster.length > 4 && (
              <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-[10px] font-semibold text-brand-800 ring-2 ring-white">
                +{roster.length - 4}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 sm:max-w-[190px]">
            <MiniProgress
              value={prep.ratio}
              label="Préparation"
              hint={`${prep.done}/${prep.total}`}
            />
          </div>
          <Link
            href={asRoute(href)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-brand-700 ring-1 ring-line transition hover:bg-brand-50"
          >
            {t("Voir")}
            <Icon name="chevron-right" size={12} />
          </Link>
        </div>
        {next && (
          <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted">
            <Icon name="clock" size={11} />
            {formatDate(next.date)} · {next.time} · {next.title}
          </p>
        )}
      </div>
    </Card>
  );
}

function GuideDeparture({
  departure,
  roster,
}: {
  departure?: Departure;
  roster: RosterRow[];
}) {
  useLanguage();
  if (!departure)
    return (
      <div className="space-y-4">
        <BackLink href="/guide" label="Retour au tableau de bord" />
        <EmptyState
          icon="compass"
          title="Ce départ ne figure pas dans vos affectations."
          action={
            <LinkButton href="/guide" size="sm">
              {t("Retour au tableau de bord")}
            </LinkButton>
          }
        />
      </div>
    );

  const prep = prepFor(roster);
  const programme = [...departure.schedule].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time),
  );

  return (
    <div className="animate-rise space-y-4">
      <BackLink href="/guide" label="Retour au tableau de bord" title={departure.reference} />
      <PortalHero
        tone="sea"
        eyebrow="Départ"
        title={departure.packageName}
        subtitle={`${formatDate(departure.departureDate)} – ${formatDate(departure.returnDate)} · ${departure.transport || t("Transport à confirmer")}`}
        aside={<HeroRing value={prep.ratio} label="Préparation du groupe" />}
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          <HeroPill icon="calendar">{countdownText(departure.departureDate)}</HeroPill>
          <HeroPill icon="users">
            {roster.length} {t(roster.length > 1 ? "pèlerins" : "pèlerin")}
          </HeroPill>
          <HeroPill icon="map-pin">{departure.makkahHotel || t("À confirmer")}</HeroPill>
          <HeroPill icon="map-pin">{departure.madinahHotel || t("À confirmer")}</HeroPill>
        </div>
      </PortalHero>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Pèlerins"
          value={roster.length}
          hint={t("Dans ce groupe")}
          icon="users"
          tone="brand"
        />
        <Stat
          label="Préparation"
          value={`${Math.round(prep.ratio * 100)}%`}
          hint={`${prep.done}/${prep.total}`}
          icon="check-circle"
          tone="sun"
        />
        <Stat
          label="Statut"
          value={statusLabel(departure.status)}
          hint={t("Groupe")}
          icon="calendar"
          tone="blue"
        />
        <Stat
          label="Programme"
          value={programme.length}
          hint={t("Activités planifiées")}
          icon="clock"
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr] lg:items-start">
        <Section
          title="Pèlerins du groupe"
          hint={t("Vérifiez les documents et ouvrez chaque badge.")}
        >
          {roster.length ? (
            roster.map((row) => <RosterCard key={row.userId} row={row} />)
          ) : (
            <Card className="p-5 text-center text-[12px] text-muted">
              {t("Aucun pèlerin affecté à ce départ.")}
            </Card>
          )}
        </Section>

        <Section title="Programme" hint={t("Activités planifiées pour le groupe.")}>
          <Card className="p-4">
            {programme.length ? (
              <ol className="relative space-y-3 border-l border-line pl-4">
                {programme.map((item, index) => (
                  <li key={index} className="relative">
                    <span className="absolute top-1 -left-[21px] size-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
                    <p className="text-[10px] font-semibold tracking-[0.1em] text-brand-700 uppercase">
                      {formatDate(item.date)} · {item.time}
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-ink">
                      {item.title}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[12px] text-muted">{t("Aucune activité prévue.")}</p>
            )}
          </Card>
        </Section>
      </div>
    </div>
  );
}

function RosterCard({ row }: { row: RosterRow }) {
  useLanguage();
  const done = Object.values(row.items).filter(Boolean).length;
  const total = Object.keys(CHECKLIST).length;
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <Avatar name={row.name} size="md" tone={row.userId.length} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate text-[13px] font-semibold text-ink">
              {row.name}
            </p>
            <StatusBadge status={row.status} className="text-[10px]" />
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted">{row.reference}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge tone={row.visaStatus === "approved" ? "success" : "warning"}>
              {t("Visa")} · {statusLabel(row.visaStatus)}
            </Badge>
            <Badge tone={row.permitStatus === "approved" ? "success" : "warning"}>
              {t("Permis")} · {statusLabel(row.permitStatus)}
            </Badge>
          </div>
          <div className="mt-2.5">
            <MiniProgress
              value={total ? done / total : 0}
              label="Préparation"
              hint={`${done}/${total}`}
            />
          </div>
        </div>
        <LinkButton
          href={`/guide/badges/${row.userId}`}
          size="sm"
          variant="secondary"
          className="shrink-0"
        >
          {t("Badge")}
        </LinkButton>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pilgrim                                                             */
/* ------------------------------------------------------------------ */

function PilgrimHome({
  user,
  departure,
  roster,
  data,
  queued,
  checklistKey,
  toggle,
}: {
  user: AuthUser;
  departure?: Departure;
  roster: RosterRow[];
  data?: PortalData;
  queued?: { key: string; items: Record<string, boolean> };
  checklistKey: string;
  toggle: (item: string, done: boolean) => void;
}) {
  useLanguage();
  const row = roster[0];
  const prep = ownPrep(
    row,
    queued?.key === checklistKey ? queued.items : undefined,
  );
  if (!departure)
    return (
      <div className="animate-rise space-y-4">
        <PortalHeader
          eyebrow={t(PORTAL_LABEL.pilgrim)}
          title={greeting(user)}
          subtitle={PORTAL_SUBTITLE.pilgrim}
        />
        <EmptyState
          icon="moon"
          title="Votre agence doit encore attribuer votre départ."
          description="Votre checklist, votre badge et votre accompagnateur apparaîtront dès que votre dossier sera lié à un départ."
        />
      </div>
    );

  const activity = nextSchedule(departure);
  const nextSteps = Object.entries(CHECKLIST).filter(
    ([item]) => !prep.items[item],
  );
  const programme = [...departure.schedule]
    .filter((item) => item.date >= toISODate(new Date()))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, 4);

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t(PORTAL_LABEL.pilgrim)}
        title={greeting(user)}
        subtitle={PORTAL_SUBTITLE.pilgrim}
      />

      <PortalHero
        tone="night"
        eyebrow={departure.status === "travelling" ? "Voyage en cours" : "Prochain départ"}
        title={departure.packageName}
        subtitle={`${departure.reference} · ${formatDate(departure.departureDate)} – ${formatDate(departure.returnDate)}`}
        aside={<HeroRing value={prep.ratio} label="Ma préparation" />}
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          <HeroPill icon="clock">{countdownText(departure.departureDate)}</HeroPill>
          <HeroPill icon="map-pin">
            {departure.makkahHotel || t("À confirmer")}
          </HeroPill>
          {data?.guide && <HeroPill icon="compass">{data.guide.name}</HeroPill>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <LinkButton
            href="/pilgrim/checklist"
            variant="sun"
            size="sm"
            iconRight="arrow-right"
          >
            {t("Préparer mon voyage")}
          </LinkButton>
          <LinkButton
            href="/pilgrim/badge"
            size="sm"
            className="bg-white/12 text-white ring-1 ring-white/20 hover:bg-white/20"
            icon="shield"
          >
            {t("Mon badge Omra")}
          </LinkButton>
        </div>
      </PortalHero>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Jours restants"
          value={Math.max(0, daysUntil(departure.departureDate))}
          hint={t("Avant le départ")}
          icon="calendar"
          tone="brand"
        />
        <Stat
          label="Préparation"
          value={`${Math.round(prep.ratio * 100)}%`}
          hint={`${prep.done}/${prep.total} ${t("étapes")}`}
          icon="check-circle"
          tone="sun"
        />
        <Stat
          label="Accompagnateur"
          value={data?.guide?.name.split(" ")[0] ?? "—"}
          hint={data?.guide?.name ?? t("À confirmer")}
          icon="compass"
          tone="blue"
        />
        <Stat
          label="Programme"
          value={programme.length}
          hint={t("Activités à venir")}
          icon="clock"
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Section
            title="Prochaines étapes"
            hint={t("Cochez au fur et à mesure de votre préparation.")}
            action={
              <Link
                href="/pilgrim/checklist"
                className="text-[11.5px] font-semibold text-brand-700"
              >
                {t("Toute la checklist")}
              </Link>
            }
          >
            {nextSteps.length ? (
              nextSteps.slice(0, 3).map(([item, label], index) => (
                <Card key={item} className="p-3.5">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0 accent-brand-700"
                      checked={false}
                      disabled={departure.status === "cancelled"}
                      onChange={(event) => toggle(item, event.target.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold text-ink">
                        {t(label)}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] text-muted">
                        {t("Étape")} {index + 1} / {Object.keys(CHECKLIST).length}
                      </span>
                    </span>
                    <Icon name="chevron-right" size={14} className="mt-1 text-muted/60" />
                  </label>
                </Card>
              ))
            ) : (
              <Card className="flex items-center gap-3 p-4">
                <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Icon name="check-circle" size={18} />
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold text-ink">
                    {t("Préparation terminée")}
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {t("Toutes les étapes sont terminées.")}
                  </p>
                </div>
              </Card>
            )}
          </Section>

          <Section
            title="Votre programme"
            hint={t("Les prochaines activités de votre voyage.")}
          >
            <Card className="p-4">
              {programme.length ? (
                <ol className="relative space-y-3 border-l border-line pl-4">
                  {programme.map((item, index) => (
                    <li key={index} className="relative">
                      <span className="absolute top-1 -left-[21px] size-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-brand-700 uppercase">
                        {formatDate(item.date)} · {item.time}
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-medium text-ink">
                        {item.title}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[12px] text-muted">
                  {t("Aucune activité à venir.")}
                </p>
              )}
            </Card>
          </Section>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-700 text-white">
                <Icon name="shield" size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink">
                  {t("Mon badge Omra")}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {t("Présentez ce badge à votre accompagnateur.")}
                </p>
                <LinkButton
                  href="/pilgrim/badge"
                  size="sm"
                  className="mt-2.5"
                  iconRight="arrow-right"
                >
                  {t("Ouvrir le badge")}
                </LinkButton>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">
              {t("Mon accompagnateur")}
            </p>
            {data?.guide ? (
              <div className="mt-3 flex items-center gap-3">
                <Avatar name={data.guide.name} tone={2} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-ink">
                    {data.guide.name}
                  </p>
                  <p className="truncate text-[10.5px] text-muted">
                    {data.guide.email}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[11.5px] text-muted">
                {t("Aucun accompagnateur attribué.")}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkButton href="/pilgrim/chat" size="sm" icon="send">
                {t("Messages")}
              </LinkButton>
              <LinkButton
                href="/pilgrim/guide"
                size="sm"
                variant="secondary"
                icon="compass"
              >
                {t("Contact")}
              </LinkButton>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">
              {t("Prochaine activité")}
            </p>
            {activity ? (
              <div className="mt-2 rounded-xl bg-canvas p-3">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-brand-700 uppercase">
                  {formatDate(activity.date)} · {activity.time}
                </p>
                <p className="mt-1 text-[12.5px] font-semibold text-ink">
                  {activity.title}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[11.5px] text-muted">
                {t("Aucune activité à venir.")}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function PilgrimChecklist({
  departure,
  row,
  queued,
  checklistKey,
  toggle,
}: {
  departure?: Departure;
  row?: RosterRow;
  queued?: { key: string; items: Record<string, boolean> };
  checklistKey: string;
  toggle: (item: string, done: boolean) => void;
}) {
  useLanguage();
  const prep = ownPrep(row, queued?.key === checklistKey ? queued.items : undefined);
  const pending = queued?.key === checklistKey && Object.keys(queued.items).length > 0;

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t("Mon Omra")}
        title="Ma préparation"
        subtitle="Cochez chaque étape pour suivre l’avancement de votre dossier."
      />
      <Card className="p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-muted">{t("Progression")}</p>
            <p className="tabular mt-1 text-[26px] leading-none font-semibold text-ink">
              {prep.done}
              <span className="text-[15px] text-muted"> / {prep.total}</span>
            </p>
            <p className="mt-1 text-[10.5px] text-muted">
              {t("Étapes terminées")}
            </p>
          </div>
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <Icon name="check-circle" size={22} />
          </span>
        </div>
        <Progress value={prep.ratio} className="mt-3 h-2" />
      </Card>

      {pending && (
        <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] text-amber-700 ring-1 ring-amber-200">
          {t("Modifications en attente de synchronisation.")}
        </p>
      )}

      <div className="space-y-2">
        {Object.entries(CHECKLIST).map(([item, label], index) => {
          const checked = !!prep.items[item];
          return (
            <label
              key={item}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border bg-white p-3.5 transition",
                checked
                  ? "border-brand-200 bg-brand-50/50"
                  : "border-line hover:border-brand-200",
              )}
            >
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
                checked={checked}
                disabled={!departure || departure.status === "cancelled"}
                onChange={(event) => toggle(item, event.target.checked)}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-[12.5px] font-semibold",
                    checked ? "text-brand-800" : "text-ink",
                  )}
                >
                  {t(label)}
                </span>
                <span className="mt-0.5 block text-[10.5px] text-muted">
                  {t("Étape")} {index + 1} / {Object.keys(CHECKLIST).length}
                </span>
              </span>
              {checked ? (
                <Icon name="check-circle" size={16} className="mt-0.5 text-brand-600" />
              ) : (
                <span className="mt-1 size-2 rounded-full bg-ink/15" />
              )}
            </label>
          );
        })}
      </div>

      {!departure && (
        <EmptyState
          icon="moon"
          title="Aucun départ attribué."
          description="Votre checklist sera disponible dès que votre agence aura lié votre dossier."
        />
      )}
    </div>
  );
}

function PilgrimGuide({ data }: { data?: PortalData }) {
  useLanguage();
  const guide = data?.guide;
  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t("Mon Omra")}
        title="Mon accompagnateur"
        subtitle="Votre contact pendant le voyage spirituel."
      />
      <Card className="p-5">
        {guide ? (
          <>
            <div className="flex items-center gap-4">
              <Avatar name={guide.name} size="lg" tone={2} />
              <div className="min-w-0">
                <p className="text-[16px] font-semibold text-ink">{guide.name}</p>
                <p className="mt-0.5 text-[12px] text-muted">{guide.email}</p>
                <Badge tone="brand" className="mt-2">
                  {t("Accompagnateur")}
                </Badge>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <a
                href={`mailto:${guide.email}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-50 px-4 text-[13px] font-semibold text-brand-800 ring-1 ring-brand-100 transition hover:bg-brand-100"
              >
                <Icon name="mail" size={16} />
                {t("Contacter")}
              </a>
              <LinkButton href="/pilgrim/chat" icon="send">
                {t("Messages")}
              </LinkButton>
            </div>
          </>
        ) : (
          <EmptyState
            icon="compass"
            title="Aucun accompagnateur attribué."
            description="Votre agence vous présentera votre accompagnateur avant le départ."
          />
        )}
      </Card>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
            <Icon name="info" size={17} />
          </span>
          <p className="text-[11.5px] leading-relaxed text-muted">
            {t(
              "Pour toute urgence sur place, contactez d’abord votre accompagnateur. Les numéros d’urgence de votre dossier restent disponibles hors ligne sur votre badge.",
            )}
          </p>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Client                                                              */
/* ------------------------------------------------------------------ */

function ClientHome({
  user,
  data,
  pay,
  busy,
  viewOffline,
  refresh,
}: {
  user: AuthUser;
  data?: PortalData;
  pay: (bookingId: string) => void;
  busy: boolean;
  viewOffline?: boolean;
  refresh: () => void;
}) {
  useLanguage();
  const [umrahOpen, setUmrahOpen] = useState(false);
  const [umrahDeparture, setUmrahDeparture] = useState("");
  const [umrahName, setUmrahName] = useState(user.name);
  const [umrahPassport, setUmrahPassport] = useState("");
  const [umrahContact, setUmrahContact] = useState("");
  const [umrahBusy, setUmrahBusy] = useState(false);
  const toast = useToast();
  const trips = data?.trips ?? [];
  const due = trips.reduce((sum, row) => sum + Math.max(0, row.total - row.paid), 0);
  const paid = trips.reduce((sum, row) => sum + row.paid, 0);
  const upcoming = trips
    .filter((row) => !["cancelled", "no_show", "checked_out"].includes(row.status))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const next = upcoming[0];
  const balanceRatio = trips.length
    ? trips.reduce((sum, row) => sum + row.total, 0) > 0
      ? paid / trips.reduce((sum, row) => sum + row.total, 0)
      : 1
    : 1;

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t(PORTAL_LABEL.client)}
        title={greeting(user)}
        subtitle={PORTAL_SUBTITLE.client}
      />

      <PortalHero
        tone="sea"
        eyebrow={next ? "Votre prochain voyage" : "Mes voyages"}
        title={next ? next.hotel || next.reference : t("Mes séjours")}
        subtitle={
          next
            ? `${next.reference} · ${formatDate(next.checkIn)} – ${formatDate(next.checkOut)}`
            : t("Retrouvez ici vos séjours, paiements et documents.")
        }
        aside={<HeroRing value={balanceRatio} label="Réglé" />}
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          <HeroPill icon="calendar">{trips.length} {t(trips.length > 1 ? "voyages" : "voyage")}</HeroPill>
          <HeroPill icon="wallet">
            {t("Solde dû")} · <Money value={due} />
          </HeroPill>
          {next && <HeroPill icon="clock">{countdownText(next.checkIn)}</HeroPill>}
        </div>
        {next && (
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton
              href={`/client/trips/${next.id}`}
              variant="sun"
              size="sm"
              iconRight="arrow-right"
            >
              {t("Voir le séjour")}
            </LinkButton>
            {next.total > next.paid && !["cancelled", "no_show"].includes(next.status) && (
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/12 text-white ring-1 ring-white/20 hover:bg-white/20"
                disabled={busy || viewOffline}
                onClick={() => void pay(next.id)}
              >
                {t("Payer le solde")}
              </Button>
            )}
          </div>
        )}
      </PortalHero>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Séjours"
          value={trips.length}
          hint={t("Tous vos voyages")}
          icon="calendar"
          tone="brand"
        />
        <Stat
          label="À venir"
          value={upcoming.length}
          hint={t("Voyages planifiés")}
          icon="plane"
          tone="blue"
        />
        <Stat
          label="Solde dû"
          value={<Money value={due} />}
          hint={t("Reste à payer")}
          icon="wallet"
          tone={due > 0 ? "coral" : "neutral"}
        />
        <Stat
          label="Réglé"
          value={<Money value={paid} />}
          hint={t("Total encaissé")}
          icon="check-circle"
          tone="sun"
        />
      </div>

      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-ink">{t("Omra")}</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {t("Demandez votre inscription à un départ Omra. Une fois approuvée, votre espace pèlerin s’ouvre.")}
            </p>
          </div>
          <Button size="sm" icon="plus" onClick={() => setUmrahOpen((value) => !value)}>
            {t("Demander une Omra")}
          </Button>
        </div>
        {umrahOpen && (
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              setUmrahBusy(true);
              try {
                await portalRequest("/api/portals/umrah-request", "POST", {
                  departureId: umrahDeparture,
                  fullName: umrahName,
                  passportNumber: umrahPassport,
                  emergencyContact: umrahContact,
                });
                toast(t("Demande envoyée."), "success");
                setUmrahOpen(false);
                refresh();
              } catch (error) {
                toast(error instanceof Error ? error.message : t("Modification impossible."), "danger");
              } finally {
                setUmrahBusy(false);
              }
            }}
          >
            <Field label={t("Départ")} htmlFor="umrah-departure">
              <select
                id="umrah-departure"
                value={umrahDeparture}
                onChange={(event) => setUmrahDeparture(event.target.value)}
                className="h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px]"
                required
              >
                <option value="">{t("Choisir un départ")}</option>
                {(data?.umrahDepartures ?? []).map((departure) => (
                  <option key={departure.id} value={departure.id}>
                    {departure.reference} · {departure.packageName} · {formatDate(departure.departureDate)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Nom complet")} htmlFor="umrah-name">
              <Input id="umrah-name" value={umrahName} onChange={(event) => setUmrahName(event.target.value)} required />
            </Field>
            <Field label={t("Passeport")} htmlFor="umrah-passport">
              <Input id="umrah-passport" value={umrahPassport} onChange={(event) => setUmrahPassport(event.target.value)} required />
            </Field>
            <Field label={t("Contact d’urgence")} htmlFor="umrah-contact">
              <Input id="umrah-contact" value={umrahContact} onChange={(event) => setUmrahContact(event.target.value)} />
            </Field>
            <Button type="submit" disabled={umrahBusy} size="sm" icon="check">
              {umrahBusy ? t("Mise à jour…") : t("Envoyer la demande")}
            </Button>
          </form>
        )}
      </Card>

      <Section
        title="Mes séjours"
        hint={t("Ouvrez un séjour pour voir les factures et les paiements.")}
      >
        {trips.length ? (
          trips.map((trip) => <TripCard key={trip.id} trip={trip} />)
        ) : (
          <EmptyState
            icon="calendar"
            title="Aucun séjour pour le moment."
            description="Vos réservations apparaîtront ici dès que votre agence les aura enregistrées."
          />
        )}
      </Section>
    </div>
  );
}

function TripCard({ trip }: { trip: Trip }) {
  useLanguage();
  const due = Math.max(0, trip.total - trip.paid);
  const ratio = trip.total > 0 ? Math.min(1, trip.paid / trip.total) : 1;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-brand-700 uppercase">
            {trip.reference}
          </p>
          <h3 className="mt-0.5 truncate text-[14.5px] font-semibold text-ink">
            {trip.hotel || t("Hôtel")}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {formatDate(trip.checkIn)} – {formatDate(trip.checkOut)}
          </p>
        </div>
        <StatusBadge status={trip.status} />
      </div>
      <div className="px-4 pb-3">
        <div className="flex items-center justify-between gap-3 text-[11.5px]">
          <span className="text-muted">{t("Total")} <Money value={trip.total} className="font-semibold text-ink" /></span>
          <span className={cn("font-semibold", due > 0 ? "text-coral" : "text-emerald-600")}>
            {due > 0 ? <>{t("Reste à payer")} <Money value={due} /></> : t("Déjà réglé")}
          </span>
        </div>
        <Progress value={ratio} className="mt-2" />
      </div>
      <div className="flex justify-end border-t border-line bg-canvas/50 px-4 py-2.5">
        <Link
          href={asRoute(`/client/trips/${trip.id}`)}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-brand-700 ring-1 ring-line transition hover:bg-brand-50"
        >
          {t("Voir le séjour")}
          <Icon name="chevron-right" size={12} />
        </Link>
      </div>
    </Card>
  );
}

function ClientTrip({
  trip,
  data,
  pay,
  busy,
  viewOffline,
}: {
  trip?: Trip;
  data?: PortalData;
  pay: (bookingId: string) => void;
  busy: boolean;
  viewOffline?: boolean;
}) {
  useLanguage();
  if (!trip)
    return (
      <div className="space-y-4">
        <BackLink href="/client" label="Retour au tableau de bord" />
        <EmptyState
          icon="calendar"
          title="Ce séjour n’est pas rattaché à votre compte."
          action={
            <LinkButton href="/client" size="sm">
              {t("Retour au tableau de bord")}
            </LinkButton>
          }
        />
      </div>
    );

  const due = Math.max(0, trip.total - trip.paid);
  const payments = data?.payments?.filter((row) => row.bookingId === trip.id) ?? [];

  return (
    <div className="animate-rise space-y-4">
      <BackLink href="/client" label="Retour au tableau de bord" title={trip.reference} />
      <PortalHero
        tone="sea"
        eyebrow={t("Voyage")}
        title={trip.hotel || t("Hôtel")}
        subtitle={`${formatDate(trip.checkIn)} – ${formatDate(trip.checkOut)}`}
        aside={
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-white/55 uppercase">
              {t("Reste à payer")}
            </p>
            <p className="mt-1 text-[24px] leading-none font-semibold">
              <Money value={due} className="text-white" />
            </p>
            <div className="mt-2 flex justify-end">
              <StatusBadge status={trip.status} />
            </div>
          </div>
        }
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          <HeroPill icon="calendar">{trip.reference}</HeroPill>
          <HeroPill icon="wallet">
            {t("Total")} · <Money value={trip.total} />
          </HeroPill>
          <HeroPill icon="check-circle">
            {t("Réglé")} · <Money value={trip.paid} />
          </HeroPill>
        </div>
      </PortalHero>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Section title="Factures" hint={t("Documents publiés pour ce séjour.")}>
            {trip.invoice.length ? (
              trip.invoice.map((invoice) => (
                <Card key={invoice.number} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-ink">
                      {invoice.number}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-muted">
                      {t("Échéance")} {formatDate(invoice.dueAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] font-semibold text-ink">
                      <Money value={invoice.total} />
                    </p>
                    <StatusBadge status={invoice.status} className="mt-1 text-[10px]" />
                  </div>
                </Card>
              ))
            ) : (
              <Card className="p-4 text-[12px] text-muted">
                {t("Aucune facture publiée.")}
              </Card>
            )}
          </Section>

          <Section title="Paiements" hint={t("Historique des règlements enregistrés.")}>
            <Card className="divide-y divide-line p-1">
              {payments.length ? (
                payments.map((payment) => (
                  <div key={payment.reference} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div>
                      <p className="text-[12px] font-semibold text-ink">{payment.reference}</p>
                      <p className="text-[10.5px] text-muted">{formatDate(payment.paidAt)}</p>
                    </div>
                    <div className="text-right">
                      <Money value={payment.amount} className="text-[12.5px] font-semibold text-ink" />
                      <StatusBadge status={payment.status} className="mt-1 text-[10px]" />
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-4 text-[12px] text-muted">{t("Aucun paiement enregistré.")}</p>
              )}
            </Card>
          </Section>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">{t("Paiement du séjour")}</p>
            <div className="mt-3 flex items-center justify-between text-[11.5px]">
              <span className="text-muted">{t("Total")}</span>
              <Money value={trip.total} className="font-semibold text-ink" />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11.5px]">
              <span className="text-muted">{t("Réglé")}</span>
              <Money value={trip.paid} className="font-semibold text-emerald-600" />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11.5px]">
              <span className="text-muted">{t("Reste à payer")}</span>
              <Money value={due} className="font-semibold text-coral" />
            </div>
            <Progress
              value={trip.total > 0 ? Math.min(1, trip.paid / trip.total) : 1}
              className="mt-3"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                icon="printer"
              >
                {t("Imprimer le relevé")}
              </Button>
              {due > 0 && !["cancelled", "no_show"].includes(trip.status) && (
                <Button
                  size="sm"
                  disabled={busy || viewOffline}
                  onClick={() => void pay(trip.id)}
                >
                  {t("Payer le solde")}
                </Button>
              )}
            </div>
          </Card>
          <Card className="flex items-start gap-3 p-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Icon name="info" size={17} />
            </span>
            <p className="text-[11.5px] leading-relaxed text-muted">
              {t(
                "Les paiements sont confirmés par notre prestataire sécurisé. Votre relevé reste disponible hors ligne sur cet appareil.",
              )}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Partnerships                                                        */
/* ------------------------------------------------------------------ */

function BusinessHome({
  user,
  data,
}: {
  user: AuthUser;
  data?: PortalData;
}) {
  useLanguage();
  const trips = data?.trips ?? [];
  const commission = data?.agency?.commissionRate ?? 0;
  const eligible = trips.filter((row) => !["cancelled", "no_show"].includes(row.status));
  const booked = eligible.reduce((sum, row) => sum + row.total, 0);
  const paid = data?.payouts?.reduce((sum, row) => sum + row.amount, 0) ?? 0;
  const estimated = booked * commission;

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t(PORTAL_LABEL.partnerships)}
        title={greeting(user)}
        subtitle={PORTAL_SUBTITLE.partnerships}
      />

      <PortalHero
        tone="sand"
        eyebrow="Votre agence"
        title={data?.agency?.name ?? t("Votre agence")}
        subtitle={t("Suivez vos réservations, vos commissions et vos règlements.")}
        aside={<HeroRing value={estimated > 0 ? Math.min(1, paid / estimated) : 0} label="Commissions réglées" />}
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          <HeroPill icon="calendar">
            {eligible.length} {t(eligible.length > 1 ? "séjours" : "séjour")}
          </HeroPill>
          <HeroPill icon="coins">
            {t("Commission")} · <Money value={estimated} />
          </HeroPill>
          <HeroPill icon="wallet">
            {t("Réglé")} · <Money value={paid} />
          </HeroPill>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton
            href="/business/commissions"
            variant="sun"
            size="sm"
            iconRight="arrow-right"
          >
            {t("Détail des commissions")}
          </LinkButton>
          <LinkButton
            href="/business"
            size="sm"
            className="bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25"
          >
            {t("Clients rattachés")}
          </LinkButton>
        </div>
      </PortalHero>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Séjours"
          value={eligible.length}
          hint={t("Réservations éligibles")}
          icon="calendar"
          tone="brand"
        />
        <Stat
          label="Clients"
          value={data?.clients?.length ?? 0}
          hint={t("Clients rattachés")}
          icon="users"
          tone="blue"
        />
        <Stat
          label="Montant réservé"
          value={<Money value={booked} />}
          hint={t("Séjours éligibles")}
          icon="wallet"
          tone="sun"
        />
        <Stat
          label="Commission"
          value={<Money value={estimated} />}
          hint={`${Math.round(commission * 100)} % · ${t("estimée")}`}
          icon="coins"
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr] lg:items-start">
        <Section
          title="Dernières réservations"
          hint={t("Commission calculée au taux de votre agence.")}
          action={
            <Link
              href="/business/commissions"
              className="text-[11.5px] font-semibold text-brand-700"
            >
              {t("Tout voir")}
            </Link>
          }
        >
          {eligible.length ? (
            eligible.slice(0, 6).map((trip) => (
              <BusinessTripRow
                key={trip.id}
                trip={trip}
                commission={commission}
                settled={data?.payouts?.some((row) => row.bookingId === trip.id) ?? false}
              />
            ))
          ) : (
            <Card className="p-5 text-center text-[12px] text-muted">
              {t("Aucune réservation pour le moment.")}
            </Card>
          )}
        </Section>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">
              {t("Clients rattachés")}
            </p>
            {data?.clients?.length ? (
              <ul className="mt-2.5 space-y-2">
                {data.clients.slice(0, 8).map((client) => (
                  <li key={client.id} className="flex items-center gap-2.5">
                    <Avatar name={client.name} size="sm" tone={client.id.length} />
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">
                      {client.name}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[11.5px] text-muted">{t("Aucun client rattaché.")}</p>
            )}
          </Card>
          <Card className="p-4">
            <p className="text-[12px] font-semibold text-ink">{t("Commission")}</p>
            <p className="mt-1 text-[24px] leading-none font-semibold text-ink">
              {Math.round(commission * 100)} %
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {t("Taux de commission")} · {t("estimée")}
            </p>
            <LinkButton
              href="/business/commissions"
              size="sm"
              variant="secondary"
              className="mt-3"
              icon="coins"
            >
              {t("Détail des commissions")}
            </LinkButton>
          </Card>
        </div>
      </div>
    </div>
  );
}

function BusinessTripRow({
  trip,
  commission,
  settled,
}: {
  trip: Trip;
  commission: number;
  settled: boolean;
}) {
  useLanguage();
  return (
    <Card className="flex items-center justify-between gap-3 p-3.5">
      <div className="min-w-0">
        <p className="truncate text-[12.5px] font-semibold text-ink">{trip.reference}</p>
        <p className="mt-0.5 truncate text-[10.5px] text-muted">
          {trip.hotel || t("Hôtel")} · {formatDate(trip.checkIn)}
        </p>
        <StatusBadge status={trip.status} className="mt-1.5 text-[10px]" />
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[12.5px] font-semibold text-ink">
          <Money value={trip.total} />
        </p>
        <p className="mt-0.5 text-[10.5px] text-muted">
          {t("Commission")} <Money value={trip.total * commission} />
        </p>
        <Badge tone={settled ? "success" : "warning"} className="mt-1.5 text-[10px]">
          {t(settled ? "Réglée" : "À régler")}
        </Badge>
      </div>
    </Card>
  );
}

function BusinessCommissions({
  data,
  showClients = false,
}: {
  data?: PortalData;
  showClients?: boolean;
}) {
  useLanguage();
  const trips = (data?.trips ?? []).filter(
    (row) => !["cancelled", "no_show"].includes(row.status),
  );
  const commission = data?.agency?.commissionRate ?? 0;
  const total = trips.reduce((sum, row) => sum + row.total * commission, 0);
  const settled = data?.payouts?.reduce((sum, row) => sum + row.amount, 0) ?? 0;

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={t("Espace partenaire")}
        title="Détail des commissions"
        subtitle={data?.agency?.name ?? t("Votre agence")}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Séjours"
          value={trips.length}
          hint={t("Réservations éligibles")}
          icon="calendar"
          tone="brand"
        />
        <Stat
          label="Commission estimée"
          value={<Money value={total} />}
          hint={`${Math.round(commission * 100)} %`}
          icon="coins"
          tone="sun"
        />
        <Stat
          label="Réglé"
          value={<Money value={settled} />}
          hint={t("Règlements enregistrés")}
          icon="check-circle"
          tone="blue"
        />
        <Stat
          label="À régler"
          value={<Money value={Math.max(0, total - settled)} />}
          hint={t("Solde commission")}
          icon="wallet"
          tone={total > settled ? "coral" : "neutral"}
        />
      </div>

      <Section
        title="Réservations"
        hint={t("Chaque ligne indique la commission et son règlement.")}
      >
        {trips.length ? (
          trips.map((trip) => {
            const payout = data?.payouts?.find((row) => row.bookingId === trip.id);
            return (
              <Card key={trip.id} className="p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink">{trip.reference}</p>
                    <p className="mt-0.5 text-[10.5px] text-muted">
                      {trip.hotel || t("Hôtel")} · {formatDate(trip.checkIn)} – {formatDate(trip.checkOut)}
                    </p>
                  </div>
                  <StatusBadge status={trip.status} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] text-muted">{t("Montant réservé")}</p>
                    <Money value={trip.total} className="text-[12.5px] font-semibold text-ink" />
                  </div>
                  <div>
                    <p className="text-[10px] text-muted">{t("Commission")}</p>
                    <Money value={trip.total * commission} className="text-[12.5px] font-semibold text-ink" />
                  </div>
                  <div>
                    <p className="text-[10px] text-muted">{t("Règlement")}</p>
                    <p className="text-[12.5px] font-semibold text-ink">
                      {payout ? formatDate(payout.paidAt) : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted">{t("Statut")}</p>
                    <Badge tone={payout ? "success" : "warning"} className="mt-0.5 text-[10px]">
                      {t(payout ? "Réglée" : "À régler")}
                    </Badge>
                  </div>
                </div>
              </Card>
            );
          })
        ) : (
          <Card className="p-5 text-center text-[12px] text-muted">
            {t("Aucune réservation pour le moment.")}
          </Card>
        )}
      </Section>

      {showClients && (
        <Section title="Clients rattachés" hint={t("Clients liés à votre agence.")}>
          <Card className="p-4">
            {data?.clients?.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {data.clients.map((client) => (
                  <li key={client.id} className="flex items-center gap-2.5 rounded-xl bg-canvas p-2.5">
                    <Avatar name={client.name} size="sm" tone={client.id.length} />
                    <span className="truncate text-[12px] font-medium text-ink">
                      {client.name}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11.5px] text-muted">{t("Aucun client rattaché.")}</p>
            )}
          </Card>
        </Section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared profile                                                      */
/* ------------------------------------------------------------------ */

function Profile({
  user,
  data,
  refresh,
}: {
  user: AuthUser;
  data?: PortalData;
  refresh: () => void;
}) {
  useLanguage();
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function save(event: FormEvent<HTMLFormElement>, action: "password" | "emergency") {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    try {
      await portalRequest("/api/portals/profile", "PATCH", {
        action,
        ...Object.fromEntries(fields),
      });
      if (action === "password") form.reset();
      refresh();
      toast(t("Profil mis à jour."), "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : t("Modification impossible."),
        "danger",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-rise space-y-4">
      <PortalHeader
        eyebrow={user.role === "pilgrim" ? t("Mon Omra") : t("Mes voyages")}
        title="Mon profil"
        subtitle="Vos informations personnelles et votre sécurité."
      />

      <Card className="p-5">
        <AvatarUploader user={user} onUpdated={refresh} />
        <div className="mt-3 min-w-0">
          <p className="text-[16px] font-semibold text-ink">{user.name}</p>
          <p className="mt-0.5 truncate text-[12px] text-muted">{user.email}</p>
          <Badge tone="brand" className="mt-2">
            {user.role === "pilgrim" ? t("Pèlerin") : t("Client")}
          </Badge>
        </div>
      </Card>

      {data?.profile && (
        <Card className="space-y-4 p-5">
          <div>
            <p className="text-[13px] font-semibold text-ink">
              {t("Dossier Omra")}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {t("Ces informations restent privées et ne sont pas stockées hors ligne.")}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-canvas p-3">
              <p className="text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
                {t("Passeport")}
              </p>
              <p className="mt-1 text-[12.5px] font-medium text-ink">
                {data.profile.passport || t("À renseigner auprès de l’agence")}
              </p>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <p className="text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
                {t("Visa")}
              </p>
              <p className="mt-1 text-[12.5px] font-medium text-ink">
                {data.profile.visa || t("À renseigner auprès de l’agence")}
              </p>
            </div>
          </div>
          <form className="space-y-3" onSubmit={(event) => void save(event, "emergency")}>
            <Field label="Contact d’urgence" htmlFor="emergency-contact">
              <Input
                id="emergency-contact"
                name="contact"
                defaultValue={data.profile.emergencyContact}
                maxLength={200}
              />
            </Field>
            <Button type="submit" disabled={busy} size="sm" icon="check">
              {t("Enregistrer le contact")}
            </Button>
          </form>
        </Card>
      )}

      <Card className="space-y-4 p-5">
        <div>
          <p className="text-[13px] font-semibold text-ink">
            {t("Mot de passe")}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {t("8 caractères, avec une lettre et un chiffre")}
          </p>
        </div>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => void save(event, "password")}
        >
          <Field label="Mot de passe actuel" htmlFor="current-password">
            <Input
              id="current-password"
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="Nouveau mot de passe" htmlFor="new-password">
            <Input
              id="new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy} size="sm" icon="lock">
              {t("Changer le mot de passe")}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function BackLink({
  href,
  label,
  title,
}: {
  href: string;
  label: string;
  title?: string;
}) {
  useLanguage();
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href={asRoute(href)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-2.5 text-[12.5px] font-medium text-ink-soft ring-1 ring-line transition active:scale-[0.98]"
      >
        <Icon name="chevron-left" size={16} />
        {t(label)}
      </Link>
      {title && (
        <p className="truncate text-[12px] font-medium text-muted">{title}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Orchestrator                                                        */
/* ------------------------------------------------------------------ */

export function PortalHome({ portal }: { portal: keyof typeof PORTAL_LABEL }) {
  const { user } = useAuth();
  return user?.role === portal ? (
    <PortalContent key={portalCacheKey(user)} user={user} portal={portal} />
  ) : null;
}

function PortalContent({
  user,
  portal,
}: {
  user: AuthUser;
  portal: keyof typeof PORTAL_LABEL;
}) {
  useLanguage();
  const [revision, setRevision] = useState(0);
  const view = usePortalData(user, revision);
  const data = view?.data;
  const path = usePathname();
  const [, , section, id] = (
    path === "/offline-app" && typeof window !== "undefined"
      ? window.location.pathname
      : path
  ).split("/");
  const departures = data?.departures ?? [];
  const departure =
    section === "departures"
      ? departures.find((row) => row.id === id)
      : departures[0];
  const roster = data?.roster?.filter((row) => row.departureId === departure?.id) ?? [];
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const refresh = () => setRevision((value) => value + 1);
  const checklistKey = portalCacheKey(user) + ":checklist:" + (departure?.id ?? "");
  const departureId = departure?.id;
  const [queued, setQueued] = useState<{
    key: string;
    items: Record<string, boolean>;
  }>();

  useEffect(() => {
    if (portal !== "pilgrim" || !departureId) return;
    let active = true,
      sending = false;
    const flush = async () => {
      const items = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
      setQueued({ key: checklistKey, items });
      if (sending || !navigator.onLine || !Object.keys(items).length) return;
      sending = true;
      try {
        while (active) {
          const queue = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
          const next = Object.entries(queue)[0];
          if (!next) break;
          const [item, done] = next;
          await portalRequest("/api/portals/checklist", "PATCH", {
            departureId,
            item,
            done,
          });
          const latest = readPortalCache<Record<string, boolean>>(checklistKey) ?? {};
          if (latest[item] === done) delete latest[item];
          writePortalCache(checklistKey, latest);
          if (readPortalCache<Record<string, boolean>>(checklistKey)?.[item] === done)
            throw new Error("Impossible de mettre à jour la file d’attente locale.");
        }
        if (active) setRevision((value) => value + 1);
      } catch (error) {
        if (active)
          toast(
            error instanceof Error ? error.message : "Checklist en attente.",
            "warning",
          );
      } finally {
        sending = false;
        if (active)
          setQueued({
            key: checklistKey,
            items: readPortalCache<Record<string, boolean>>(checklistKey) ?? {},
          });
      }
    };
    const start = window.setTimeout(flush, 0);
    window.addEventListener("online", flush);
    window.addEventListener("voyapro:checklist", flush);
    return () => {
      active = false;
      clearTimeout(start);
      window.removeEventListener("online", flush);
      window.removeEventListener("voyapro:checklist", flush);
    };
  }, [checklistKey, departureId, portal, toast]);

  useEffect(() => {
    if (portal !== "client") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("stripe") !== "success") return;
    const session = url.searchParams.get("session_id");
    if (!session) return;
    portalRequest<{ paymentStatus: string }>(
      "/api/payments/checkout?sessionId=" + encodeURIComponent(session),
    )
      .then((result) => {
        toast(
          result.paymentStatus === "paid" ? "Paiement enregistré." : "Paiement en attente.",
          "info",
        );
        url.searchParams.delete("stripe");
        url.searchParams.delete("session_id");
        history.replaceState(history.state, "", url);
        setRevision((value) => value + 1);
      })
      .catch((error) =>
        toast(
          error instanceof Error ? error.message : "Confirmation indisponible.",
          "danger",
        ),
      );
  }, [portal, toast]);

  function toggle(item: string, done: boolean) {
    const next = {
      ...(readPortalCache<Record<string, boolean>>(checklistKey) ?? {}),
      [item]: done,
    };
    writePortalCache(checklistKey, next);
    if (readPortalCache<Record<string, boolean>>(checklistKey)?.[item] !== done) {
      toast("Stockage indisponible. Étape non enregistrée.", "danger");
      return;
    }
    setQueued({ key: checklistKey, items: next });
    window.dispatchEvent(new Event("voyapro:checklist"));
  }

  async function pay(bookingId: string) {
    setBusy(true);
    try {
      const { url } = await portalRequest<{ url: string }>(
        "/api/payments/checkout",
        "POST",
        { bookingId },
      );
      window.location.assign(url);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Paiement indisponible.",
        "danger",
      );
      setBusy(false);
    }
  }

  const trips = data?.trips ?? [];
  const trip = trips.find((row) => row.id === id);

  return (
    <div className={cn("space-y-4", section === "chat" && "space-y-2")}>
      {section !== "chat" && (
        <div className="no-print space-y-2">
          {view?.offline && (
            <p role="status" className="text-[11.5px] text-muted">
              {t("Dernière copie enregistrée sur cet appareil.")}
            </p>
          )}
          {view?.error && (
            <p role="alert" className="text-[11.5px] text-muted">
              {view.error}
            </p>
          )}
          {!view && <p role="status" className="text-[11.5px] text-muted">{t("Chargement…")}</p>}
        </div>
      )}

      {section === "chat" && <PortalChat user={user} />}
      {section === "profile" && <Profile user={user} data={data} refresh={refresh} />}

      {portal === "guide" && (
        <>
          {!section && (
            <GuideHome
              user={user}
              departures={departures}
              roster={data?.roster ?? []}
            />
          )}
          {section === "departures" && (
            <GuideDeparture departure={departure} roster={roster} />
          )}
          {section === "badges" && id && <PortalBadge user={user} pilgrimId={id} />}
          {section === "verify" && <BadgeVerifier user={user} departures={departures} />}
        </>
      )}

      {portal === "pilgrim" && (
        <>
          {!section && (
            <PilgrimHome
              user={user}
              departure={departure}
              roster={roster}
              data={data}
              queued={queued}
              checklistKey={checklistKey}
              toggle={toggle}
            />
          )}
          {section === "checklist" && (
            <PilgrimChecklist
              departure={departure}
              row={roster[0]}
              queued={queued}
              checklistKey={checklistKey}
              toggle={toggle}
            />
          )}
          {section === "badge" && <PortalBadge user={user} pilgrimId={user.id} />}
          {section === "guide" && <PilgrimGuide data={data} />}
        </>
      )}

      {portal === "client" && (
        <>
          {!section && (
            <ClientHome
              user={user}
              data={data}
              pay={pay}
              busy={busy}
              viewOffline={view?.offline}
              refresh={refresh}
            />
          )}
          {section === "reserve" && <ClientReserve data={data} refresh={refresh} />}
          {section === "trips" && (
            <ClientTrip
              trip={trip}
              data={data}
              pay={pay}
              busy={busy}
              viewOffline={view?.offline}
            />
          )}
          {section === "reserve" && (
            <ClientReserve data={data} refresh={refresh} />
          )}
        </>
      )}

      {portal === "partnerships" && data && (
        <>
          {!section && <BusinessHome user={user} data={data} />}
          {section === "commissions" && <BusinessCommissions data={data} />}
          {section === "agencies" && id === data.agency?.id && (
            <BusinessCommissions data={data} showClients />
          )}
          {section === "agencies" && id !== data.agency?.id && (
            <div className="space-y-4">
              <BackLink href="/business" label="Retour au tableau de bord" />
              <EmptyState
                icon="building"
                title="Agence inaccessible."
                action={
                  <LinkButton href="/business" size="sm">
                    {t("Retour au tableau de bord")}
                  </LinkButton>
                }
              />
            </div>
          )}
        </>
      )}

      {portal === "partnerships" && !data && !view && (
        <p className="text-[12px] text-muted">{t("Chargement…")}</p>
      )}
      {portal === "partnerships" && !data && view && (
        <EmptyState
          icon="building"
          title="Aucune agence attribuée à ce compte."
          description="Contactez votre administrateur pour rattacher ce compte à une agence."
        />
      )}
    </div>
  );
}
