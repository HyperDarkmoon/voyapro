"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Fab } from "@/components/app-shell";
import { Icon } from "@/components/icons";
import {
  Badge,
  Card,
  EmptyState,
  FilterChips,
  LinkButton,
  Money,
  PageHeader,
  PageSkeleton,
  SearchInput,
  asRoute,
} from "@/components/ui";
import { AGENCY_STATUS, agencyStats } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { useDatabase, useStoreReady } from "@/lib/store";
import type { AgencyStatus } from "@/lib/types";

type Filter = "all" | AgencyStatus;

export function AgenciesView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const agencies = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return db.agencies
      .filter((agency) => {
        if (filter !== "all" && agency.status !== filter) return false;
        if (!needle) return true;
        return [
          agency.name,
          agency.contactName,
          agency.email,
          agency.city,
        ].some((value) => value.toLowerCase().includes(needle));
      })
      .map((agency) => ({ agency, stats: agencyStats(db, agency.id) }))
      .sort((a, b) => b.stats.revenue - a.stats.revenue);
  }, [db, filter, query]);

  const totalRevenue = db.agencies.reduce(
    (sum, agency) => sum + agencyStats(db, agency.id).revenue,
    0,
  );
  const totalCommission = db.agencies.reduce(
    (sum, agency) => sum + agencyStats(db, agency.id).commission,
    0,
  );

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow="B2B"
        title={t("Agences partenaires")}
        subtitle={t("Contrats, commissions et performance de votre réseau.")}
        action={
          <LinkButton
            href="/agencies/new"
            icon="plus"
            className="hidden lg:inline-flex"
          >
            {t("Ajouter une agence")}
          </LinkButton>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Actives")}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-ink">
            {t(
              db.agencies.filter((agency) => agency.status === "active").length,
            )}
          </p>
          <p className="text-[9.5px] text-muted">
            {t("sur ")}
            {t(db.agencies.length)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Volume généré")}</p>
          <p className="mt-0.5 text-[13px] font-semibold text-ink">
            {formatMoney(totalRevenue)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Commissions")}</p>
          <p className="mt-0.5 text-[13px] font-semibold text-ink">
            {formatMoney(totalCommission)}
          </p>
        </Card>
      </div>

      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder={t("Agence, contact, ville…")}
      />
      <FilterChips
        options={[
          { value: "all", label: "Toutes", count: db.agencies.length },
          {
            value: "active",
            label: "Actives",
            count: db.agencies.filter((a) => a.status === "active").length,
          },
          {
            value: "pending",
            label: "En validation",
            count: db.agencies.filter((a) => a.status === "pending").length,
          },
          {
            value: "suspended",
            label: "Suspendues",
            count: db.agencies.filter((a) => a.status === "suspended").length,
          },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {t(
        agencies.length === 0 ? (
          <Card className="p-2">
            <EmptyState
              icon="compass"
              title={t("Aucune agence")}
              description={t(
                "Ouvrez votre réseau B2B en ajoutant un premier partenaire.",
              )}
              action={
                <LinkButton href="/agencies/new" icon="plus">
                  {t("Ajouter une agence")}
                </LinkButton>
              }
            />
          </Card>
        ) : (
          <div className="space-y-2">
            {agencies.map(({ agency, stats }) => (
              <Link
                key={agency.id}
                href={asRoute(`/agencies/${agency.id}`)}
                className="group flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-line transition hover:ring-brand-200"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-50 text-[15px] font-semibold text-brand-800">
                  {agency.name.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {agency.name}
                    </p>
                    <Badge tone={AGENCY_STATUS[agency.status].tone} dot>
                      {t(AGENCY_STATUS[agency.status].label)}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {t(agency.contactName)} · {t(agency.city)},{" "}
                    {t(agency.country)}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-muted">
                    <span>
                      {t(stats.clients)}
                      {t(" client(s)")}
                    </span>
                    <span className="size-0.5 rounded-full bg-line" />
                    <span>
                      {t(stats.count)}
                      {t(" réservation(s)")}
                    </span>
                    <span className="size-0.5 rounded-full bg-line" />
                    <span className="font-semibold text-ink-soft">
                      {Math.round(agency.commissionRate * 100)}
                      {t(" % comm.")}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Money
                    value={stats.revenue}
                    className="text-[13px] font-semibold text-ink"
                  />
                  <p className="mt-0.5 text-[9.5px] text-muted">
                    {t("commission ")}
                    {formatMoney(stats.commission)}
                  </p>
                </div>
                <Icon
                  name="chevron-right"
                  size={14}
                  className="shrink-0 text-muted/60 group-hover:text-brand-600"
                />
              </Link>
            ))}
          </div>
        ),
      )}

      <p className="pt-1 text-center text-[10px] text-muted">
        {t(
          "Les commissions sont calculées sur le volume des séjours non annulés.",
        )}
      </p>

      <Fab href="/agencies/new" label={t("Agence")} icon="plus" />
    </div>
  );
}
