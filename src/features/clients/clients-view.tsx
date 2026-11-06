"use client";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Fab } from "@/components/app-shell";
import { Icon } from "@/components/icons";
import {
  Avatar,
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
import { clientStats } from "@/lib/domain";
import { useDatabase, useStoreReady } from "@/lib/store";
import type { LoyaltyTier } from "@/lib/types";

type Filter = "all" | LoyaltyTier | "corporate";

export function ClientsView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const clients = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return db.clients
      .filter((client) => {
        if (filter === "corporate" && client.type !== "corporate") return false;
        if (
          filter !== "all" &&
          filter !== "corporate" &&
          client.tier !== filter
        )
          return false;
        if (!needle) return true;
        return [
          client.firstName,
          client.lastName,
          client.email,
          client.phone,
          client.city,
        ].some((value) => value.toLowerCase().includes(needle));
      })
      .map((client) => ({ client, stats: clientStats(db, client.id) }))
      .sort((a, b) => b.stats.spend - a.stats.spend);
  }, [db, filter, query]);

  const totalSpend = useMemo(
    () =>
      db.clients.reduce(
        (sum, client) => sum + clientStats(db, client.id).spend,
        0,
      ),
    [db],
  );

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow={t("Relation client")}
        title={t("Clients")}
        subtitle={t("Fiches, fidélité et historique de réservations.")}
        action={
          <LinkButton
            href="/clients/new"
            icon="plus"
            className="hidden lg:inline-flex"
          >
            {t("Ajouter un client")}
          </LinkButton>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Clients")}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-ink">
            {t(db.clients.length)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Gold")}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-ink">
            {t(db.clients.filter((client) => client.tier === "gold").length)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] text-muted">{t("Volume client")}</p>
          <p className="mt-0.5 text-[14px] font-semibold text-ink">
            {formatTotal(totalSpend)}
          </p>
        </Card>
      </div>

      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder={t("Nom, e-mail, téléphone, ville…")}
      />
      <FilterChips
        options={[
          { value: "all", label: "Tous", count: db.clients.length },
          {
            value: "gold",
            label: "Gold",
            count: db.clients.filter((client) => client.tier === "gold").length,
          },
          {
            value: "silver",
            label: "Silver",
            count: db.clients.filter((client) => client.tier === "silver")
              .length,
          },
          {
            value: "corporate",
            label: "Entreprises",
            count: db.clients.filter((client) => client.type === "corporate")
              .length,
          },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {t(
        clients.length === 0 ? (
          <Card className="p-2">
            <EmptyState
              icon="users"
              title={t("Aucun client")}
              description={t(
                "Ajoutez un client pour enregistrer sa première réservation.",
              )}
              action={
                <LinkButton href="/clients/new" icon="plus">
                  {t("Ajouter un client")}
                </LinkButton>
              }
            />
          </Card>
        ) : (
          <div className="space-y-2">
            {clients.map(({ client, stats }) => (
              <Link
                key={client.id}
                href={asRoute(`/clients/${client.id}`)}
                className="group flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-line transition hover:ring-brand-200"
              >
                <Avatar
                  name={`${client.firstName} ${client.lastName}`}
                  tone={client.id.length}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {client.firstName} {client.lastName}
                    </p>
                    {t(
                      client.tier !== "standard" && (
                        <Badge
                          tone={client.tier === "gold" ? "warning" : "neutral"}
                        >
                          {t(client.tier === "gold" ? "Gold" : "Silver")}
                        </Badge>
                      ),
                    )}
                    {t(
                      client.type === "corporate" && (
                        <Badge tone="info">B2B</Badge>
                      ),
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {client.email}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-muted">
                    <span className="inline-flex items-center gap-0.5">
                      <Icon name="map-pin" size={10} />
                      {t(client.city || "—")}
                    </span>
                    <span className="size-0.5 rounded-full bg-line" />
                    <span>
                      {t(stats.count)}
                      {t(" séjour(s)")}
                    </span>
                    <span className="size-0.5 rounded-full bg-line" />
                    <span>
                      {t(stats.nights)}
                      {t(" nuits")}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Money
                    value={stats.spend}
                    className="text-[13px] font-semibold text-ink"
                  />
                  <p className="mt-0.5 text-[9.5px] text-muted">{t("cumul")}</p>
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
        {t("Le classement met en avant les clients à plus forte valeur.")}
      </p>

      <Fab href="/clients/new" label={t("Client")} icon="plus" />
    </div>
  );
}

function formatTotal(value: number): string {
  return new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 3,
  }).format(value);
}
