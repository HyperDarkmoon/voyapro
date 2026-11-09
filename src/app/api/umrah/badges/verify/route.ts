import { z } from "zod";
import { badgePublicKey, verifyBadge } from "@/lib/server/portal-badges";
import { portalInput, portalRoute } from "@/lib/server/portal-route";

export function GET() {
  return portalRoute(["admin", "guide"], async () => ({ key: await badgePublicKey() }));
}

export function POST(request: Request) {
  return portalRoute(["admin", "guide"], async user => {
    const { token } = await portalInput(request, z.object({ token: z.string().trim().min(1).max(2000) }).strict());
    return verifyBadge(user, token);
  });
}
