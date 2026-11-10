import { portalRoute, portalInput } from "@/lib/server/portal-route";
import { getDb } from "@/lib/server/mongo";
import { z } from "zod";

const patchSchema = z.object({ id: z.string().min(1).max(100) }).strict();

export function GET() {
  return portalRoute(["admin", "operations", "guide", "client", "pilgrim", "partnerships", "finance"], async (user) => {
    const db = await getDb();
    const rows = await db.collection<{ _id: string; [key: string]: unknown }>("notifications")
      .find({ tenantId: user.tenantId, userId: user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    return {
      notifications: rows.map((row) => {
        const id = String(row._id);
        const rest = Object.fromEntries(Object.entries(row).filter(([key]) => key !== "_id" && key !== "tenantId"));
        return { ...rest, id };
      }),
      unread: rows.filter((row) => !row.read).length,
    };
  });
}

export function PATCH(request: Request) {
  return portalRoute(["admin", "operations", "guide", "client", "pilgrim", "partnerships", "finance"], async (user) => {
    const input = await portalInput(request, patchSchema);
    const db = await getDb();
    await db.collection<{ _id: string; [key: string]: unknown }>("notifications").updateOne(
      { _id: input.id, tenantId: user.tenantId, userId: user.id },
      { $set: { read: true } },
    );
    return { ok: true };
  });
}
