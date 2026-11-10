import { z } from "zod";
import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";
import { getDb } from "@/lib/server/mongo";
import {
  appOrigin,
  createCheckoutSession,
  isStripeEnabled,
} from "@/lib/server/payments/stripe";

const schema = z.object({ id: z.string().min(1).max(100) }).strict();

interface DepositRequest {
  _id: string;
  tenantId: string;
  userId: string;
  departureReference?: string;
  packageName?: string;
  depositAmount?: number;
  status: string;
}

/** Creates (or recreates) the Stripe Checkout session for an Omra deposit. */
export function POST(request: Request) {
  return portalRoute(["client"], async (user) => {
    if (!isStripeEnabled())
      throw new PortalError(
        "Le paiement en ligne n’est pas configuré sur ce serveur.",
        503,
      );

    const input = await portalInput(request, schema);
    const db = await getDb();
    const requests = db.collection<DepositRequest>(
      "umrah_registration_requests",
    );
    const record = await requests.findOne({
      _id: input.id,
      tenantId: user.tenantId,
      userId: user.id,
    });
    if (!record) throw new PortalError("Demande introuvable.", 404);
    if (record.status !== "pending_payment")
      throw new PortalError("Cette demande n’attend plus d’acompte.", 409);

    const amount = Math.max(1, Number(record.depositAmount) || 0);
    const session = await createCheckoutSession({
      tenantId: user.tenantId,
      umrahRequestId: input.id,
      amount,
      origin: appOrigin(request),
      returnPath: "/client/umrah",
      clientEmail: user.email,
      productName: `Acompte Omra — ${record.departureReference ?? record.packageName ?? ""}`.trim(),
    });

    await requests.updateOne(
      { _id: input.id, tenantId: user.tenantId },
      { $set: { depositSessionId: session.id, depositAmount: session.amount } },
    );

    return {
      url: session.url,
      sessionId: session.id,
      amount: session.amount,
      currency: session.currency,
    };
  });
}
