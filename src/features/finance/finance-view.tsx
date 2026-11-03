"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";
import {
  Badge,
  Card,
  EmptyState,
  LinkButton,
  Money,
  PageHeader,
  PageSkeleton,
  SearchInput,
  Sheet,
  Tabs,
  asRoute,
  cn,
  useToast,
} from "@/components/ui";
import { FinanceInsights } from "./finance-insights";
import { PaymentSheet } from "@/features/finance/payment-sheet";
import { ApiError, fetchStripeCheckout } from "@/lib/api";
import {
  INVOICE_STATUS,
  PAYMENT_METHODS,
  resolveInvoiceStatus,
} from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { recordGatewayPayment, useDatabase, useStoreReady } from "@/lib/store";
import type { PaymentMethod } from "@/lib/types";

const METHOD_ICONS: Record<PaymentMethod, IconName> = {
  card: "credit-card",
  cash: "coins",
  transfer: "send",
  agency_credit: "compass",
};

type Tab = "payments" | "invoices";

export function FinanceView() {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(
    params.get("tab") === "invoices" ? "invoices" : "payments",
  );
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paymentFor, setPaymentFor] = useState<string | null>(null);
  const stripeHandled = useRef(false);

  // Stripe Checkout sends the browser back here. Confirm the session with the
  // server, then reconcile it into the local snapshot exactly once.
  useEffect(() => {
    const outcome = params.get("stripe");
    if (!outcome || stripeHandled.current) return;

    const sessionId = params.get("session_id");
    if (outcome === "cancel") {
      stripeHandled.current = true;
      toast("Paiement en ligne annulé.", "info");
      clearStripeParams();
      return;
    }
    if (outcome !== "success" || !sessionId) return;

    stripeHandled.current = true;

    void (async () => {
      try {
        const status = await fetchStripeCheckout(sessionId);
        if (status.paymentStatus !== "paid") {
          toast(
            "Paiement non confirmé par Stripe. Vérifiez avant d’encaisser à nouveau.",
            "warning",
          );
          return;
        }
        if (!status.bookingId) {
          toast("Paiement Stripe sans réservation associée.", "danger");
          return;
        }
        const result = recordGatewayPayment({
          id: `p_stripe_${status.sessionId}`,
          reference: `STRIPE-${status.sessionId.slice(-8).toUpperCase()}`,
          bookingId: status.bookingId,
          amount: status.amount,
          currency: status.currency,
          note: `Paiement en ligne Stripe (${status.currency.toUpperCase()})`,
          gateway: "stripe",
          gatewaySessionId: status.sessionId,
        });
        if (!result.ok) {
          toast(result.error, "danger");
          return;
        }
        toast(
          result.data.duplicate
            ? "Ce paiement Stripe était déjà enregistré."
            : `Paiement en ligne de ${formatMoney(status.amount)} enregistré.`,
          result.data.duplicate ? "info" : "success",
        );
      } catch (error) {
        toast(stripeReturnError(error), "danger");
      } finally {
        clearStripeParams();
      }
    })();
  }, [params, toast]);

  const invoices = useMemo(
    () =>
      db.invoices
        .map((invoice) => ({ invoice, status: resolveInvoiceStatus(invoice) }))
        .sort((a, b) => b.invoice.issuedAt.localeCompare(a.invoice.issuedAt)),
    [db.invoices],
  );

  const unfilteredPayments = useMemo(
    () => [...db.payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [db.payments],
  );

  const needle = query.trim().toLowerCase();
  const payments = unfilteredPayments.filter((payment) => {
    if (!needle) return true;
    const booking = db.bookings.find((item) => item.id === payment.bookingId);
    const client = db.clients.find((item) => item.id === booking?.clientId);
    return [
      payment.reference,
      payment.note,
      booking?.reference,
      client?.firstName,
      client?.lastName,
    ]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(needle));
  });

  const visibleInvoices = invoices.filter(({ invoice }) => {
    if (!needle) return true;
    const client = db.clients.find((item) => item.id === invoice.clientId);
    return [invoice.number, client?.firstName, client?.lastName, client?.email]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(needle));
  });

  const openBookings = db.bookings
    .filter(
      (booking) =>
        !["cancelled", "no_show"].includes(booking.status) &&
        booking.paid < booking.total,
    )
    .sort((a, b) => b.checkIn.localeCompare(a.checkIn));

  if (!ready) return <PageSkeleton />;

  return (
    <div className="animate-rise space-y-4">
      <PageHeader
        eyebrow={t("Finances")}
        title={t("Paiements & factures")}
        subtitle={t(
          "Encaissements, soldes et recouvrement en un seul endroit.",
        )}
        action={
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="hidden h-11 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white lg:inline-flex"
          >
            <Icon name="plus" size={17} />
            {t("Encaisser")}
          </button>
        }
      />

      <FinanceInsights onCollect={setPaymentFor} />

      <Tabs
        tabs={[
          { value: "payments", label: "Paiements", count: db.payments.length },
          { value: "invoices", label: "Factures", count: db.invoices.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={
            tab === "payments"
              ? "Référence, client, réservation…"
              : "Numéro de facture, client…"
          }
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white lg:hidden"
        >
          <Icon name="plus" size={17} />
          {t("Encaisser un paiement")}
        </button>
      </div>

      {t(
        tab === "payments" ? (
          payments.length ? (
            <div className="space-y-2">
              {payments.map((payment) => {
                const booking = db.bookings.find(
                  (item) => item.id === payment.bookingId,
                );
                const client = db.clients.find(
                  (item) => item.id === booking?.clientId,
                );
                const method = PAYMENT_METHODS[payment.method];
                return (
                  <div
                    key={payment.id}
                    className="flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-line"
                  >
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl",
                        payment.status === "refunded"
                          ? "bg-red-50 text-red-500"
                          : "bg-brand-50 text-brand-700",
                      )}
                    >
                      <Icon
                        name={
                          payment.status === "refunded"
                            ? "refresh"
                            : METHOD_ICONS[payment.method]
                        }
                        size={16}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[12.5px] font-semibold text-ink">
                          {t(
                            client
                              ? `${client.firstName} ${client.lastName}`
                              : "Client",
                          )}
                        </p>
                        {t(
                          payment.status === "refunded" && (
                            <Badge tone="danger">{t("Remboursé")}</Badge>
                          ),
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[10.5px] text-muted">
                        {t(method.label)} · {t(booking?.reference ?? "—")} ·{" "}
                        {formatDateTime(payment.paidAt)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <Money
                        value={
                          payment.status === "refunded"
                            ? -payment.amount
                            : payment.amount
                        }
                        className={cn(
                          "text-[13px] font-semibold",
                          payment.status === "refunded"
                            ? "text-red-500"
                            : "text-emerald-700",
                        )}
                      />
                      <p className="text-[9px] text-muted">
                        {payment.reference}
                      </p>
                    </div>
                    {t(
                      booking && (
                        <Link
                          href={asRoute(`/reservations/${booking.id}`)}
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas"
                          aria-label={t("Ouvrir la réservation")}
                        >
                          <Icon name="chevron-right" size={14} />
                        </Link>
                      ),
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="wallet"
              title={t("Aucun paiement")}
              description={t(
                "Encaissez un séjour pour voir apparaître la transaction.",
              )}
              action={
                <LinkButton href="/reservations">
                  {t("Voir les réservations")}
                </LinkButton>
              }
            />
          )
        ) : visibleInvoices.length ? (
          <div className="space-y-2">
            {visibleInvoices.map(({ invoice, status }) => {
              const client = db.clients.find(
                (item) => item.id === invoice.clientId,
              );
              const remaining = invoice.total - invoice.paid;
              return (
                <Link
                  key={invoice.id}
                  href={asRoute(`/finance/invoices/${invoice.id}`)}
                  className="group flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-line transition hover:ring-brand-200"
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl",
                      status === "paid"
                        ? "bg-emerald-50 text-emerald-600"
                        : status === "overdue"
                          ? "bg-red-50 text-red-500"
                          : "bg-canvas text-ink-soft",
                    )}
                  >
                    <Icon name="receipt" size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-mono text-[11.5px] font-semibold text-ink">
                        {invoice.number}
                      </p>
                      <Badge tone={INVOICE_STATUS[status].tone} dot>
                        {t(INVOICE_STATUS[status].label)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      {t(
                        client
                          ? `${client.firstName} ${client.lastName}`
                          : "Client",
                      )}
                      {t(" · émise ")}
                      {formatDate(invoice.issuedAt)}
                    </p>
                    <p className="text-[9.5px] text-muted">
                      {t("Échéance")}
                      {formatDate(invoice.dueAt)} ·{" "}
                      {t(
                        remaining > 0
                          ? `${formatMoney(remaining)} restant`
                          : "soldée",
                      )}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Money
                      value={invoice.total}
                      className="text-[13px] font-semibold text-ink"
                    />
                    <p className="text-[9px] text-muted">
                      {t(
                        invoice.paid > 0
                          ? `${formatMoney(invoice.paid)} payé`
                          : "non payée",
                      )}
                    </p>
                  </div>
                  <Icon
                    name="chevron-right"
                    size={14}
                    className="shrink-0 text-muted/60 group-hover:text-brand-600"
                  />
                </Link>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon="receipt"
            title={t("Aucune facture")}
            description={t(
              "Les factures sont générées depuis une réservation.",
            )}
            action={
              <LinkButton href="/reservations">
                {t("Ouvrir les réservations")}
              </LinkButton>
            }
          />
        ),
      )}

      {t(
        db.agencies.some((agency) => agency.status === "suspended") && (
          <Card className="flex items-start gap-2.5 border-amber-100 bg-amber-50/70 p-3.5">
            <Icon
              name="alert"
              size={15}
              className="mt-0.5 shrink-0 text-amber-600"
            />
            <p className="text-[11px] leading-relaxed text-amber-900">
              {t(
                db.agencies.filter((agency) => agency.status === "suspended")
                  .length,
              )}
              {t(
                "agence(s) suspendue(s). Vérifiez le recouvrement avant de réactiver leur compte.",
              )}
            </p>
          </Card>
        ),
      )}

      <p className="pt-1 text-center text-[10px] text-muted">
        {t("Taxes calculées selon le taux configuré, montants conservés sur chaque facture.")}
      </p>

      <Sheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={t("Choisir une réservation")}
        description={t(
          "Seules les réservations avec un solde restant sont proposées.",
        )}
      >
        <div className="space-y-2 pb-2">
          {t(
            openBookings.length ? (
              openBookings.map((booking) => {
                const client = db.clients.find(
                  (item) => item.id === booking.clientId,
                );
                const remaining = booking.total - booking.paid;
                return (
                  <button
                    key={booking.id}
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setPaymentFor(booking.id);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl bg-canvas px-3 py-2.5 text-left transition hover:bg-brand-50"
                  >
                    <span className="grid size-8 place-items-center rounded-lg bg-white text-brand-700 ring-1 ring-line">
                      <Icon name="calendar" size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-ink">
                        {t(
                          client
                            ? `${client.firstName} ${client.lastName}`
                            : "Client",
                        )}
                      </span>
                      <span className="block truncate text-[10px] text-muted">
                        {booking.reference} · {formatDate(booking.checkIn)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[12px] font-semibold text-ink">
                        {formatMoney(remaining)}
                      </span>
                      <span className="block text-[9px] text-muted">
                        {t("restant")}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="rounded-xl bg-canvas px-3 py-4 text-center text-[11.5px] text-muted">
                {t("Toutes les réservations sont soldées.")}
              </p>
            ),
          )}
        </div>
      </Sheet>

      <PaymentSheet
        open={Boolean(paymentFor)}
        onClose={() => setPaymentFor(null)}
        bookingId={paymentFor ?? ""}
      />
    </div>
  );
}

/** Drops the Stripe return parameters without reloading the page. */
function clearStripeParams() {
  const url = new URL(window.location.href);
  url.searchParams.delete("stripe");
  url.searchParams.delete("session_id");
  window.history.replaceState(
    null,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}

/** Keeps the return flow honest when Stripe cannot be reached. */
function stripeReturnError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 503) {
      return "Impossible de vérifier ce paiement : le service en ligne est désactivé. Vérifiez Stripe avant tout nouvel encaissement.";
    }
    if (error.status === 401)
      return "Session expirée : reconnectez-vous pour confirmer le paiement.";
    return error.message;
  }
  if (error instanceof TypeError) {
    return "Confirmation impossible : serveur injoignable. Le paiement reste visible dans Stripe.";
  }
  if (error instanceof Error) return error.message;
  return "La confirmation du paiement Stripe a échoué.";
}
