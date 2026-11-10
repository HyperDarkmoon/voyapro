import { NextResponse } from "next/server";
import { WORKSPACE_ROLES } from "@/lib/access";
import { requireRole } from "@/lib/server/auth/guards";
import { errorMessage, jsonResponse } from "@/lib/server/http";
import {
  appOrigin,
  checkoutAppAmount,
  createCheckoutSession,
  isStripeEnabled,
  recordCheckoutSession,
  recordUmrahDeposit,
  retrieveCheckoutSession,
  stripeCurrency,
} from "@/lib/server/payments/stripe";
import { findAssignment } from "@/lib/server/portal-data";
import type { AuthRole, AuthUser } from "@/lib/auth";
import { getRecord } from "@/lib/server/repository";
import { getDb } from "@/lib/server/mongo";

export const dynamic = "force-dynamic";

interface BookingRecord {
  id: string;
  clientId?: string;
  status?: string;
  total?: number;
  paid?: number;
}

interface ClientRecord {
  id: string;
  email?: string;
}

function hasRole(user: AuthUser, role: AuthRole) {
  return user.role === role || (user.roles ?? []).includes(role);
}

async function canPayBooking(user: AuthUser, booking: BookingRecord) {
  if (!hasRole(user, "client")) return true;
  const assignment = await findAssignment(user.id, user.tenantId, "client");
  return booking.clientId === user.id || assignment?.targetId === (booking.clientId ?? "");
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Maps common Stripe rejections to an actionable French message. */
function checkoutFailure(error: unknown): string {
  const message = errorMessage(error);
  if (/invalid currency/i.test(message)) {
    return "Stripe refuse la devise configurée (STRIPE_CURRENCY). Ajoutez un compte bancaire dans cette devise sur Stripe, ou choisissez une devise prise en charge.";
  }
  if (/api key|authentication/i.test(message)) {
    return "La clé Stripe du serveur est invalide ou expirée (STRIPE_SECRET_KEY).";
  }
  return message;
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireRole([...WORKSPACE_ROLES, "client"]);
  if (!auth.ok) return auth.response;
  if (!isStripeEnabled()) {
    return jsonResponse(
      { error: "Le paiement en ligne n’est pas configuré sur ce serveur." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const input = (body ?? {}) as Record<string, unknown>;
  const bookingId =
    typeof input.bookingId === "string" ? input.bookingId.trim() : "";
  if (!bookingId) {
    return jsonResponse({ error: "bookingId est requis." }, { status: 400 });
  }

  try {
    const booking = (await getRecord(
      auth.user.tenantId,
      "bookings",
      bookingId,
    )) as BookingRecord | null;
    if (!booking || !await canPayBooking(auth.user, booking)) {
      return jsonResponse(
        { error: "Réservation introuvable." },
        { status: 404 },
      );
    }
    if (booking.status === "cancelled" || booking.status === "no_show") {
      return jsonResponse(
        { error: "Cette réservation ne peut plus être payée en ligne." },
        { status: 409 },
      );
    }

    const total = numberOrZero(booking.total);
    const paid = numberOrZero(booking.paid);
    const remaining = Math.round((total - paid) * 1_000) / 1_000;
    if (remaining <= 0) {
      return jsonResponse(
        { error: "Cette réservation est déjà soldée." },
        { status: 409 },
      );
    }

    const requested =
      input.amount === undefined ? remaining : Number(input.amount);
    if (!Number.isFinite(requested) || requested <= 0) {
      return jsonResponse(
        { error: "Saisissez un montant valide." },
        { status: 400 },
      );
    }
    if (requested > remaining) {
      return jsonResponse(
        { error: `Le montant dépasse le solde restant (${remaining}).` },
        { status: 400 },
      );
    }

    const client = booking.clientId
      ? ((await getRecord(
          auth.user.tenantId,
          "clients",
          booking.clientId,
        )) as ClientRecord | null)
      : null;

    const session = await createCheckoutSession({
      tenantId: auth.user.tenantId,
      bookingId,
      amount: requested,
      origin: appOrigin(request),
      returnPath: hasRole(auth.user, "client") ? "/client" : undefined,
      clientEmail: client?.email,
    });

    return jsonResponse({
      ok: true,
      sessionId: session.id,
      url: session.url,
      amount: session.amount,
      currency: session.currency,
    });
  } catch (error) {
    console.error("[api/payments/checkout]", error);
    return jsonResponse({ error: checkoutFailure(error) }, { status: 502 });
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireRole([...WORKSPACE_ROLES, "client"]);
  if (!auth.ok) return auth.response;

  if (!isStripeEnabled()) {
    return jsonResponse(
      { error: "Le paiement en ligne n’est pas configuré." },
      { status: 503 },
    );
  }

  const sessionId = new URL(request.url).searchParams.get("sessionId")?.trim();
  if (!sessionId) {
    return jsonResponse({ error: "sessionId est requis." }, { status: 400 });
  }

  try {
    const session = await retrieveCheckoutSession(sessionId);
    if (session.metadata?.tenantId !== auth.user.tenantId) {
      return jsonResponse(
        { error: "Session de paiement introuvable." },
        { status: 404 },
      );
    }

    const umrahRequestId = session.metadata?.umrahRequestId;
    if (umrahRequestId) {
      const request = await (await getDb())
        .collection<{ _id: string; userId: string }>(
          "umrah_registration_requests",
        )
        .findOne({
          _id: umrahRequestId,
          tenantId: auth.user.tenantId,
        });
      if (
        !request ||
        (hasRole(auth.user, "client") && request.userId !== auth.user.id)
      ) {
        return jsonResponse(
          { error: "Session de paiement introuvable." },
          { status: 404 },
        );
      }

      if (session.payment_status === "paid") {
        const recorded = await recordUmrahDeposit(session);
        if (!recorded.ok) {
          console.warn(
            "[api/payments/checkout:get] acompte non enregistré",
            recorded.reason,
          );
        }
      }

      const currency = (session.currency ?? stripeCurrency()).toLowerCase();
      return jsonResponse({
        sessionId: session.id,
        status: session.status,
        paymentStatus: session.payment_status,
        amount: checkoutAppAmount(session),
        currency,
        umrahRequestId,
        bookingId: null,
        url: session.url,
      });
    }

    if (hasRole(auth.user, "client")) {
      const bookingId = session.metadata?.bookingId ?? session.client_reference_id;
      const booking = bookingId ? await getRecord(auth.user.tenantId, "bookings", bookingId) as BookingRecord | null : null;
      if (!booking || !await canPayBooking(auth.user, booking))
        return jsonResponse({ error: "Session de paiement introuvable." }, { status: 404 });
    }

    // Record the payment even when the webhook is not wired (local `stripe
    // listen`, or a deployment without a public endpoint). Idempotent, so a
    // later webhook delivery is a no-op.
    if (session.payment_status === "paid") {
      const recorded = await recordCheckoutSession(
        session,
        `checkout_get_${session.id}`,
      );
      if (!recorded.ok) {
        console.warn(
          "[api/payments/checkout:get] paiement non enregistré",
          recorded.reason,
        );
      }
    }

    const currency = (session.currency ?? stripeCurrency()).toLowerCase();
    return jsonResponse({
      sessionId: session.id,
      status: session.status,
      paymentStatus: session.payment_status,
      amount: checkoutAppAmount(session),
      currency,
      bookingId:
        session.metadata?.bookingId ?? session.client_reference_id ?? null,
      url: session.url,
    });
  } catch (error) {
    console.error("[api/payments/checkout:get]", error);
    return jsonResponse({ error: checkoutFailure(error) }, { status: 502 });
  }
}
