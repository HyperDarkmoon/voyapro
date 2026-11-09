import { markRoomRead } from "@/lib/server/portal-chat";
import { CHAT_ROLES, portalRoute } from "@/lib/server/portal-route";

export function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  return portalRoute(CHAT_ROLES, async user => {
    await markRoomRead(user, (await context.params).id);
    return { ok: true };
  });
}
