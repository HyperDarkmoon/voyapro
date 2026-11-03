"use client";
import { roundMoney } from "@/lib/domain";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  Avatar,
  BackHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  InfoRow,
  LinkButton,
  Money,
  PageSkeleton,
  Progress,
  Sheet,
  Textarea,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { PaymentSheet } from "@/features/finance/payment-sheet";
import {
  BOOKING_STATUS,
  INVOICE_STATUS,
  clientName,
  invoiceForBooking,
  refundQuote,
  resolveInvoiceStatus,
} from "@/lib/domain";
import {
  daysBetween,
  formatDate,
  formatDateTime,
  formatLongDate,
  formatMoney,
  formatPercent,
  nightsLabel,
} from "@/lib/format";
import {
  cancelBooking,
  generateInvoice,
  setBookingStatus,
  useDatabase,
  useStoreReady,
} from "@/lib/store";
import { cancellationRisk } from "@/lib/ai";
import type { Booking } from "@/lib/types";

export function BookingDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const toast = useToast();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  const booking = db.bookings.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!booking) {
    return (
      <div>
        <BackHeader href="/reservations" label={t("Réservations")} />
        <Card className="p-2">
          <EmptyState
            icon="calendar"
            title={t("Réservation introuvable")}
            description={t("Elle a peut-être été supprimée de cet appareil.")}
            action={
              <LinkButton href="/reservations">
                {t("Retour à la liste")}
              </LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const client = db.clients.find((item) => item.id === booking.clientId);
  const hotel = db.hotels.find((item) => item.id === booking.hotelId);
  const agency = db.agencies.find((item) => item.id === booking.agencyId);
  const status = BOOKING_STATUS[booking.status];
  const nights = daysBetween(booking.checkIn, booking.checkOut);
  const remaining = Math.max(0, booking.total - booking.paid);
  const editable = ["pending", "confirmed"].includes(booking.status);
  const invoice = invoiceForBooking(db, booking.id);
  const invoiceStatus = invoice ? resolveInvoiceStatus(invoice) : null;
  const risk = ["pending", "confirmed"].includes(booking.status)
    ? cancellationRisk(db, booking)
    : null;
  const refund = refundQuote(booking);
  const refundNow = Math.min(booking.paid, refund.amount);

  const transition = (next: Booking["status"], message: string) => {
    const result = setBookingStatus(booking.id, next);
    toast(result.ok ? message : result.error, result.ok ? "success" : "danger");
  };

  const primaryAction = () => {
    if (booking.status === "pending")
      transition("confirmed", "Réservation confirmée.");
    else if (booking.status === "confirmed")
      transition("checked_in", "Check-in effectué, bon séjour !");
    else if (booking.status === "checked_in")
      transition("checked_out", "Séjour clôturé.");
  };

  return (
    <div className="animate-rise space-y-4 pb-6">
      <BackHeader
        href="/reservations"
        label={t("Réservations")}
        action={
          editable ? (
            <LinkButton
              href={`/reservations/${booking.id}/edit`}
              variant="outline"
              size="sm"
              icon="edit"
            >
              {t("Modifier")}
            </LinkButton>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] tracking-tight text-muted">
            {booking.reference}
          </p>
          <h1 className="mt-0.5 text-[24px] leading-tight font-semibold tracking-[-0.03em] text-ink">
            {clientName(client)}
          </h1>
        </div>
        <Badge tone={status.tone} dot className="px-3 py-1.5 text-[12px]">
          {t(status.label)}
        </Badge>
      </div>

      {/* Hotel hero */}
      <Card className="overflow-hidden">
        <div
          className={cn(
            "relative p-4 pb-5 text-white",
            hotel ? `cover-${hotel.tone}` : "bg-ink",
          )}
        >
          <div className="pointer-events-none absolute -top-10 -right-6 size-32 rounded-full bg-white/10 blur-xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.14em] uppercase opacity-70">
                <Icon name="map-pin" size={11} />
                {t(hotel?.city)}, {t(hotel?.country)}
              </p>
              <p className="mt-1.5 text-[19px] leading-tight font-semibold">
                {t(hotel?.name ?? "Hôtel")}
              </p>
              <div className="mt-1.5 flex items-center gap-1">
                {Array.from({ length: hotel?.stars ?? 0 }).map((_, index) => (
                  <Icon
                    key={index}
                    name="star"
                    size={10}
                    filled
                    className="text-sun"
                  />
                ))}
                <span className="ml-1 text-[10px] text-white/70">
                  {t("Note ")}
                  {t(hotel?.rating)}
                </span>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold ring-1 ring-white/20">
              {t(BOOKING_STATUS[booking.status].label)}
            </span>
          </div>

          <div className="relative mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div>
              <p className="text-[9px] tracking-[0.1em] text-white/55 uppercase">
                {t("Arrivée")}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold">
                {formatDate(booking.checkIn, true)}
              </p>
            </div>
            <div className="flex flex-col items-center px-2">
              <span className="text-[9px] font-medium text-white/60">
                {nightsLabel(nights)}
              </span>
              <span className="mt-1 flex w-16 items-center gap-0.5">
                <span className="size-1 rounded-full bg-white/40" />
                <span className="h-px flex-1 bg-white/25" />
                <Icon name="plane" size={11} className="text-white/70" />
                <span className="h-px flex-1 bg-white/25" />
                <span className="size-1 rounded-full bg-white/40" />
              </span>
            </div>
            <div className="text-right">
              <p className="text-[9px] tracking-[0.1em] text-white/55 uppercase">
                {t("Départ")}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold">
                {formatDate(booking.checkOut, true)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-line">
          <div className="px-3 py-3">
            <p className="text-[10px] text-muted">{t("Voyageurs")}</p>
            <p className="mt-0.5 text-[13px] font-semibold text-ink">
              {t(booking.guests)}
              {t("pers.")}
            </p>
          </div>
          <div className="px-3 py-3">
            <p className="text-[10px] text-muted">{t("Chambres")}</p>
            <p className="mt-0.5 text-[13px] font-semibold text-ink">
              {t(booking.rooms)}
            </p>
          </div>
          <div className="px-3 py-3">
            <p className="text-[10px] text-muted">{t("Canal")}</p>
            <p className="mt-0.5 truncate text-[13px] font-semibold text-ink capitalize">
              {t(booking.channel)}
            </p>
          </div>
        </div>
      </Card>

      {/* Action panel */}
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] text-muted">{t(status.description)}</p>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <Money
                value={remaining}
                className="text-[19px] font-semibold text-ink"
              />
              <span className="text-[11px] text-muted">
                {t("restant à encaisser")}
              </span>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] text-muted">{t("Total")}</p>
            <Money
              value={booking.total}
              className="text-[14px] font-semibold text-ink-soft"
            />
          </div>
        </div>
        <Progress
          value={booking.total > 0 ? booking.paid / booking.total : 0}
          tone={booking.paid >= booking.total ? "brand" : "sun"}
          className="mt-3"
        />

        <div className="mt-4 grid grid-cols-2 gap-2">
          {t(
            ["pending", "confirmed", "checked_in"].includes(booking.status) && (
              <Button
                size="md"
                icon={
                  booking.status === "pending"
                    ? "check"
                    : booking.status === "confirmed"
                      ? "arrow-right"
                      : "check-circle"
                }
                onClick={primaryAction}
                className="col-span-2"
              >
                {t(
                  booking.status === "pending"
                    ? "Confirmer la réservation"
                    : booking.status === "confirmed"
                      ? "Enregistrer l’arrivée"
                      : "Clôturer le séjour",
                )}
              </Button>
            ),
          )}
          {t(
            booking.status === "checked_out" && remaining > 0 && (
              <Button
                size="md"
                icon="wallet"
                onClick={() => setPaymentOpen(true)}
                className="col-span-2"
              >
                {t("Encaisser le solde")}
              </Button>
            ),
          )}
          {t(
            remaining > 0 &&
              ["pending", "confirmed", "checked_in"].includes(
                booking.status,
              ) && (
                <Button
                  variant="outline"
                  icon="wallet"
                  onClick={() => setPaymentOpen(true)}
                >
                  {t("Encaisser")}
                </Button>
              ),
          )}
          {t(
            invoice ? (
              <LinkButton
                href={`/finance/invoices/${invoice.id}`}
                variant="outline"
                icon="receipt"
              >
                {t("Facture")}
              </LinkButton>
            ) : (
              booking.status !== "cancelled" && (
                <Button
                  variant="outline"
                  icon="receipt"
                  onClick={() => {
                    const result = generateInvoice(booking.id);
                    toast(
                      result.ok
                        ? `Facture ${result.data.number} générée.`
                        : result.error,
                      result.ok ? "success" : "danger",
                    );
                  }}
                >
                  {t("Facturer")}
                </Button>
              )
            ),
          )}
          {t(
            editable && (
              <Button
                variant="ghost"
                icon="close"
                className="col-span-2 text-red-600"
                onClick={() => setCancelOpen(true)}
              >
                {t("Annuler la réservation")}
              </Button>
            ),
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr] lg:items-start">
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-1 text-[13px] font-semibold text-ink">
              {t("Détail du prix")}
            </h2>
            <InfoRow
              label={`${formatMoney(booking.nightlyRate)} × ${nights} nuit${nights > 1 ? "s" : ""} × ${booking.rooms} ch.`}
              value={<Money value={booking.subtotal} />}
            />
            <InfoRow
              label={t("Taxes enregistrées")}
              value={<Money value={booking.taxes} />}
            />
            <div className="my-1 h-px bg-line" />
            <InfoRow
              label={t("Total séjour")}
              value={<Money value={booking.total} className="font-semibold" />}
            />
            <InfoRow
              label={t("Encaissé")}
              value={
                <Money
                  value={booking.paid}
                  className={
                    booking.paid >= booking.total
                      ? "text-emerald-600"
                      : "text-ink"
                  }
                />
              }
            />
            <InfoRow
              label={t("Solde")}
              value={
                <Money
                  value={remaining}
                  className={
                    remaining > 0 ? "text-red-600" : "text-emerald-600"
                  }
                />
              }
            />
            <div className="mt-2 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-[10.5px] text-muted">
              <span>{t("Acompte conseillé à la confirmation")}</span>
              <Money value={roundMoney(booking.total * 0.3)} />
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-ink">
              {t("Chronologie")}
            </h2>
            <div className="mt-3 space-y-0">
              <TimelineItem
                label={t("Option créée")}
                detail={formatDateTime(booking.createdAt)}
                done
                tone="brand"
              />
              <TimelineItem
                label={
                  booking.status === "cancelled" ? "Annulation" : "Confirmation"
                }
                detail={
                  booking.status === "cancelled" && booking.cancellation
                    ? formatDateTime(booking.cancellation.at)
                    : ["confirmed", "checked_in", "checked_out"].includes(
                          booking.status,
                        )
                      ? "Validée"
                      : "En attente d’acompte"
                }
                done={booking.status !== "pending"}
                tone={booking.status === "cancelled" ? "coral" : "brand"}
              />
              <TimelineItem
                label={t("Arrivée")}
                detail={formatLongDate(booking.checkIn)}
                done={["checked_in", "checked_out"].includes(booking.status)}
                tone="brand"
              />
              <TimelineItem
                label={t("Départ")}
                detail={formatLongDate(booking.checkOut)}
                done={booking.status === "checked_out"}
                tone="brand"
                last
              />
            </div>
          </Card>

          {t(
            booking.cancellation && (
              <Card className="border-red-100 bg-red-50/60 p-4">
                <div className="flex items-center gap-2">
                  <Icon name="alert" size={15} className="text-red-600" />
                  <h2 className="text-[13px] font-semibold text-red-800">
                    {t("Annulée le ")}
                    {formatDate(booking.cancellation.at)}
                  </h2>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-red-700/80">
                  {t(booking.cancellation.reason)}
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-red-700">
                  <span>{t("Remboursement")}</span>
                  <Money
                    value={booking.cancellation.refund}
                    className="font-semibold"
                  />
                </div>
              </Card>
            ),
          )}

          {t(
            booking.notes && (
              <Card className="p-4">
                <h2 className="text-[13px] font-semibold text-ink">
                  {t("Notes internes")}
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  {booking.notes}
                </p>
              </Card>
            ),
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-ink">
              {t("Client")}
            </h2>
            <div className="flex items-center gap-3">
              <Avatar name={clientName(client)} tone={booking.id.length} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {clientName(client)}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {client?.email}
                </p>
              </div>
              {t(
                client?.tier === "gold" && (
                  <Badge tone="warning">{t("Gold")}</Badge>
                ),
              )}
            </div>
            <div className="mt-3 space-y-1.5">
              {t(
                client?.phone && (
                  <a
                    href={`tel:${client.phone}`}
                    className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
                  >
                    <Icon name="phone" size={14} className="text-brand-700" />
                    {client.phone}
                  </a>
                ),
              )}
              {t(
                client?.email && (
                  <a
                    href={`mailto:${client.email}`}
                    className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] font-medium text-ink-soft"
                  >
                    <Icon name="mail" size={14} className="text-brand-700" />
                    <span className="truncate">{client.email}</span>
                  </a>
                ),
              )}
            </div>
            {t(
              client && (
                <Link
                  href={asRoute(`/clients/${client.id}`)}
                  className="mt-3 flex items-center justify-between rounded-xl px-1 text-[11.5px] font-semibold text-brand-700"
                >
                  {t("Voir l’historique du client")}
                  <Icon name="arrow-right" size={13} />
                </Link>
              ),
            )}
          </Card>

          {t(
            agency && (
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-semibold text-ink">
                    {t("Agence partenaire")}
                  </h2>
                  <Badge
                    tone={
                      agency.status === "active"
                        ? "success"
                        : agency.status === "pending"
                          ? "warning"
                          : "danger"
                    }
                    dot
                  >
                    {t(agency.commissionRate * 100)}
                    {t("% comm.")}
                  </Badge>
                </div>
                <Link
                  href={asRoute(`/agencies/${agency.id}`)}
                  className="mt-2 block rounded-xl bg-canvas p-3"
                >
                  <p className="text-[12.5px] font-semibold text-ink">
                    {agency.name}
                  </p>
                  <p className="text-[11px] text-muted">
                    {t(agency.contactName)} · {t(agency.city)}
                  </p>
                </Link>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-muted">{t("Commission estimée")}</span>
                  <Money
                    value={roundMoney(booking.total * agency.commissionRate)}
                    className="font-semibold text-ink-soft"
                  />
                </div>
              </Card>
            ),
          )}

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Facture")}
              </h2>
              {t(
                invoiceStatus && (
                  <Badge tone={INVOICE_STATUS[invoiceStatus].tone} dot>
                    {t(INVOICE_STATUS[invoiceStatus].label)}
                  </Badge>
                ),
              )}
            </div>
            {t(
              invoice ? (
                <Link
                  href={asRoute(`/finance/invoices/${invoice.id}`)}
                  className="mt-2 block rounded-xl bg-canvas p-3"
                >
                  <p className="font-mono text-[11px] font-semibold text-ink">
                    {invoice.number}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted">
                    <span>
                      {t("Échéance ")}
                      {formatDate(invoice.dueAt)}
                    </span>
                    <Money
                      value={invoice.total}
                      className="font-semibold text-ink-soft"
                    />
                  </div>
                </Link>
              ) : (
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                  {t(
                    "Aucune facture émise. Générez-la à la confirmation ou au départ.",
                  )}
                </p>
              ),
            )}
          </Card>

          {t(
            risk && (
              <Card className="border-brand-100 bg-brand-50/50 p-4">
                <div className="flex items-center gap-2">
                  <Icon name="sparkles" size={14} className="text-brand-700" />
                  <h2 className="text-[12.5px] font-semibold text-ink">
                    {t("Risque d’annulation")}
                  </h2>
                  <span
                    className={cn(
                      "ml-auto text-[12px] font-semibold",
                      risk.level === "high"
                        ? "text-red-600"
                        : risk.level === "medium"
                          ? "text-amber-600"
                          : "text-emerald-600",
                    )}
                  >
                    {t(risk.score)} %
                  </span>
                </div>
                <Progress
                  value={risk.score / 100}
                  tone={
                    risk.level === "high"
                      ? "coral"
                      : risk.level === "medium"
                        ? "sun"
                        : "brand"
                  }
                  className="mt-2"
                />
                <p className="mt-1.5 text-[10.5px] text-muted">
                  {t(risk.label)} ·{" "}
                  {formatPercent(booking.paid / Math.max(1, booking.total))}
                  {t("déjà payé")}
                </p>
                <ul className="mt-2 space-y-1">
                  {risk.factors.slice(0, 3).map((factor) => (
                    <li
                      key={factor.label}
                      className="flex items-center justify-between text-[10.5px] text-ink-soft"
                    >
                      <span>{t(factor.label)}</span>
                      <span
                        className={
                          factor.points > 0
                            ? "font-semibold text-red-500"
                            : "font-semibold text-emerald-600"
                        }
                      >
                        {t(factor.points > 0 ? "+" : "")}
                        {t(factor.points)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ),
          )}
        </div>
      </div>

      <PaymentSheet
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        bookingId={booking.id}
      />

      <Sheet
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={t("Annuler la réservation")}
        description={`${booking.reference} · ${clientName(client)}`}
        footer={
          <div className="space-y-2">
            <Button
              variant="danger"
              size="lg"
              className="w-full"
              icon="close"
              onClick={() => {
                const result = cancelBooking(booking.id, reason);
                toast(
                  result.ok
                    ? `Réservation annulée. Remboursement : ${formatMoney(result.data.refund)}.`
                    : result.error,
                  result.ok ? "success" : "danger",
                );
                if (result.ok) setCancelOpen(false);
              }}
            >
              {t("Confirmer l’annulation")}
            </Button>
            <p className="text-center text-[10px] text-muted">
              {t("Un remboursement de")}
              {formatMoney(refundNow)}
              {t(" sera enregistré (paiement déjà encaissé : ")}
              {formatMoney(booking.paid)}).
            </p>
          </div>
        }
      >
        <div className="space-y-4 pb-2">
          <div className="rounded-2xl bg-amber-50 p-3.5 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-100">
            <p className="flex items-center gap-1.5 font-semibold">
              <Icon name="info" size={14} />
              {t("Politique d’annulation")}
            </p>
            <p className="mt-1">{t(refund.reason)}</p>
            <div className="mt-2 flex items-center justify-between font-semibold">
              <span>{t("Remboursement estimé")}</span>
              <Money value={refundNow} />
            </div>
            <p className="mt-1 text-[10px] opacity-70">
              {t(
                refund.hoursBefore > 0
                  ? `${Math.round(refund.hoursBefore)} h avant l’arrivée`
                  : "Arrivée déjà passée",
              )}
              {" · "}
              {Math.round(refund.rate * 100)}
              {t("% du montant payé")}
            </p>
          </div>
          <div className="rounded-2xl bg-canvas p-3.5 text-[11px] text-muted">
            <p className="flex items-center justify-between">
              <span>{t("Total séjour")}</span>
              <Money
                value={booking.total}
                className="font-medium text-ink-soft"
              />
            </p>
            <p className="mt-1 flex items-center justify-between">
              <span>{t("Déjà encaissé")}</span>
              <Money
                value={booking.paid}
                className="font-medium text-ink-soft"
              />
            </p>
            <p className="mt-1 flex items-center justify-between font-semibold text-ink">
              <span>{t("Net conservé")}</span>
              <Money value={booking.paid - refundNow} />
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-soft">
              {t("Motif d’annulation")}
            </p>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t(
                "Ex. vol annulé, changement de programme, demande du client…",
              )}
              rows={3}
            />
            <p className="mt-1 text-[10px] text-muted">
              {t("Le motif est conservé dans l’historique de la réservation.")}
            </p>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function TimelineItem({
  label,
  detail,
  done,
  tone,
  last,
}: {
  label: string;
  detail: string;
  done: boolean;
  tone: "brand" | "coral";
  last?: boolean;
}) {
  useLanguage();
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "mt-0.5 grid size-5 place-items-center rounded-full ring-2",
            done
              ? tone === "coral"
                ? "bg-red-500 text-white ring-red-100"
                : "bg-brand-600 text-white ring-brand-100"
              : "bg-white text-muted ring-line",
          )}
        >
          <Icon name={done ? "check" : "clock"} size={10} />
        </span>
        {t(
          !last && (
            <span
              className={cn(
                "my-0.5 w-px flex-1",
                done ? "bg-brand-200" : "bg-line",
              )}
            />
          ),
        )}
      </div>
      <div className={cn("min-w-0 flex-1", last ? "pb-0" : "pb-3.5")}>
        <p
          className={cn(
            "text-[11.5px] font-semibold",
            done ? "text-ink" : "text-muted",
          )}
        >
          {t(label)}
        </p>
        <p className="text-[10.5px] text-muted">{t(detail)}</p>
      </div>
    </div>
  );
}
