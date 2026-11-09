import { z } from "zod";
import { deleteMessage, listMessages, sendMessage } from "@/lib/server/portal-chat";
import { CHAT_ROLES, portalInput, portalRoute } from "@/lib/server/portal-route";

type Context = { params: Promise<{ id: string }> };
export function GET(request: Request, context: Context) {
  return portalRoute(CHAT_ROLES, async user => listMessages(user, (await context.params).id, new URL(request.url).searchParams.get("before") ?? undefined));
}
const message = z.object({
  id: z.uuid(),
  body: z.string().trim().min(1).max(1000).refine(body => !/\b(?:\d[ -]?){9,}\b/.test(body), "Retirez les numéros personnels du message."),
}).strict();
export function POST(request: Request, context: Context) {
  return portalRoute(CHAT_ROLES, async user => {
    await sendMessage(user, (await context.params).id, await portalInput(request, message));
    return { ok: true };
  });
}
export function DELETE(request: Request, context: Context) {
  return portalRoute(["admin", "guide"], async user => {
    const { messageId } = await portalInput(request, z.object({ messageId: z.string().min(1).max(150) }).strict());
    await deleteMessage(user, (await context.params).id, messageId);
    return { ok: true };
  });
}
