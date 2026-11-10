import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Payment } from "@/lib/types";
import { CURRENCY } from "@/lib/format";
import { mutateWorkspace } from "../repository";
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
  if (!key)
    throw new Error(
      "Stripe n’est pas configuré (STRIPE_SECRET_KEY manquante).",
    );
  return key;
}

export function minorUnitFactor(currency: string): number {
  const code = currency.toLowerCase();
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 1_000;
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 1;
  return 100;
}

/** Major units to the configured Stripe currency's smallest units. */
export function toMinorUnits(
  amount: number,
  currency = stripeCurrency(),
): number {
  return Math.round(amount * minorUnitFactor(currency));
}

export function fromMinorUnits(
  minor: number,
  currency = stripeCurrency(),
): number {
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
      ...(init.body
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : {}),
    },
    body: init.body,
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & StripeErrorBody)
    | null;
  if (!response.ok) {
    throw new Error(
      payload?.error?.message ?? `Stripe a répondu ${response.status}.`,
    );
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
    if (url.protocol !== "http:" && url.protocol !== "https:")
      throw new Error("invalid");
    return url.origin;
  } catch {
    throw new Error("APP_URL invalide : une URL http(s) est attendue.");
  }
}

export interface CreateCheckoutInput {
  returnPath?: string;
  tenantId: string;
  /** A booking balance payment. Omit for an Omra deposit. */
  bookingId?: string;
  /** An Omra deposit payment. Omit for a booking balance. */
  umrahRequestId?: string;
  amount: number;
  currency?: string;
  origin: string;
  clientEmail?: string;
  productName?: string;
}

export async function createCheckoutSession(
  input: CreateCheckoutInput,
): Promise<{ id: string; url: string; amount: number; currency: string }> {
  const currency = (input.currency ?? stripeCurrency()).toLowerCase();
  const reference = input.bookingId ?? input.umrahRequestId;
  if (!reference)
    throw new Error("Un identifiant de paiement est requis.");
  // Demo mapping: retain the requested TND ledger amount, while Stripe uses
  // its configured currency and precision. This is not an FX conversion.
  const amount = Math.round(input.amount * 1_000) / 1_000;
  const unitAmount = toMinorUnits(amount, currency);

  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set(
    "success_url",
    `${input.origin}${input.returnPath ?? "/finance"}?stripe=success&session_id={CHECKOUT_SESSION_ID}`,
  );
  params.set("cancel_url", `${input.origin}${input.returnPath ?? "/finance"}?stripe=cancel`);
  params.set("client_reference_id", reference);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", currency);
  params.set("line_items[0][price_data][unit_amount]", String(unitAmount));
  params.set(
    "line_items[0][price_data][product_data][name]",
    input.productName ?? "Solde de réservation VoyaPro",
  );
  params.set("metadata[tenantId]", input.tenantId);
  params.set("metadata[voyaproAmountTnd]", String(amount));
  params.set("metadata[voyaproCurrency]", CURRENCY);
  params.set("payment_intent_data[metadata][tenantId]", input.tenantId);
  if (input.bookingId) {
    params.set("metadata[bookingId]", input.bookingId);
    params.set("payment_intent_data[metadata][bookingId]", input.bookingId);
  }
  if (input.umrahRequestId) {
    params.set("metadata[umrahRequestId]", input.umrahRequestId);
    params.set("payment_intent_data[metadata][umrahRequestId]", input.umrahRequestId);
  }
  if (input.clientEmail) params.set("customer_email", input.clientEmail);

  const session = await stripeRequest<CheckoutSession>("/checkout/sessions", {
    method: "POST",
    body: params,
  });

  if (!session.url)
    throw new Error("Stripe n’a pas renvoyé d’URL de paiement.");
  return { id: session.id, url: session.url, amount, currency };
}

export async function retrieveCheckoutSession(
  sessionId: string,
): Promise<CheckoutSession> {
  return stripeRequest<CheckoutSession>(
    `/checkout/sessions/${encodeURIComponent(sessionId)}`,
  );
}

/** One source of truth for webhook and browser-return reconciliation. */
export function checkoutAppAmount(session: CheckoutSession): number {
  const currency = (session.currency ?? stripeCurrency()).toLowerCase();
  const original = session.metadata?.voyaproAmountTnd;
  // Older demo sessions predate the ledger metadata and use the same numeric
  // amount in the Stripe currency and the TND workspace.
  if (original === undefined)
    return fromMinorUnits(session.amount_total ?? 0, currency);
  const amount = Number(original);
  if (!Number.isFinite(amount) || amount <= 0 || toMinorUnits(amount, currency) !== session.amount_total)
    throw new Error("Stripe checkout amount does not match its ledger metadata.");
  return Math.round(amount * 1_000) / 1_000;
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
  const timestamp = parts
    .find((part) => part.trim().startsWith("t="))
    ?.trim()
    .slice(2);
  const signatures = parts
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || signatures.length === 0) return false;
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(now - timestampSeconds) > toleranceSeconds) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest();
  return signatures.some((signature) => {
    const actual = Buffer.from(signature, "hex");
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  });
}

function paymentIntentId(session: CheckoutSession): string | undefined {
  if (!session.payment_intent) return undefined;
  if (typeof session.payment_intent === "string") return session.payment_intent;
  return session.payment_intent.id;
}

export type RecordCheckoutResult =
  | { ok: true; duplicate: boolean; payment: Payment }
  | {
      ok: false;
      reason:
        | "missing_metadata"
        | "booking_not_found"
        | "not_paid";
    };

/**
 * Idempotently records a paid Checkout Session: appends a payment, updates the
 * booking balance (pending → confirmed when fully paid) and the linked invoice.
 */
export async function recordCheckoutSession(
  session: CheckoutSession,
  eventId: string,
): Promise<RecordCheckoutResult> {
  if (session.payment_status !== "paid")
    return { ok: false, reason: "not_paid" };
  const tenantId = session.metadata?.tenantId;
  const bookingId =
    session.metadata?.bookingId ?? session.client_reference_id ?? undefined;
  if (!tenantId || !bookingId) return { ok: false, reason: "missing_metadata" };

  const currency = (session.currency ?? stripeCurrency()).toLowerCase();
  const amount = checkoutAppAmount(session);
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

  let result: RecordCheckoutResult = { ok: false, reason: "booking_not_found" };
  await mutateWorkspace(tenantId, (database) => {
    const booking = database.bookings.find((row) => row.id === bookingId);
    if (!booking) {
      result = { ok: false, reason: "booking_not_found" };
      return database;
    }
    const existing = database.payments.find((row) => row.id === payment.id);
    if (existing) {
      result = { ok: true, duplicate: true, payment: existing };
      return database;
    }
    const paid = Math.min(
      booking.total,
      Math.round((booking.paid + amount) * 1000) / 1000,
    );
    result = { ok: true, duplicate: false, payment };
    return {
      ...database,
      payments: [
        ...database.payments,
        { ...payment, note: `${payment.note} · ${eventId}` },
      ],
      bookings: database.bookings.map((row) =>
        row.id !== bookingId
          ? row
          : {
              ...row,
              paid,
              status:
                row.status === "pending" && paid >= row.total
                  ? "confirmed"
                  : row.status,
            },
      ),
      invoices: database.invoices.map((row) =>
        row.bookingId !== bookingId || row.status === "cancelled"
          ? row
          : {
              ...row,
              paid: Math.min(row.total, row.paid + amount),
              status: row.paid + amount >= row.total ? "paid" : row.status,
            },
      ),
    };
  });
  return result;
}

interface UmrahDepositRecord {
  _id: string;
  tenantId: string;
  userId: string;
  departureReference?: string;
  packageName?: string;
  status: string;
  depositPaid?: number;
  depositPaidAt?: string;
}

export type RecordUmrahDepositResult =
  | {
      ok: true;
      duplicate: boolean;
      requestId: string;
      amount: number;
    }
  | {
      ok: false;
      reason: "missing_metadata" | "request_not_found" | "not_paid";
    };

/**
 * Records an Omra deposit paid through Checkout. Idempotent, so the browser
 * return path and a webhook delivery can both call it safely.
 */
export async function recordUmrahDeposit(
  session: CheckoutSession,
): Promise<RecordUmrahDepositResult> {
  if (session.payment_status !== "paid")
    return { ok: false, reason: "not_paid" };
  const tenantId = session.metadata?.tenantId;
  const requestId = session.metadata?.umrahRequestId;
  if (!tenantId || !requestId)
    return { ok: false, reason: "missing_metadata" };

  const amount = checkoutAppAmount(session);
  const db = await getDb();
  const requests = db.collection<UmrahDepositRecord>(
    "umrah_registration_requests",
  );
  const current = await requests.findOne({ _id: requestId, tenantId });
  if (!current) return { ok: false, reason: "request_not_found" };
  if (current.status !== "pending_payment" || current.depositPaidAt)
    return { ok: true, duplicate: true, requestId, amount };

  const updated = await requests.findOneAndUpdate(
    { _id: requestId, tenantId, status: "pending_payment" },
    {
      $set: {
        status: "pending",
        depositPaid: amount,
        depositPaidAt: new Date().toISOString(),
        depositSessionId: session.id,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated)
    return { ok: true, duplicate: true, requestId, amount };

  try {
    const admins = await db
      .collection<{ _id: string }>("users")
      .find({ tenantId, role: { $in: ["admin", "operations"] } })
      .toArray();
    const { notify } = await import("../notifications");
    await Promise.allSettled(
      admins.map((admin) =>
        notify({
          tenantId,
          userId: admin._id,
          type: "umrah_request",
          title: "Demande Omra à valider",
          body: `${current.departureReference ?? ""} · ${current.packageName ?? ""} — acompte payé`,
          link: "/settings/portals",
        }),
      ),
    );
  } catch {
    /* notifications are best-effort */
  }

  return { ok: true, duplicate: false, requestId, amount };
}
