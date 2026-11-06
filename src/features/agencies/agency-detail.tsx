"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  Avatar,
  BackHeader,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  InfoRow,
  LinkButton,
  PageSkeleton,
  Sheet,
  asRoute,
  useToast,
} from "@/components/ui";
import { AgencyForm } from "@/features/agencies/agency-form";
import { BookingCard } from "@/features/bookings/booking-card";
import { AGENCY_STATUS, agencyStats } from "@/lib/domain";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
import {
  deleteAgency,
  setAgencyStatus,
  useDatabase,
  useStoreReady,
} from "@/lib/store";
import type { AgencyStatus } from "@/lib/types";

export function AgencyDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const agency = db.agencies.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!agency) {
    return (
      <div>
        <BackHeader href="/agencies" label={t("Agences")} />
        <Card className="p-2">
          <EmptyState
            icon="compass"
            title={t("Agence introuvable")}
            description={t("Ce partenaire n’existe plus sur cet appareil.")}
            action={
              <LinkButton href="/agencies">
                {t("Retour aux agences")}
              </LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const stats = agencyStats(db, agency.id);
  const clients = db.clients.filter((client) => client.agencyId === agency.id);
  const bookings = [...stats.bookings].sort((a, b) =>
    b.checkIn.localeCompare(a.checkIn),
  );
  const status = AGENCY_STATUS[agency.status];

  const changeStatus = (next: AgencyStatus) => {
    const result = setAgencyStatus(agency.id, next);
    toast(
      result.ok
        ? next === "active"
          ? "Agence activée : les réservations sont ouvertes."
          : next === "suspended"
            ? "Agence suspendue."
            : "Statut mis à jour."
        : result.error,
      result.ok ? "success" : "danger",
    );
  };

  return (
    <div className="animate-rise space-y-4 pb-6">
      <BackHeader
        href="/agencies"
        label={t("Agences")}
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

      <div className="flex items-start gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-50 text-[20px] font-semibold text-brand-800">
          {agency.name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-ink">
              {agency.name}
            </h1>
            <Badge tone={status.tone} dot>
              {t(status.label)}
            </Badge>
          </div>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {t(agency.contactName)} · {t(agency.city)}, {t(agency.country)}
          </p>
          <p className="mt-1 text-[10.5px] text-muted">
            {t("Partenaire depuis ")}
            {formatDate(agency.contractStart, true)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <Card className="p-2.5">
          <p className="text-[9px] text-muted">{t("Volume")}</p>
          <p className="mt-0.5 text-[12px] font-semibold text-ink">
            {formatMoney(stats.revenue)}
          </p>
        </Card>
        <Card className="p-2.5">
          <p className="text-[9px] text-muted">{t("Commission")}</p>
          <p className="mt-0.5 text-[12px] font-semibold text-ink">
            {formatMoney(stats.commission)}
          </p>
        </Card>
        <Card className="p-2.5">
          <p className="text-[9px] text-muted">{t("Séjours")}</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">
            {t(stats.count)}
          </p>
        </Card>
        <Card className="p-2.5">
          <p className="text-[9px] text-muted">{t("Clients")}</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">
            {t(stats.clients)}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-start">
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Contact")}
            </h2>
            <div className="mt-2 space-y-1.5">
              <a
                href={`mailto:${agency.email}`}
                className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
              >
                <Icon name="mail" size={14} className="text-brand-700" />
                <span className="truncate">{agency.email}</span>
              </a>
              {t(
                agency.phone && (
                  <a
                    href={`tel:${agency.phone}`}
                    className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
                  >
                    <Icon name="phone" size={14} className="text-brand-700" />
                    {agency.phone}
                  </a>
                ),
              )}
            </div>
            <div className="mt-2 border-t border-line pt-1">
              <InfoRow
                label={t("Commission négociée")}
                value={formatPercent(agency.commissionRate)}
                icon="coins"
              />
              <InfoRow
                label={t("Début du contrat")}
                value={formatDate(agency.contractStart, true)}
                icon="calendar"
              />
              <InfoRow label={t("Statut")} value={status.label} icon="shield" />
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Cycle de vie")}
            </h2>
            <div className="mt-2 space-y-2">
              {t(
                agency.status !== "active" && (
                  <Button
                    icon="check-circle"
                    className="w-full justify-start"
                    onClick={() => changeStatus("active")}
                  >
                    {t("Activer le partenaire")}
                  </Button>
                ),
              )}
              {t(
                agency.status === "active" && (
                  <Button
                    variant="outline"
                    icon="lock"
                    className="w-full justify-start"
                    onClick={() => changeStatus("suspended")}
                  >
                    {t("Suspendre l’agence")}
                  </Button>
                ),
              )}
              {t(
                agency.status === "pending" && (
                  <Button
                    variant="ghost"
                    icon="close"
                    className="w-full justify-start text-red-600 hover:bg-red-50"
                    onClick={() => changeStatus("suspended")}
                  >
                    {t("Refuser le dossier")}
                  </Button>
                ),
              )}
              <Button
                variant="ghost"
                icon="trash"
                className="w-full justify-start text-red-600 hover:bg-red-50"
                onClick={() => setDeleteOpen(true)}
              >
                {t("Supprimer l’agence")}
              </Button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {t(
                "L’activation exige un contrat daté. Une agence suspendue ne peut plus recevoir de réservations.",
              )}
            </p>
          </Card>

          {t(
            agency.notes && (
              <Card className="p-4">
                <h2 className="text-[13px] font-semibold text-ink">
                  {t("Notes")}
                </h2>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                  {agency.notes}
                </p>
              </Card>
            ),
          )}

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Clients apportés")}
              </h2>
              <span className="text-[10px] text-muted">
                {t(clients.length)}
              </span>
            </div>
            {t(
              clients.length ? (
                <div className="mt-2 space-y-1.5">
                  {clients.slice(0, 5).map((client) => (
                    <Link
                      key={client.id}
                      href={asRoute(`/clients/${client.id}`)}
                      className="flex items-center gap-2.5 rounded-xl px-1 py-1.5 transition hover:bg-canvas"
                    >
                      <Avatar
                        name={`${client.firstName} ${client.lastName}`}
                        tone={client.id.length}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11.5px] font-semibold text-ink">
                          {client.firstName} {client.lastName}
                        </p>
                        <p className="truncate text-[10px] text-muted">
                          {client.email}
                        </p>
                      </div>
                      <Icon
                        name="chevron-right"
                        size={13}
                        className="text-muted"
                      />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-muted">
                  {t("Aucun client rattaché.")}
                </p>
              ),
            )}
          </Card>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Réservations du partenaire")}
            </h2>
            <span className="text-[10.5px] text-muted">
              {t(bookings.length)}
              {t(" séjour(s)")}
            </span>
          </div>
          <div className="space-y-2">
            {t(
              bookings.length ? (
                bookings.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    db={db}
                    compact
                  />
                ))
              ) : (
                <Card className="p-5 text-center text-[11.5px] text-muted">
                  {t(
                    "Aucune réservation pour l’instant. Activez l’agence pour démarrer.",
                  )}
                </Card>
              ),
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("Modifier l’agence")}
        description={t("Contrat, commission et coordonnées du partenaire.")}
      >
        <AgencyForm agency={agency} onDone={() => setEditOpen(false)} />
      </Sheet>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          const result = deleteAgency(agency.id);
          toast(
            result.ok ? "Agence supprimée." : result.error,
            result.ok ? "success" : "danger",
          );
          if (result.ok) router.push("/agencies");
        }}
        title={t("Supprimer cette agence ?")}
        description={`${agency.name} sera retirée de votre réseau. Les réservations et clients rattachés bloquent la suppression.`}
        confirmLabel="Supprimer"
        tone="danger"
      />

      <p className="text-center text-[10px] text-muted">
        {formatPercent(agency.commissionRate)}
        {t(" de commission · ")}
        {t(stats.count)}
        {t("réservation(s) active(s)")}
      </p>
    </div>
  );
}
