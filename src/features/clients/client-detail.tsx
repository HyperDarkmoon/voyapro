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
import { BookingCard } from "@/features/bookings/booking-card";
import { ClientForm } from "@/features/clients/client-form";
import { clientStats } from "@/lib/domain";
import { formatDate, formatMoney } from "@/lib/format";
import { deleteClient, useDatabase, useStoreReady } from "@/lib/store";

export function ClientDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const client = db.clients.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!client) {
    return (
      <div>
        <BackHeader href="/clients" label={t("Clients")} />
        <Card className="p-2">
          <EmptyState
            icon="users"
            title={t("Client introuvable")}
            description={t("Cette fiche n’existe plus sur cet appareil.")}
            action={
              <LinkButton href="/clients">{t("Retour aux clients")}</LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const stats = clientStats(db, client.id);
  const agency = db.agencies.find((item) => item.id === client.agencyId);
  const bookings = [...stats.bookings].sort((a, b) =>
    b.checkIn.localeCompare(a.checkIn),
  );

  return (
    <div className="animate-rise space-y-4 pb-6">
      <BackHeader
        href="/clients"
        label={t("Clients")}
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

      <div className="flex items-center gap-3">
        <Avatar
          name={`${client.firstName} ${client.lastName}`}
          tone={client.id.length}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[23px] leading-tight font-semibold tracking-[-0.03em] text-ink">
              {client.firstName} {client.lastName}
            </h1>
            {t(
              client.tier !== "standard" && (
                <Badge tone={client.tier === "gold" ? "warning" : "neutral"}>
                  {t(client.tier === "gold" ? "Gold" : "Silver")}
                </Badge>
              ),
            )}
            {t(
              client.type === "corporate" && (
                <Badge tone="info">{t("Entreprise")}</Badge>
              ),
            )}
          </div>
          <p className="mt-0.5 text-[11.5px] text-muted">
            {t("Client depuis")}
            {formatDate(client.createdAt, true)} ·{" "}
            {t(client.city || client.country)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <Card className="p-2.5 text-center">
          <p className="text-[9.5px] text-muted">{t("Séjours")}</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">
            {t(stats.count)}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[9.5px] text-muted">{t("Nuits")}</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">
            {t(stats.nights)}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[9.5px] text-muted">{t("Dépenses")}</p>
          <p className="mt-0.5 text-[12px] font-semibold text-ink">
            {formatMoney(stats.spend)}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[9.5px] text-muted">{t("Annul.")}</p>
          <p className="mt-0.5 text-[16px] font-semibold text-ink">
            {t(stats.cancelled)}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-start">
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Coordonnées")}
            </h2>
            <div className="mt-2 space-y-1.5">
              <a
                href={`mailto:${client.email}`}
                className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
              >
                <Icon name="mail" size={14} className="text-brand-700" />
                <span className="truncate">{client.email}</span>
              </a>
              {t(
                client.phone && (
                  <a
                    href={`tel:${client.phone}`}
                    className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
                  >
                    <Icon name="phone" size={14} className="text-brand-700" />
                    {client.phone}
                  </a>
                ),
              )}
            </div>
            <div className="mt-2 border-t border-line pt-1">
              <InfoRow
                label={t("Ville")}
                value={client.city || "—"}
                icon="map-pin"
              />
              <InfoRow label={t("Pays")} value={client.country} icon="globe" />
              <InfoRow
                label={t("Profil")}
                value={
                  client.type === "corporate" ? "Entreprise" : "Particulier"
                }
                icon="user"
              />
              <InfoRow
                label={t("Dernier séjour")}
                value={stats.lastStay ? formatDate(stats.lastStay, true) : "—"}
                icon="clock"
              />
            </div>
            {t(
              agency && (
                <Link
                  href={asRoute(`/agencies/${agency.id}`)}
                  className="mt-2 flex items-center justify-between rounded-xl bg-brand-50 px-3 py-2"
                >
                  <div>
                    <p className="text-[9.5px] font-medium tracking-wide text-brand-700 uppercase">
                      {t("Agence")}
                    </p>
                    <p className="text-[11.5px] font-semibold text-brand-900">
                      {agency.name}
                    </p>
                  </div>
                  <Icon
                    name="chevron-right"
                    size={14}
                    className="text-brand-700"
                  />
                </Link>
              ),
            )}
          </Card>

          {t(
            client.notes && (
              <Card className="p-4">
                <h2 className="text-[13px] font-semibold text-ink">
                  {t("Notes")}
                </h2>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                  {client.notes}
                </p>
              </Card>
            ),
          )}

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Actions")}
            </h2>
            <div className="mt-2 space-y-2">
              <LinkButton
                href="/reservations/new"
                variant="outline"
                icon="calendar"
                className="w-full justify-start"
              >
                {t("Nouvelle réservation")}
              </LinkButton>
              <Button
                variant="outline"
                icon="edit"
                className="w-full justify-start"
                onClick={() => setEditOpen(true)}
              >
                {t("Modifier la fiche")}
              </Button>
              <Button
                variant="ghost"
                icon="trash"
                className="w-full justify-start text-red-600 hover:bg-red-50"
                onClick={() => setDeleteOpen(true)}
              >
                {t("Supprimer le client")}
              </Button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {t(
                "La suppression est bloquée si le client possède un historique.",
              )}
            </p>
          </Card>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Historique de réservations")}
            </h2>
            <span className="text-[10.5px] text-muted">
              {t(bookings.length)}
              {t(" au total")}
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
                  {t("Aucune réservation pour ce client.")}
                </Card>
              ),
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("Modifier le client")}
        description={t(
          "Les informations sont partagées avec les réservations.",
        )}
      >
        <ClientForm client={client} onDone={() => setEditOpen(false)} />
      </Sheet>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          const result = deleteClient(client.id);
          toast(
            result.ok ? "Client supprimé." : result.error,
            result.ok ? "success" : "danger",
          );
          if (result.ok) router.push("/clients");
        }}
        title={t("Supprimer ce client ?")}
        description={`${client.firstName} ${client.lastName} sera retiré de votre base locale. Cette action est irréversible.`}
        confirmLabel="Supprimer"
        tone="danger"
      />

      <p className="text-center text-[10px] text-muted">
        {t(stats.count)}
        {t(" réservation(s) · ")}
        {formatMoney(stats.spend)}
        {t("de valeur client")}
      </p>
    </div>
  );
}
