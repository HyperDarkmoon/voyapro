import { NextResponse } from "next/server";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import {
  recordCheckoutSession,
  recordUmrahDeposit,
  verifyStripeSignature,
  type CheckoutSession,
} from "@/lib/server/payments/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface StripeEvent {
  id?: string;
  type?: string;
  data?: { object?: CheckoutSession };
}

/** Session events that mean "the customer has paid". */
const PAID_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);

/**
 * Stripe webhook receiver.
 *
 * The raw request body is required for the HMAC check, so it is read as text
 * before any JSON parsing. A bad signature is always a 400: Stripe will not
 * retry it. A processing failure is a 500 so Stripe retries with backoff.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("[webhooks/stripe] STRIPE_WEBHOOK_SECRET is not configured.");
    return jsonResponse({ error: "Webhook Stripe non configuré." }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!verifyStripeSignature(payload, signature, secret)) {
    return jsonResponse({ error: "Signature Stripe invalide." }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return jsonResponse({ error: "Charge utile JSON invalide." }, { status: 400 });
  }

  if (!event.id || !event.type) {
    return jsonResponse({ error: "Événement Stripe incomplet." }, { status: 400 });
  }

  if (!PAID_EVENTS.has(event.type)) {
    return jsonResponse({ received: true, ignored: true, type: event.type });
  }

  const session = event.data?.object;
  if (!session?.id) {
    return jsonResponse({ error: "Session Checkout absente de l’événement." }, { status: 400 });
  }

  // Async payment methods complete later; the completed event can be unpaid.
  if (session.payment_status !== "paid") {
    return jsonResponse({ received: true, pending: true, type: event.type });
  }

  try {
    if (session.metadata?.umrahRequestId) {
      const deposit = await recordUmrahDeposit(session);
      if (!deposit.ok) {
        console.warn(
          `[webhooks/stripe] ${event.id} acompte non enregistré : ${deposit.reason}`,
        );
        return jsonResponse({
          received: true,
          recorded: false,
          reason: deposit.reason,
        });
      }
      return jsonResponse({
        received: true,
        recorded: true,
        duplicate: deposit.duplicate,
        umrahRequestId: deposit.requestId,
      });
    }

    const result = await recordCheckoutSession(session, event.id);
    if (!result.ok) {
      console.warn(`[webhooks/stripe] ${event.id} non enregistré : ${result.reason}`);
      return jsonResponse({ received: true, recorded: false, reason: result.reason });
    }
    return jsonResponse({
      received: true,
      recorded: true,
      duplicate: result.duplicate,
      paymentId: result.payment.id,
    });
  } catch (error) {
    console.error("[webhooks/stripe]", error);
    return jsonResponse({ error: errorMessage(error) }, { status: 500 });
  }
}
