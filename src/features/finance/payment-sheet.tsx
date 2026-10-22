"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Button, Field, Input, Money, Sheet, Textarea, cn, useToast } from "@/components/ui";
import { PAYMENT_METHODS } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { recordPayment, useDatabase } from "@/lib/store";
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
  const db = useDatabase();
  const booking = db.bookings.find((item) => item.id === bookingId);

  if (!open || !booking) return null;

  // Remounting the form on each opening resets its fields without an effect.
  return <PaymentForm key={`${booking.id}-${booking.paid}`} booking={booking} onClose={onClose} />;
}

function PaymentForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast();
  const remaining = Math.max(0, booking.total - booking.paid);
  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [note, setNote] = useState("");

  const parsed = Number(amount.replace(",", "."));
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed <= remaining;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Encaisser un paiement"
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
          Encaisser {valid ? formatMoney(parsed) : ""}
        </Button>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="rounded-2xl bg-canvas p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] text-muted">Total séjour</span>
            <Money value={booking.total} className="text-[13px] font-semibold text-ink" />
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[11.5px] text-muted">Déjà encaissé</span>
            <Money value={booking.paid} className="text-[13px] font-medium text-ink-soft" />
          </div>
          <div className="my-2 h-px bg-line" />
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-ink">Reste à payer</span>
            <Money value={remaining} className="text-[15px] font-semibold text-brand-700" />
          </div>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setAmount(String(remaining))}
            className={cn(
              "h-8 rounded-lg px-2.5 text-[11px] font-semibold ring-1 transition",
              Number(amount) === remaining ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-ink-soft ring-line",
            )}
          >
            Solde total
          </button>
          <button
            type="button"
            onClick={() => setAmount(String(Math.min(remaining, Math.round(booking.total * 0.3))))}
            className="h-8 rounded-lg bg-white px-2.5 text-[11px] font-semibold text-ink-soft ring-1 ring-line transition hover:bg-canvas"
          >
            Acompte 30 %
          </button>
        </div>

        <Field label="Montant" hint="TND" required>
          <div className="relative">
            <Input
              type="number"
              min={1}
              max={remaining}
              step="1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="pr-14 text-[18px] font-semibold"
            />
            <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-[11px] font-semibold text-muted">TND</span>
          </div>
          {!valid && amount !== "" && (
            <p className="text-[11px] font-medium text-red-600">
              Le montant doit être compris entre 1 et {formatMoney(remaining)}.
            </p>
          )}
        </Field>

        <Field label="Moyen de paiement">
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
                {PAYMENT_METHODS[key].label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Référence / note" hint="Optionnel">
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="N° de transaction, remarque de caisse…"
            rows={2}
          />
        </Field>
      </div>
    </Sheet>
  );
}
