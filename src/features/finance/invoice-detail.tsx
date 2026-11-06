"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  BackHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  LinkButton,
  Money,
  PageSkeleton,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { COMPANY } from "@/lib/config";
import {
  INVOICE_STATUS,
  PAYMENT_METHODS,
  clientName,
  resolveInvoiceStatus,
} from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import {
  markInvoicePaid,
  setInvoiceStatus,
  useDatabase,
  useStoreReady,
} from "@/lib/store";

export function InvoiceDetailView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const invoice = db.invoices.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!invoice) {
    return (
      <div>
        <BackHeader href="/finance" label={t("Finances")} />
        <Card className="p-2">
          <EmptyState
            icon="receipt"
            title={t("Facture introuvable")}
            description={t("Cette facture n’existe plus sur cet appareil.")}
            action={
              <LinkButton href="/finance">
                {t("Retour aux finances")}
              </LinkButton>
            }
          />
        </Card>
      </div>
    );
  }

  const status = resolveInvoiceStatus(invoice);
  const client = db.clients.find((item) => item.id === invoice.clientId);
  const booking = db.bookings.find((item) => item.id === invoice.bookingId);
  const hotel = db.hotels.find((item) => item.id === booking?.hotelId);
  const payments = db.payments.filter(
    (payment) => payment.bookingId === invoice.bookingId,
  );
  const remaining = invoice.total - invoice.paid;

  const run = (
    action: () => { ok: boolean; message: string },
    successMessage?: string,
  ) => {
    setBusy(true);
    const result = action();
    setBusy(false);
    toast(
      result.ok ? (successMessage ?? result.message) : result.message,
      result.ok ? "success" : "danger",
    );
  };

  return (
    <div className="animate-rise pb-8">
      <div className="no-print">
        <BackHeader
          href="/finance"
          label={t("Finances")}
          action={
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-ink-soft ring-1 ring-line"
            >
              <Icon name="printer" size={14} />
              {t("Imprimer")}
            </button>
          }
        />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
              {t("Facture")}
            </p>
            <h1 className="mt-1 font-mono text-[22px] font-semibold tracking-tight text-ink">
              {invoice.number}
            </h1>
          </div>
          <Badge
            tone={INVOICE_STATUS[status].tone}
            dot
            className="px-3 py-1.5 text-[12px]"
          >
            {t(INVOICE_STATUS[status].label)}
          </Badge>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button
            variant="primary"
            size="sm"
            icon="check"
            disabled={busy || remaining <= 0 || status === "cancelled"}
            onClick={() =>
              run(() => {
                const result = markInvoicePaid(invoice.id);
                return result.ok
                  ? {
                      ok: true,
                      message: `Paiement de ${formatMoney(invoice.total - invoice.paid)} enregistré.`,
                    }
                  : { ok: false, message: result.error };
              })
            }
          >
            {t("Marquer payée")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon="send"
            disabled={busy || status !== "draft"}
            onClick={() =>
              run(() => {
                const result = setInvoiceStatus(invoice.id, "sent");
                return result.ok
                  ? { ok: true, message: "Facture envoyée." }
                  : { ok: false, message: result.error };
              })
            }
          >
            {t("Envoyer")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon="printer"
            onClick={() => window.print()}
          >
            {t("PDF / Imprimer")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon="close"
            className="text-red-600"
            disabled={busy || status === "paid" || status === "cancelled"}
            onClick={() =>
              run(() => {
                const result = setInvoiceStatus(invoice.id, "cancelled");
                return result.ok
                  ? { ok: true, message: "Facture annulée." }
                  : { ok: false, message: result.error };
              })
            }
          >
            {t("Annuler")}
          </Button>
        </div>
      </div>

      <div className="print-sheet overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
        <div className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="cover-sea grid size-11 shrink-0 place-items-center rounded-xl">
              <span className="text-[21px] leading-none font-bold tracking-[-0.08em] text-white">
                V
              </span>
            </span>
            <div>
              <p className="text-[16px] font-semibold tracking-[-0.03em] text-ink">
                {t("Voya")}
                <span className="text-brand-600">{t("Pro")}</span>
              </p>
              <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted">
                {COMPANY.address}
                <br />
                {COMPANY.email} · {COMPANY.phone}
                <br />
                {t(COMPANY.taxId)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
              {t("Facture")}
            </p>
            <p className="mt-1 font-mono text-[15px] font-semibold text-ink">
              {invoice.number}
            </p>
            <p className="mt-1 text-[9.5px] text-muted">
              {t("Émise le ")}
              {formatDate(invoice.issuedAt, true)}
            </p>
            <p className="text-[9.5px] text-muted">
              {t("Échéance ")}
              {formatDate(invoice.dueAt, true)}
            </p>
            {t(
              status === "paid" && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <Icon name="check" size={9} />
                  {t("ACQUITTÉE")}
                </span>
              ),
            )}
          </div>
        </div>

        <div className="grid gap-4 border-b border-line p-5 sm:grid-cols-2 sm:p-7">
          <div>
            <p className="text-[9px] font-semibold tracking-[0.14em] text-muted uppercase">
              {t("Facturé à")}
            </p>
            <p className="mt-1 text-[13px] font-semibold text-ink">
              {clientName(client)}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
              {client?.email}
              {t(client?.phone ? ` · ${client.phone}` : "")}
              {t(client?.city ? ` · ${client.city}, ${client.country}` : "")}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-[9px] font-semibold tracking-[0.14em] text-muted uppercase">
              {t("Séjour")}
            </p>
            <p className="mt-1 text-[12px] font-semibold text-ink">
              {hotel?.name}
            </p>
            <p className="text-[10.5px] text-muted">
              {t(
                booking
                  ? `${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)}`
                  : "—",
              )}
              {t(
                booking
                  ? ` · ${booking.rooms} ch. · ${booking.guests} pers.`
                  : "",
              )}
            </p>
            {t(
              booking && (
                <Link
                  href={asRoute(`/reservations/${booking.id}`)}
                  className="no-print mt-1 inline-flex items-center gap-1 text-[9.5px] font-semibold text-brand-700"
                >
                  {t("Référence")}
                  {booking.reference}
                  <Icon name="arrow-up-right" size={10} />
                </Link>
              ),
            )}
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-[9px] font-semibold tracking-[0.1em] text-muted uppercase">
                <th className="pb-2">{t("Désignation")}</th>
                <th className="pb-2 text-center">{t("Qté")}</th>
                <th className="pb-2 text-right">P.U.</th>
                <th className="pb-2 text-right">{t("Total")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line, index) => (
                <tr
                  key={index}
                  className="border-b border-line/60 text-[10.5px]"
                >
                  <td className="py-2.5 pr-2 text-ink">{t(line.label)}</td>
                  <td className="py-2.5 text-center text-muted">
                    {t(line.quantity)}
                  </td>
                  <td className="py-2.5 text-right text-muted">
                    {formatMoney(line.unitPrice, true)}
                  </td>
                  <td className="py-2.5 text-right font-medium text-ink">
                    {formatMoney(line.quantity * line.unitPrice, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-end">
            <div className="w-full max-w-[260px] space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>{t("Sous-total HT")}</span>
                <Money value={invoice.subtotal} precise />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>{t("Taxes enregistrées")}</span>
                <Money value={invoice.taxes} precise />
              </div>
              <div className="flex items-center justify-between border-t border-line pt-1.5 text-[13px] font-semibold text-ink">
                <span>{t("Total TTC")}</span>
                <Money value={invoice.total} precise />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>{t("Déjà réglé")}</span>
                <Money value={invoice.paid} precise />
              </div>
              <div
                className={cn(
                  "flex items-center justify-between rounded-lg px-2 py-1.5 text-[11.5px] font-semibold",
                  remaining > 0
                    ? "bg-red-50 text-red-700"
                    : "bg-emerald-50 text-emerald-700",
                )}
              >
                <span>{t(remaining > 0 ? "Solde dû" : "Solde")}</span>
                <Money value={remaining} precise />
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-canvas p-3">
            <p className="text-[9px] font-semibold tracking-[0.1em] text-muted uppercase">
              {t("Règlements")}
            </p>
            {t(
              payments.length ? (
                <div className="mt-1.5 space-y-1">
                  {payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex items-center justify-between text-[10px]"
                    >
                      <span className="text-muted">
                        {formatDateTime(payment.paidAt)} ·{" "}
                        {t(PAYMENT_METHODS[payment.method].label)} ·{" "}
                        {payment.reference}
                      </span>
                      <span
                        className={cn(
                          "font-medium",
                          payment.status === "refunded"
                            ? "text-red-600"
                            : "text-ink",
                        )}
                      >
                        {t(payment.status === "refunded" ? "−" : "")}
                        {formatMoney(payment.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[10px] text-muted">
                  {t("Aucun règlement enregistré.")}
                </p>
              ),
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3 text-[9px] leading-relaxed text-muted">
            <div>
              <p className="font-semibold text-ink-soft">
                {t("Conditions de paiement")}
              </p>
              <p>
                {t("Paiement à réception, échéance ")}
                {formatDate(invoice.dueAt, true)}.
              </p>
                          </div>
            <div className="text-right">
              <p className="font-semibold text-ink-soft">
                {t("Coordonnées bancaires")}
              </p>
              <p>{t(COMPANY.bank)}</p>
              <p>
                {COMPANY.name} · {t(COMPANY.country)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="no-print mt-4 flex items-center justify-center gap-1.5 text-[10px] text-muted">
        <Icon name="lock" size={12} />
        {t("Document généré localement · données non transmises")}
      </div>
    </div>
  );
}
