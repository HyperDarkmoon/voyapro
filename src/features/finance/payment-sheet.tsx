"use client";
import { roundMoney } from "@/lib/domain";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import {
  Button,
  Field,
  Input,
  Money,
  Sheet,
  Textarea,
  cn,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  createStripeCheckout,
  fetchBackendHealth,
  type StripeCheckoutSession,
} from "@/lib/api";
import { PAYMENT_METHODS } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import {
  recordPayment,
  flushOutbox,
  getSyncError,
  useDatabase,
} from "@/lib/store";
import type { Booking, PaymentMethod } from "@/lib/types";

const METHOD_ICONS: Record<PaymentMethod, IconName> = {
  card: "credit-card",
  cash: "coins",
  transfer: "send",
  agency_credit: "compass",
};

export function PaymentSheet({
  open,
  onClose,
  bookingId,
}: {
  open: boolean;
  onClose: () => void;
  bookingId: string;
}) {
  useLanguage();
  const db = useDatabase();
  const booking = db.bookings.find((item) => item.id === bookingId);

  if (!open || !booking) return null;

  // Remounting the form on each opening resets its fields without an effect.
  return (
    <PaymentForm
      key={`${booking.id}-${booking.paid}`}
      booking={booking}
      onClose={onClose}
    />
  );
}

function PaymentForm({
  booking,
  onClose,
}: {
  booking: Booking;
  onClose: () => void;
}) {
  useLanguage();
  const toast = useToast();
  const remaining = Math.max(0, booking.total - booking.paid);
  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [note, setNote] = useState("");
  const [checkout, setCheckout] = useState<"checking" | "ready" | "off">(
    "checking",
  );
  const [busy, setBusy] = useState(false);

  const parsed = Number(amount.replace(",", "."));
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed <= remaining;

  useEffect(() => {
    let cancelled = false;
    fetchBackendHealth()
      .then((health) => {
        if (!cancelled)
          setCheckout(health.features?.payments.enabled ? "ready" : "off");
      })
      .catch(() => {
        if (!cancelled) setCheckout("off");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function payOnline() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      let session: StripeCheckoutSession;
      try {
        session = await createStripeCheckout(booking.id, parsed);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
        // Local-first: the booking may live only in localStorage so far.
        await flushOutbox();
        if (getSyncError()) throw new Error(getSyncError());
        session = await createStripeCheckout(booking.id, parsed);
      }
      if (!session.url)
        throw new Error("Stripe n’a pas renvoyé d’URL de paiement.");
      window.location.assign(session.url);
    } catch (error) {
      toast(checkoutError(error), "danger");
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t("Encaisser un paiement")}
      description={`${booking.reference} · solde restant ${formatMoney(remaining)}`}
      footer={
        <Button
          size="lg"
          className="w-full"
          disabled={!valid}
          icon="check"
          onClick={() => {
            const result = recordPayment(booking.id, parsed, method, note);
            if (!result.ok) {
              toast(result.error, "danger");
              return;
            }
            toast(`Paiement de ${formatMoney(parsed)} enregistré.`);
            onClose();
          }}
        >
          {t("Encaisser")}
          {t(valid ? formatMoney(parsed) : "")}
        </Button>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="rounded-2xl bg-canvas p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] text-muted">
              {t("Total séjour")}
            </span>
            <Money
              value={booking.total}
              className="text-[13px] font-semibold text-ink"
            />
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[11.5px] text-muted">
              {t("Déjà encaissé")}
            </span>
            <Money
              value={booking.paid}
              className="text-[13px] font-medium text-ink-soft"
            />
          </div>
          <div className="my-2 h-px bg-line" />
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-ink">
              {t("Reste à payer")}
            </span>
            <Money
              value={remaining}
              className="text-[15px] font-semibold text-brand-700"
            />
          </div>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setAmount(String(remaining))}
            className={cn(
              "h-8 rounded-lg px-2.5 text-[11px] font-semibold ring-1 transition",
              Number(amount) === remaining
                ? "bg-brand-700 text-white ring-brand-700"
                : "bg-white text-ink-soft ring-line",
            )}
          >
            {t("Solde total")}
          </button>
          <button
            type="button"
            onClick={() =>
              setAmount(
                String(Math.min(remaining, roundMoney(booking.total * 0.3))),
              )
            }
            className="h-8 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-ink-soft ring-1 ring-line transition hover:bg-canvas"
          >
            {t("Acompte 30 %")}
          </button>
        </div>

        <Field label={t("Montant")} hint={t("TND")} required>
          <div className="relative">
            <Input
              type="number"
              min={0.001}
              max={remaining}
              step="0.001"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="pr-14 text-[18px] font-semibold"
            />
            <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-[11px] font-semibold text-muted">
              {t("TND")}
            </span>
          </div>
          {t(
            !valid && amount !== "" && (
              <p className="text-[11px] font-medium text-red-600">
                {t("Le montant doit être positif et inférieur ou égal à")}
                {formatMoney(remaining)}.
              </p>
            ),
          )}
        </Field>

        <Field label={t("Moyen de paiement")}>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMethod(key)}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-semibold ring-1 transition",
                  method === key
                    ? "bg-brand-50 text-brand-800 ring-brand-200"
                    : "bg-white text-ink-soft ring-line hover:bg-canvas",
                )}
              >
                <Icon name={METHOD_ICONS[key]} size={16} />
                {t(PAYMENT_METHODS[key].label)}
              </button>
            ))}
          </div>
        </Field>

        {t(
          method === "card" && checkout === "ready" && (
            <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-brand-700 ring-1 ring-brand-100">
                  <Icon name="lock" size={15} />
                </span>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-ink">
                    {t("Payer en ligne par carte")}
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                    {t(
                      "Le client est redirigé vers Stripe Checkout, puis le paiement s’enregistre automatiquement au retour.",
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                icon="credit-card"
                iconRight="arrow-right"
                className="mt-3 w-full"
                disabled={!valid || busy}
                onClick={payOnline}
              >
                {t(
                  busy
                    ? "Ouverture de Stripe…"
                    : `Payer ${valid ? formatMoney(parsed) : ""} en ligne`,
                )}
              </Button>
            </div>
          ),
        )}

        <Field label={t("Référence / note")} hint={t("Optionnel")}>
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("N° de transaction, remarque de caisse…")}
            rows={2}
          />
        </Field>
      </div>
    </Sheet>
  );
}

/** Turns a checkout failure into an actionable French message. */
function checkoutError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 503)
      return "Le paiement en ligne n’est pas configuré sur ce serveur.";
    if (error.status === 401)
      return "Session expirée : reconnectez-vous pour payer en ligne.";
    if (error.status === 403) {
      return "Réservation absente du serveur : un administrateur doit synchroniser les données avant un paiement en ligne.";
    }
    if (error.status === 404) return "Réservation introuvable sur le serveur.";
    return error.message;
  }
  if (error instanceof TypeError)
    return "Serveur injoignable : vérifiez la connexion puis réessayez.";
  if (error instanceof Error) return error.message;
  return "Le paiement en ligne a échoué.";
}
