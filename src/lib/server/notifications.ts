import "server-only";
import { randomUUID } from "node:crypto";
import { getDb } from "./mongo";

export interface Notification {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export async function notify(input: {
  tenantId: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
}) {
  try {
    const db = await getDb();
    await db.collection<{ _id: string; [key: string]: unknown }>("notifications").insertOne({
      _id: input.userId + ":" + randomUUID(),
      id: randomUUID(),
      tenantId: input.tenantId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? "",
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch {
    /* notifications are best-effort */
  }
}

export async function notifyMany(inputs: Array<Parameters<typeof notify>[0]>) {
  await Promise.allSettled(inputs.map((item) => notify(item)));
}
