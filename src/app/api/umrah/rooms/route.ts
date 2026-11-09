import { rooms } from "@/lib/server/portal-chat";
import { CHAT_ROLES, portalRoute } from "@/lib/server/portal-route";

export function GET() { return portalRoute(CHAT_ROLES, async user => ({ rooms: await rooms(user) })); }
