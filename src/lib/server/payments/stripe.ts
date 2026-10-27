import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Payment } from "@/lib/types";
import { getDb } from "../mongo";

/**
 * Minimal Stripe integration using the REST API (no SDK dependency).
 *
 * Only Checkout Sessions and their webhooks are used: card data never touches
 * this server, and the payment is recorded once Stripe confirms it.
 */

const STRIPE_API = "https://api.stripe.com/v1";
const REQUEST_TIMEOUT_MS = 10_000;

const THREE_DECIMAL_CURRENCIES = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

export function isStripeEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function stripeCurrency(): string {
  return (process.env.STRIPE_CURRENCY?.trim() || "tnd").toLowerCase();
}

function secretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe n’est pas configuré (STRIPE_SECRET_KEY manquante).");
  return key;
}

export function minorUnitFactor(currency: string): number {
  const code = currency.toLowerCase();
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 1_000;
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 1;
  return 100;
}

/** App amounts are whole major units (TND dinars, EUR...). */
export function toMinorUnits(amount: number, currency = stripeCurrency()): number {
  return Math.round(amount) * minorUnitFactor(currency);
}

export function fromMinorUnits(minor: number, currency = stripeCurrency()): number {
  return Math.round((minor / minorUnitFactor(currency)) * 1_000) / 1_000;
}

interface StripeErrorBody {
  error?: { message?: string; type?: string; code?: string };
}

async function stripeRequest<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: URLSearchParams } = { method: "GET" },
): Promise<T> {
  const response = await fetch(`${STRIPE_API}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      ...(init.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: init.body,
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const payload = (await response.json().catch(() => null)) as (T & StripeErrorBody) | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `Stripe a répondu ${response.status}.`);
  }
  if (!payload) throw new Error("Réponse Stripe illisible.");
  return payload;
}

export interface CheckoutSession {
  id: string;
  url: string | null;
  status: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  payment_intent?: string | { id?: string } | null;
  metadata?: Record<string, string> | null;
  client_reference_id?: string | null;
}

export function appOrigin(request: Request): string {
  const configured = process.env.APP_URL?.trim();
  const candidate = configured || new URL(request.url).origin;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("invalid");
    return url.origin;
  } catch {
    throw new Error("APP_URL invalide : une URL http(s) est attendue.");
  }
}

export interface CreateCheckoutInput {
  tenantId: string;
  bookingId: string;
  amount: number;
  currency?: string;
  origin: string;
  clientEmail?: string;
}

export async function createCheckoutSession(
  input: CreateCheckoutInput,
): Promise<{ id: string; url: string; amount: number; currency: string }> {
  const currency = (input.currency ?? stripeCurrency()).toLowerCase();
  const amount = Math.round(input.amount);
  const unitAmount = toMinorUnits(amount, currency);

  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", `${input.origin}/finance?stripe=success&session_id={CHECKOUT_SESSION_ID}`);
  params.set("cancel_url", `${input.origin}/finance?stripe=cancel`);
  params.set("client_reference_id", input.bookingId);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", currency);
  params.set("line_items[0][price_data][unit_amount]", String(unitAmount));
  params.set("line_items[0][price_data][product_data][name]", "Solde de réservation VoyaPro");
  params.set("metadata[tenantId]", input.tenantId);
  params.set("metadata[bookingId]", input.bookingId);
  params.set("payment_intent_data[metadata][tenantId]", input.tenantId);
  params.set("payment_intent_data[metadata][bookingId]", input.bookingId);
  if (input.clientEmail) params.set("customer_email", input.clientEmail);

  const session = await stripeRequest<CheckoutSession>("/checkout/sessions", {
    method: "POST",
    body: params,
  });

  if (!session.url) throw new Error("Stripe n’a pas renvoyé d’URL de paiement.");
  return { id: session.id, url: session.url, amount, currency };
}

export async function retrieveCheckoutSession(sessionId: string): Promise<CheckoutSession> {
  return stripeRequest<CheckoutSession>(`/checkout/sessions/${encodeURIComponent(sessionId)}`);
}

/**
 * Verifies the `Stripe-Signature` header (t=...,v1=...) with an HMAC-SHA256.
 * Rejects signatures older than `toleranceSeconds` to limit replays.
 */
export function verifyStripeSignature(
  payload: string,
  signatureHeader: string | null,
  secret: string,
  toleranceSeconds = 300,
  now = Math.floor(Date.now() / 1_000),
): boolean {
  if (!signatureHeader) return false;

  const parts = signatureHeader.split(",");
  const timestamp = parts.find((part) => part.trim().startsWith("t="))?.trim().slice(2);
  const signatures = parts
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || signatures.length === 0) return false;
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(now - timestampSeconds) > toleranceSeconds) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest();
  return signatures.some((signature) => {
    const actual = Buffer.from(signature, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}

interface BookingDocument {
  _id: string;
  tenantId: string;
  total?: number;
  paid?: number;
  status?: string;
}

interface InvoiceDocument {
  _id: string;
  bookingId?: string;
  tenantId?: string;
  total?: number;
  paid?: number;
  status?: string;
}

interface PaymentDocument {
  _id: string;
  tenantId: string;
  [key: string]: unknown;
}

interface WebhookEventDocument {
  _id: string;
  type?: string;
  at?: string;
}

function paymentIntentId(session: CheckoutSession): string | undefined {
  if (!session.payment_intent) return undefined;
  if (typeof session.payment_intent === "string") return session.payment_intent;
  return session.payment_intent.id;
}

export type RecordCheckoutResult =
  | { ok: true; duplicate: boolean; payment: Payment }
  | { ok: false; reason: "missing_metadata" | "booking_not_found" | "not_paid" };

/**
 * Idempotently records a paid Checkout Session: appends a payment, updates the
 * booking balance (pending → confirmed when fully paid) and the linked invoice.
 */
export async function recordCheckoutSession(
  session: CheckoutSession,
  eventId: string,
): Promise<RecordCheckoutResult> {
  if (session.payment_status !== "paid") return { ok: false, reason: "not_paid" };

  const tenantId = session.metadata?.tenantId;
  const bookingId = session.metadata?.bookingId ?? session.client_reference_id ?? undefined;
  if (!tenantId || !bookingId) return { ok: false, reason: "missing_metadata" };

  const db = await getDb();
  const bookings = db.collection<BookingDocument>("bookings");
  const booking = await bookings.findOne({ _id: bookingId, tenantId });
  if (!booking) return { ok: false, reason: "booking_not_found" };

  const currency = (session.currency ?? stripeCurrency()).toLowerCase();
  const amount = fromMinorUnits(session.amount_total ?? 0, currency);
  const intentId = paymentIntentId(session);
  const payment: Payment = {
    id: `p_stripe_${session.id}`,
    reference: `STRIPE-${session.id.slice(-8).toUpperCase()}`,
    bookingId,
    amount,
    method: "card",
    status: "paid",
    paidAt: new Date().toISOString(),
    note: `Paiement en ligne Stripe (${currency.toUpperCase()})`,
    gateway: "stripe",
    gatewaySessionId: session.id,
    ...(intentId ? { gatewayPaymentIntentId: intentId } : {}),
  };

  const payments = db.collection<PaymentDocument>("payments");
  const existing = await payments.findOne({ _id: payment.id, tenantId });
  if (existing) {
    return { ok: true, duplicate: true, payment };
  }

  const { id: paymentId, ...paymentFields } = payment;
  try {
    await payments.insertOne({ _id: paymentId, tenantId, ...paymentFields });
  } catch (error) {
    // A webhook and the return confirmation can race on the same session id.
    if ((error as { code?: number }).code === 11000) {
      return { ok: true, duplicate: true, payment };
    }
    throw error;
  }

  const total = typeof booking.total === "number" ? booking.total : 0;
  const paid = Math.min(total, Math.round(((booking.paid ?? 0) + amount) * 1_000) / 1_000);
  const status =
    booking.status === "pending" && total > 0 && paid >= total ? "confirmed" : booking.status;

  await bookings.updateOne({ _id: bookingId, tenantId }, { $set: { paid, status } });

  const invoices = db.collection<InvoiceDocument>("invoices");
  const invoice = await invoices.findOne({ bookingId, tenantId, status: { $ne: "cancelled" } });
  if (invoice && typeof invoice.total === "number") {
    const invoicePaid = Math.min(invoice.total, (invoice.paid ?? 0) + amount);
    const invoiceStatus =
      invoice.status === "draft" || invoice.status === "overdue"
        ? invoice.status
        : invoicePaid >= invoice.total
          ? "paid"
          : "sent";
    await invoices.updateOne(
      { _id: invoice._id, tenantId },
      { $set: { paid: invoicePaid, status: invoiceStatus } },
    );
  }

  await db
    .collection<WebhookEventDocument>("webhook_events")
    .updateOne(
      { _id: eventId },
      { $setOnInsert: { type: "checkout.session.completed", at: new Date().toISOString() } },
      { upsert: true },
    );

  return { ok: true, duplicate: false, payment };
}
