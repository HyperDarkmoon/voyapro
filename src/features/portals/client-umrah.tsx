"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { formatDate } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  LinkButton,
  Money,
  PageHeader,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";
import { portalRequest } from "./portal-client";
import type { PortalData } from "./portal-client";

const DEFAULT_DEPOSIT = 200;

interface UmrahRequest {
  id: string;
  departureId: string;
  departureReference?: string;
  packageName?: string;
  departureDate?: string;
  returnDate?: string;
  traveller?: {
    fullName?: string;
    passportNumber?: string;
    emergencyContact?: string;
    phone?: string;
    birthDate?: string;
  };
  roomType?: "double" | "triple" | "quad";
  travellers?: number;
  notes?: string;
  depositAmount?: number;
  depositPaidAt?: string;
  status: "pending_payment" | "pending" | "approved" | "rejected";
  rejectionReason?: string;
  createdAt: string;
}

export function ClientUmrah({
  data,
  refresh,
  revision = 0,
}: {
  data?: PortalData;
  refresh: () => void;
  revision?: number;
}) {
  useLanguage();
  const { user } = useAuth();
  const toast = useToast();

  const [requests, setRequests] = useState<UmrahRequest[] | null>(null);
  const [departureId, setDepartureId] = useState("");
  const [name, setName] = useState(user?.name ?? "");
  const [passport, setPassport] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [roomType, setRoomType] = useState<"double" | "triple" | "quad">(
    "double",
  );
  const [travellers, setTravellers] = useState(1);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      portalRequest<{ requests: UmrahRequest[] }>(
        "/api/portals/umrah-request",
      )
        .then((result) => {
          if (active) setRequests(result.requests);
        })
        .catch(() => {
          if (active) setRequests([]);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [revision]);

  const departures = data?.umrahDepartures ?? [];
  const selected = departures.find((row) => row.id === departureId);
  const deposit = selected?.depositAmount ?? DEFAULT_DEPOSIT;

  const activeRequest = requests?.find(
    (row) => row.status === "pending" || row.status === "pending_payment",
  );
  const approvedRequest = requests?.find((row) => row.status === "approved");
  const lastRejected = requests?.find((row) => row.status === "rejected");
  const blocked = Boolean(activeRequest || approvedRequest);

  async function startPayment(requestId: string) {
    setBusy(true);
    try {
      const { url } = await portalRequest<{ url: string }>(
        "/api/portals/umrah-request/checkout",
        "POST",
        { id: requestId },
      );
      window.location.assign(url);
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : t("Paiement de l’acompte indisponible."),
        "danger",
      );
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!departureId) {
      toast(t("Choisissez un départ."), "danger");
      return;
    }
    setBusy(true);
    try {
      const result = await portalRequest<{ request: UmrahRequest }>(
        "/api/portals/umrah-request",
        "POST",
        {
          departureId,
          fullName: name || user?.name || "",
          passportNumber: passport,
          emergencyContact: contact,
          phone,
          birthDate,
          roomType,
          travellers,
          notes,
        },
      );
      setRequests((current) => [result.request, ...(current ?? [])]);
      await startPayment(result.request.id);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : t("Demande impossible."),
        "danger",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow={t("Mes voyages")}
        title={t("Demander une Omra")}
        subtitle={t(
          "Choisissez un départ, renseignez votre dossier et réglez l’acompte en ligne. Votre espace pèlerin s’ouvre après validation.",
        )}
      />

      {requests === null && (
        <p role="status" className="text-[12px] text-muted">
          {t("Chargement…")}
        </p>
      )}

      {activeRequest && (
        <Card className="space-y-3 border-l-4 border-l-amber-400 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-ink">
                {activeRequest.status === "pending_payment"
                  ? t("Acompte à régler")
                  : t("Demande en attente de validation")}
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {activeRequest.departureReference} ·{" "}
                {activeRequest.packageName}
                {activeRequest.departureDate
                  ? ` · ${formatDate(activeRequest.departureDate, true)}`
                  : ""}
              </p>
            </div>
            <Badge tone={activeRequest.status === "pending" ? "info" : "warning"}>
              {activeRequest.status === "pending"
                ? t("En validation")
                : t("Acompte en attente")}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas p-3">
            <div>
              <p className="text-[11px] text-muted">{t("Acompte")}</p>
              <p className="text-[15px] font-semibold text-ink">
                <Money value={activeRequest.depositAmount ?? DEFAULT_DEPOSIT} />
              </p>
            </div>
            {activeRequest.status === "pending_payment" ? (
              <Button
                size="sm"
                disabled={busy}
                icon="credit-card"
                onClick={() => void startPayment(activeRequest.id)}
              >
                {busy ? t("Redirection…") : t("Payer l’acompte")}
              </Button>
            ) : (
              <p className="text-[11px] text-muted">
                {t("L’administration vérifie votre dossier.")}
              </p>
            )}
          </div>
        </Card>
      )}

      {approvedRequest && (
        <Card className="space-y-3 border-l-4 border-l-emerald-400 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-ink">
                {t("Inscription confirmée")}
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {approvedRequest.departureReference} ·{" "}
                {approvedRequest.packageName}
              </p>
            </div>
            <Badge tone="success">{t("Approuvée")}</Badge>
          </div>
          <p className="text-[11.5px] text-muted">
            {t(
              "Votre dossier pèlerin est ouvert. Retrouvez votre checklist, votre guide et votre badge dans l’espace pèlerin.",
            )}
          </p>
          <LinkButton href="/pilgrim" size="sm" iconRight="arrow-right">
            {t("Ouvrir mon espace pèlerin")}
          </LinkButton>
        </Card>
      )}

      {lastRejected && !blocked && (
        <Card className="space-y-2 border-l-4 border-l-red-400 p-5">
          <p className="text-[13px] font-semibold text-ink">
            {t("Demande refusée")}
          </p>
          <p className="text-[11.5px] text-muted">
            {lastRejected.departureReference} ·{" "}
            {lastRejected.packageName}
          </p>
          {lastRejected.rejectionReason && (
            <p className="rounded-xl bg-red-50 p-3 text-[11.5px] text-red-700">
              {lastRejected.rejectionReason}
            </p>
          )}
          <p className="text-[11.5px] text-muted">
            {t("Vous pouvez soumettre une nouvelle demande ci-dessous.")}
          </p>
        </Card>
      )}

      {!blocked && requests !== null && (
        <form className="space-y-4" onSubmit={submit}>
          <Card className="space-y-3 p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">{t("1. Votre départ")}</h2>
              <span className="text-[11px] text-muted">
                {t("Acompte requis")} : <Money value={deposit} />
              </span>
            </div>
            {departures.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {departures.map((departure) => {
                  const active = departure.id === departureId;
                  return (
                    <button
                      key={departure.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDepartureId(departure.id)}
                      className={
                        "rounded-2xl p-4 text-left ring-1 transition " +
                        (active
                          ? "bg-brand-50 ring-2 ring-brand-500"
                          : "bg-white ring-line hover:bg-canvas")
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold tracking-[0.12em] text-brand-700 uppercase">
                          {departure.reference}
                        </span>
                        {active && (
                          <span className="text-[10px] font-semibold text-brand-700">
                            {t("Sélectionné")}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13.5px] font-semibold text-ink">
                        {departure.packageName}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-muted">
                        {formatDate(departure.departureDate, true)} —{" "}
                        {formatDate(departure.returnDate, true)}
                      </p>
                      <p className="mt-2 line-clamp-2 text-[11px] text-muted">
                        {departure.makkahHotel
                          ? `${t("La Mecque")} : ${departure.makkahHotel}`
                          : ""}
                        {departure.madinahHotel
                          ? ` · ${t("Médine")} : ${departure.madinahHotel}`
                          : ""}
                      </p>
                      <p className="mt-2 text-[11px] font-semibold text-ink">
                        {t("Acompte")} :{" "}
                        <Money
                          value={departure.depositAmount ?? DEFAULT_DEPOSIT}
                        />
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-canvas p-3 text-[12px] text-muted">
                {t("Aucun départ confirmé n’est disponible pour le moment.")}
              </p>
            )}
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="font-semibold text-ink">
              {t("2. Informations du voyageur")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Nom complet")} htmlFor="umrah-name">
                <Input
                  id="umrah-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  required
                />
              </Field>
              <Field label={t("Passeport")} htmlFor="umrah-passport">
                <Input
                  id="umrah-passport"
                  value={passport}
                  onChange={(event) => setPassport(event.target.value)}
                  autoComplete="off"
                  required
                />
              </Field>
              <Field label={t("Téléphone")} htmlFor="umrah-phone">
                <Input
                  id="umrah-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                />
              </Field>
              <Field label={t("Date de naissance")} htmlFor="umrah-birth">
                <Input
                  id="umrah-birth"
                  type="date"
                  value={birthDate}
                  onChange={(event) => setBirthDate(event.target.value)}
                />
              </Field>
              <Field
                label={t("Contact d’urgence")}
                hint={t("Nom et téléphone d’un proche.")}
                htmlFor="umrah-contact"
                className="sm:col-span-2"
              >
                <Input
                  id="umrah-contact"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  required
                />
              </Field>
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="font-semibold text-ink">
              {t("3. Hébergement et remarques")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Voyageurs")} htmlFor="umrah-travellers">
                <Select
                  id="umrah-travellers"
                  value={String(travellers)}
                  onChange={(event) =>
                    setTravellers(Number(event.target.value))
                  }
                >
                  {[1, 2, 3, 4].map((value) => (
                    <option key={value} value={value}>
                      {value} {t(value > 1 ? "personnes" : "personne")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("Type de chambre")} htmlFor="umrah-room">
                <Select
                  id="umrah-room"
                  value={roomType}
                  onChange={(event) =>
                    setRoomType(
                      event.target.value as "double" | "triple" | "quad",
                    )
                  }
                >
                  <option value="double">{t("Double")}</option>
                  <option value="triple">{t("Triple")}</option>
                  <option value="quad">{t("Quadruple")}</option>
                </Select>
              </Field>
              <Field
                label={t("Remarques")}
                hint={t("Allergies, mobilité, régime alimentaire…")}
                htmlFor="umrah-notes"
                className="sm:col-span-2"
              >
                <Textarea
                  id="umrah-notes"
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={500}
                />
              </Field>
            </div>
          </Card>

          <Card className="space-y-3 border-l-4 border-l-brand-500 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  {t("Acompte à régler maintenant")}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {t(
                    "Le solde sera réglé après validation de votre dossier. Paiement sécurisé par Stripe.",
                  )}
                </p>
              </div>
              <p className="text-[20px] font-semibold text-ink">
                <Money value={deposit} />
              </p>
            </div>
            <Button
              type="submit"
              disabled={busy || !departureId}
              icon="credit-card"
            >
              {busy
                ? t("Redirection vers le paiement…")
                : t("Envoyer et payer l’acompte")}
            </Button>
          </Card>
        </form>
      )}
    </div>
  );
}
