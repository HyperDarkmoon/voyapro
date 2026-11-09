import { getBadge } from "@/lib/server/portal-badges";
import { portalRoute, CHAT_ROLES } from "@/lib/server/portal-route";
import { PortalError } from "@/lib/server/portal-data";

export function GET(request: Request) {
  return portalRoute(CHAT_ROLES, async user => {
    const id = new URL(request.url).searchParams.get("pilgrimId") ?? user.id;
    if (id.length > 100) throw new PortalError("Identifiant invalide.");
    return { badge: await getBadge(user, id) };
  });
}
