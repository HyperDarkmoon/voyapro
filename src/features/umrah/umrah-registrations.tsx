"use client";

import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Money,
  Select,
  Sheet,
  Textarea,
  asRoute,
  useToast,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { clientName } from "@/lib/domain";
import { formatDate, toISODate } from "@/lib/format";
import {
  deleteUmrahRegistration,
  saveUmrahRegistration,
  useDatabase,
} from "@/lib/store";
import type { UmrahRegistration } from "@/lib/types";
const STATUSES = {
  draft: "Brouillon",
  confirmed: "Confirmé",
  travelling: "En voyage",
  completed: "Terminé",
  cancelled: "Annulé",
} as const;
export function UmrahRegistrations() {
  useLanguage();
  const db = useDatabase(),
    toast = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<UmrahRegistration | null | undefined>(
    undefined,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const all = db.umrahRegistrations ?? [];
  const filtered = all
    .filter(
      (row) =>
        (status === "all" || row.status === status) &&
        [
          row.reference,
          row.packageName,
          clientName(db.clients.find((c) => c.id === row.clientId)),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => a.departureDate.localeCompare(b.departureDate));
  const detail = all.find((row) => row.id === selected);
  const active = all.filter(
    (row) => !["cancelled", "completed"].includes(row.status),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {t("Dossiers Omra de l’agence")}
          </h2>
          <p className="mt-1 text-xs leading-6 text-muted">
            {t(
              "Inscrivez vos clients, préparez les départs et suivez les formalités. Les dossiers restent utilisables hors ligne.",
            )}
          </p>
        </div>
        <Button icon="plus" onClick={() => setEditing(null)}>
          {t("Inscrire un client")}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Dossiers actifs", active.length],
          [
            "Voyageurs inscrits",
            active.reduce((sum, row) => sum + row.travellers, 0),
          ],
          [
            "Visas à traiter",
            active.filter((row) => row.visaStatus !== "approved").length,
          ],
          [
            "Permis à traiter",
            active.filter((row) => row.permitStatus !== "approved").length,
          ],
        ].map(([label, value]) => (
          <Card key={String(label)} className="p-4">
            <p className="text-[11px] text-muted">{t(label)}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label={t("Rechercher un dossier Omra")}
          placeholder={t("Client, référence, formule…")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          aria-label={t("Statut du dossier")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">{t("Tous les statuts")}</option>
          {Object.entries(STATUSES).map(([key, label]) => (
            <option key={key} value={key}>
              {t(label)}
            </option>
          ))}
        </Select>
      </div>
      {t(
        !filtered.length ? (
          <Card className="p-8 text-center">
            <Icon name="plane" size={32} className="mx-auto text-brand-600" />
            <h3 className="mt-4 font-semibold">{t("Aucun dossier Omra")}</h3>
            <p className="mt-2 text-xs leading-6 text-muted">
              {t(
                "Créez une inscription depuis une fiche client existante. Aucun paiement ni permis n’est créé automatiquement.",
              )}
            </p>
            <Button className="mt-5" onClick={() => setEditing(null)}>
              {t("Créer le premier dossier")}
            </Button>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((row) => {
              const client = db.clients.find((c) => c.id === row.clientId);
              const booking = db.bookings.find((b) => b.id === row.bookingId);
              return (
                <Card key={row.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] text-muted">
                        {row.reference}
                      </p>
                      <h3 className="mt-1 truncate font-semibold">
                        {clientName(client)}
                      </h3>
                    </div>
                    <Badge
                      tone={
                        row.status === "cancelled"
                          ? "neutral"
                          : row.status === "confirmed"
                            ? "success"
                            : "brand"
                      }
                    >
                      {t(STATUSES[row.status])}
                    </Badge>
                  </div>
                  <p className="mt-3 text-xs font-medium">{row.packageName}</p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDate(row.departureDate, true)} →{" "}
                    {formatDate(row.returnDate, true)}
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    {t(row.travellers)}
                    {t(" voyageur(s) · ")}
                    {t(row.roomType)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge
                      tone={
                        row.visaStatus === "approved" ? "success" : "warning"
                      }
                    >
                      {t(
                        row.visaStatus === "approved"
                          ? "Visa obtenu"
                          : row.visaStatus === "rejected"
                            ? "Visa refusé"
                            : "Visa en attente",
                      )}
                    </Badge>
                    <Badge
                      tone={
                        row.permitStatus === "approved" ? "success" : "warning"
                      }
                    >
                      {t(
                        row.permitStatus === "approved"
                          ? "Permis obtenu"
                          : "Permis en attente",
                      )}
                    </Badge>
                  </div>
                  {t(
                    booking && (
                      <p className="mt-3 text-xs text-muted">
                        {t("Solde de la réservation liée : ")}
                        <Money
                          value={Math.max(0, booking.total - booking.paid)}
                        />
                      </p>
                    ),
                  )}
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelected(row.id)}
                    >
                      {t("Voir le dossier")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="edit"
                      onClick={() => setEditing(row)}
                    >
                      {t("Modifier")}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ),
      )}
      {t(
        editing !== undefined && (
          <RegistrationForm
            key={editing?.id ?? "new"}
            registration={editing}
            onClose={() => setEditing(undefined)}
          />
        ),
      )}
      <Sheet
        open={Boolean(detail)}
        onClose={() => setSelected(null)}
        title={detail?.reference ?? "Dossier Omra"}
        description={t(
          "Suivi interne de l’agence. Les statuts de visa et permis sont saisis par votre équipe.",
        )}
      >
        {t(
          detail && (
            <div className="space-y-4">
              <Link
                className="text-lg font-semibold text-brand-700"
                href={asRoute(`/clients/${detail.clientId}`)}
              >
                {clientName(
                  db.clients.find((row) => row.id === detail.clientId),
                )}
              </Link>
              <Card className="space-y-3 p-4">
                <p className="font-semibold">{detail.packageName}</p>
                <p className="text-xs">
                  {formatDate(detail.departureDate, true)} →{" "}
                  {formatDate(detail.returnDate, true)}
                </p>
                <p className="text-xs">
                  {t(detail.travellers)}
                  {t(" voyageur(s) · ")}
                  {t(detail.roomType)}
                </p>
                <p className="text-xs">
                  {t("La Mecque : ")}
                  {t(detail.makkahHotel || "À définir")}
                </p>
                <p className="text-xs">
                  {t("Médine : ")}
                  {t(detail.madinahHotel || "À définir")}
                </p>
                <Badge>{t(STATUSES[detail.status])}</Badge>
              </Card>
              {t(
                detail.bookingId ? (
                  <Link
                    className="inline-flex items-center gap-2 text-xs font-semibold text-brand-700"
                    href={asRoute(`/reservations/${detail.bookingId}`)}
                  >
                    {t("Ouvrir la réservation et les paiements ")}
                    <Icon name="arrow-right" size={14} />
                  </Link>
                ) : (
                  <p className="rounded-xl bg-canvas p-3 text-xs leading-6 text-muted">
                    {t(
                      "Aucune réservation financière liée. Ce dossier ne crée pas d’encaissement dans Finances.",
                    )}
                  </p>
                ),
              )}
              {t(
                detail.notes && (
                  <p className="whitespace-pre-wrap text-xs leading-6 text-muted">
                    {detail.notes}
                  </p>
                ),
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon="edit"
                  onClick={() => {
                    setSelected(null);
                    setEditing(detail);
                  }}
                >
                  {t("Modifier")}
                </Button>
                {t(
                  detail.status !== "cancelled" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (
                          !window.confirm(
                            t(
                              "Annuler ce dossier Omra ? Les paiements liés restent gérés dans la réservation.",
                            ),
                          )
                        )
                          return;
                        const result = saveUmrahRegistration(
                          { ...detail, status: "cancelled" },
                          detail.id,
                        );
                        toast(
                          result.ok ? "Dossier annulé." : result.error,
                          result.ok ? "success" : "danger",
                        );
                      }}
                    >
                      {t("Annuler le dossier")}
                    </Button>
                  ),
                )}
                <Button
                  size="sm"
                  variant="danger"
                  icon="trash"
                  onClick={() => {
                    if (
                      !window.confirm(
                        t("Supprimer définitivement ce dossier Omra ?"),
                      )
                    )
                      return;
                    const result = deleteUmrahRegistration(detail.id);
                    toast(
                      result.ok ? "Dossier supprimé." : result.error,
                      result.ok ? "success" : "danger",
                    );
                    if (result.ok) setSelected(null);
                  }}
                >
                  {t("Supprimer")}
                </Button>
              </div>
            </div>
          ),
        )}
      </Sheet>
    </div>
  );
}
function RegistrationForm({
  registration,
  onClose,
}: {
  registration: UmrahRegistration | null;
  onClose: () => void;
}) {
  useLanguage();
  const db = useDatabase(),
    toast = useToast();
  const [form, setForm] = useState<
    Omit<UmrahRegistration, "id" | "reference" | "createdAt">
  >(
    registration ?? {
      clientId: "",
      packageName: "",
      departureDate: toISODate(new Date()),
      returnDate: "",
      travellers: 1,
      roomType: "quad",
      status: "draft",
      visaStatus: "pending",
      permitStatus: "pending",
      makkahHotel: "",
      madinahHotel: "",
      bookingId: null,
      notes: "",
    },
  );
  function change<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "clientId" ? { bookingId: null } : {}),
    }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const result = saveUmrahRegistration(form, registration?.id);
    toast(
      result.ok ? "Dossier Omra enregistré." : result.error,
      result.ok ? "success" : "danger",
    );
    if (result.ok) onClose();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={
        registration
          ? "Modifier le dossier Omra"
          : "Inscrire un client à l’Omra"
      }
      description={t(
        "Inscription effectuée par votre équipe pour un client existant.",
      )}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("Client")}>
          <Select
            required
            value={form.clientId}
            onChange={(e) => change("clientId", e.target.value)}
          >
            <option value="">{t("Sélectionner un client")}</option>
            {db.clients.map((client) => (
              <option key={client.id} value={client.id}>
                {clientName(client)}
              </option>
            ))}
          </Select>
        </Field>
        {t(
          !db.clients.length && (
            <Link
              className="text-xs text-brand-700 underline"
              href="/clients/new"
            >
              {t("Créer d’abord une fiche client")}
            </Link>
          ),
        )}
        <Field label={t("Formule / groupe")}>
          <Input
            required
            maxLength={200}
            placeholder={t("Ex. Omra Ramadan · groupe de mars")}
            value={form.packageName}
            onChange={(e) => change("packageName", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Départ")}>
            <Input
              required
              type="date"
              value={form.departureDate}
              onChange={(e) => change("departureDate", e.target.value)}
            />
          </Field>
          <Field label={t("Retour")}>
            <Input
              required
              type="date"
              min={form.departureDate}
              value={form.returnDate}
              onChange={(e) => change("returnDate", e.target.value)}
            />
          </Field>
          <Field label={t("Voyageurs")}>
            <Input
              required
              type="number"
              min={1}
              max={100}
              value={form.travellers}
              onChange={(e) => change("travellers", Number(e.target.value))}
            />
          </Field>
          <Field label={t("Chambre")}>
            <Select
              value={form.roomType}
              onChange={(e) =>
                change("roomType", e.target.value as typeof form.roomType)
              }
            >
              <option value="double">{t("Double")}</option>
              <option value="triple">{t("Triple")}</option>
              <option value="quad">{t("Quadruple")}</option>
            </Select>
          </Field>
        </div>
        <Field label={t("Statut du dossier")}>
          <Select
            value={form.status}
            onChange={(e) =>
              change("status", e.target.value as typeof form.status)
            }
          >
            {Object.entries(STATUSES).map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Visa")}>
            <Select
              value={form.visaStatus}
              onChange={(e) =>
                change("visaStatus", e.target.value as typeof form.visaStatus)
              }
            >
              <option value="pending">{t("En attente")}</option>
              <option value="approved">{t("Obtenu")}</option>
              <option value="rejected">{t("Refusé")}</option>
            </Select>
          </Field>
          <Field label={t("Permis Nusuk")}>
            <Select
              value={form.permitStatus}
              onChange={(e) =>
                change(
                  "permitStatus",
                  e.target.value as typeof form.permitStatus,
                )
              }
            >
              <option value="pending">{t("En attente")}</option>
              <option value="approved">{t("Obtenu")}</option>
            </Select>
          </Field>
        </div>
        <Field label={t("Hôtel à La Mecque")}>
          <Input
            maxLength={200}
            value={form.makkahHotel}
            onChange={(e) => change("makkahHotel", e.target.value)}
          />
        </Field>
        <Field label={t("Hôtel à Médine")}>
          <Input
            maxLength={200}
            value={form.madinahHotel}
            onChange={(e) => change("madinahHotel", e.target.value)}
          />
        </Field>
        <Field
          label={t("Réservation financière liée")}
          hint={t("Optionnel · même client")}
        >
          <Select
            value={form.bookingId ?? ""}
            onChange={(e) => change("bookingId", e.target.value || null)}
          >
            <option value="">{t("Aucune réservation liée")}</option>
            {db.bookings
              .filter(
                (row) =>
                  row.clientId === form.clientId && row.status !== "cancelled",
              )
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.reference}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t("Notes internes")}>
          <Textarea
            maxLength={5000}
            value={form.notes}
            onChange={(e) => change("notes", e.target.value)}
          />
        </Field>
        <Button type="submit" icon="check">
          {t("Enregistrer le dossier")}
        </Button>
      </form>
    </Sheet>
  );
}
