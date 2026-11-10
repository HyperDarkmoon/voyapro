import "server-only";
import type { AuthUser } from "@/lib/auth";
import type { ChatMessage, RoomSummary } from "@/lib/portals";
import { getDb } from "./mongo";
import { portalContext, PortalError, findAssignment, withoutInternal, accountRoles, listDossiers, isDossierActive } from "./portal-data";
import { getUserById, listWorkspaceUsers } from "./auth/users";

async function chatCollections() {
  const db = await getDb();
  return {
    messages: db.collection<ChatMessage & { _id: string; tenantId: string; roomId: string }>("umrah_messages"),
    reads: db.collection<{ _id: string; tenantId: string; seenAt: string }>("umrah_chat_reads"),
    limits: db.collection<{ _id: string; count: number; expiresAt: Date }>("umrah_chat_limits"),
  };
}

export async function rooms(user: AuthUser): Promise<RoomSummary[]> {
  const pilgrimage = await findAssignment(user.id, user.tenantId, "pilgrim");
  const isPilgrim = accountRoles(user).has("pilgrim") || !!pilgrimage;
  const ctx = await portalContext(user, isPilgrim ? "pilgrim" : user.role);
  const departures = ctx.visibleDepartures;
  if (!departures.length) return [];
  const dossiers = new Map((await listDossiers(user.tenantId)).map(row => [row.id, row]));
  const users = await listWorkspaceUsers(user.tenantId);
  if (isPilgrim && !ctx.assignment) return [];
  const members = await ctx.assignments.find({ tenantId: user.tenantId, kind: "pilgrim", departureId: { $in: departures.map(row => row.id) } }).toArray();
  const visible: Omit<RoomSummary, "unread">[] = [];
  const seen = new Set<string>();
  for (const departure of departures) {
    if (!seen.has(departure.id)) {
      visible.push({ id: departure.id, departureId: departure.id, kind: "group", label: departure.reference });
      seen.add(departure.id);
    }
    for (const member of members) {
      if (member.departureId !== departure.id || !isDossierActive(dossiers.get(member.targetId)) ||
          (isPilgrim && member.userId !== user.id)) continue;
      const account = users.find(row => row.id === member.userId && accountRoles(row).has("pilgrim"));
      if (!account) continue;
      const roomId = departure.id + "." + member.userId;
      if (seen.has(roomId)) continue;
      visible.push({ id: roomId, departureId: departure.id, kind: "direct", label: isPilgrim ? "Mon accompagnateur" : account.name });
      seen.add(roomId);
    }
  }
  const { messages, reads } = await chatCollections();
  return Promise.all(visible.map(async room => {
    const read = await reads.findOne({ _id: user.id + ":" + room.id, tenantId: user.tenantId });
    const [unreadCount, last] = await Promise.all([
      messages.countDocuments({ roomId: room.id, tenantId: user.tenantId, authorId: { $ne: user.id }, createdAt: { $gt: read?.seenAt ?? "" }, deleted: { $ne: true } }),
      messages.findOne(
        { roomId: room.id, tenantId: user.tenantId, deleted: { $ne: true } },
        { sort: { createdAt: -1, id: -1 }, projection: { _id: 0, body: 1, createdAt: 1, authorName: 1 } },
      ),
    ]);
    return {
      ...room,
      unread: unreadCount > 0,
      unreadCount,
      lastMessage: last?.body,
      lastAt: last?.createdAt,
      lastAuthor: last?.authorName,
    };
  }));
}

export async function roomAccess(user: AuthUser, roomId: string, write = false) {
  const pilgrimage = await findAssignment(user.id, user.tenantId, "pilgrim");
  const isPilgrim = accountRoles(user).has("pilgrim") || !!pilgrimage;
  const ctx = await portalContext(user, isPilgrim ? "pilgrim" : user.role);
  const [departureId, pilgrimId, extra] = roomId.split(".");
  const departure = ctx.visibleDepartures.find(row => row.id === departureId);
  if (!departure || extra !== undefined || (write && ["cancelled", "completed"].includes(departure.status)))
    throw new PortalError("Salon inaccessible.", 403);
  if (isPilgrim && (pilgrimId !== undefined && pilgrimId !== user.id))
    throw new PortalError("Salon inaccessible.", 403);
  const memberId = pilgrimId ?? (isPilgrim ? user.id : undefined);
  if (memberId !== undefined) {
    const member = await findAssignment(memberId, user.tenantId, "pilgrim");
    const account = await getUserById(memberId);
    const dossiers = new Map((await listDossiers(user.tenantId)).map(row => [row.id, row]));
    if (!member || member.departureId !== departureId || !account || account.tenantId !== user.tenantId ||
        !accountRoles(account).has("pilgrim") || !isDossierActive(dossiers.get(member.targetId)))
      throw new PortalError("Salon inaccessible.", 403);
  }
  return chatCollections();
}

export async function listMessages(user: AuthUser, roomId: string, before?: string) {
  const { messages } = await roomAccess(user, roomId);
  await messages.createIndex({ tenantId: 1, roomId: 1, createdAt: -1, id: -1 });
  let older = {};
  if (before) {
    const anchor = await messages.findOne({ id: before, tenantId: user.tenantId, roomId });
    if (!anchor) throw new PortalError("Curseur inconnu.");
    older = { $or: [{ createdAt: { $lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { $lt: anchor.id } }] };
  }
  const rows = await messages.find({ tenantId: user.tenantId, roomId, ...older }).sort({ createdAt: -1, id: -1 }).limit(51).toArray();
  return { messages: rows.slice(0, 50).reverse().map(row => withoutInternal(row, "_id", "tenantId", "roomId")), more: rows.length > 50 };
}

export async function sendMessage(user: AuthUser, roomId: string, input: { id: string; body: string }) {
  const { messages, limits } = await roomAccess(user, roomId, true);
  const key = user.id + ":" + input.id;
  const match = { _id: key, tenantId: user.tenantId, roomId };
  if (await messages.findOne(match)) return;
  const now = Date.now();
  const bucket = Math.floor(now / 300000);
  await limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const rate = await limits.findOneAndUpdate({ _id: user.id + ":" + roomId + ":" + bucket }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * 300000) } }, { upsert: true, returnDocument: "after" });
  if ((rate?.count ?? 0) > 30) throw new PortalError("Limite de messages atteinte. Réessayez dans quelques minutes.", 429);
  await messages.updateOne(match, { $setOnInsert: { ...match, id: key, authorId: user.id, authorName: user.name, body: input.body, createdAt: new Date(now).toISOString() } }, { upsert: true });
}

export async function markRoomRead(user: AuthUser, roomId: string) {
  const { reads } = await roomAccess(user, roomId);
  await reads.updateOne({ _id: user.id + ":" + roomId, tenantId: user.tenantId }, { $max: { seenAt: new Date().toISOString() }, $setOnInsert: { tenantId: user.tenantId } }, { upsert: true });
}

export async function deleteMessage(user: AuthUser, roomId: string, messageId: string) {
  const { messages } = await roomAccess(user, roomId);
  await messages.updateOne({ tenantId: user.tenantId, roomId, id: messageId }, { $set: { body: "", deleted: true } });
}
