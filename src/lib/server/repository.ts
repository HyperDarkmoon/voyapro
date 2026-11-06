import { randomUUID } from "node:crypto";
import type { Sort, WithId } from "mongodb";
import { DB_VERSION } from "@/lib/config";
import { createSeedDatabase } from "@/lib/seed";
import type { Database } from "@/lib/types";
import {
  COLLECTION_NAMES,
  ID_PREFIX,
  type CollectionName,
} from "./collections";
import { getDb } from "./mongo";
import { DEFAULT_TENANT_ID } from "./tenant";

type MongoRecord = { _id: string; tenantId?: string } & Record<string, unknown>;
export type RecordWithId = Record<string, unknown> & { id: string };

const SORT: Record<CollectionName, Sort> = {
  clients: { createdAt: -1 },
  agencies: { createdAt: -1 },
  hotels: { createdAt: -1 },
  bookings: { createdAt: -1 },
  payments: { paidAt: -1 },
  invoices: { issuedAt: -1 },
  outbox: { at: -1 },
};

const LEGACY_INDEXES: Array<{ collection: CollectionName; name: string }> = [
  { collection: "clients", name: "uniq_client_email" },
  { collection: "bookings", name: "uniq_booking_reference" },
  { collection: "invoices", name: "uniq_invoice_number" },
];

let indexPromise: Promise<void> | undefined;

async function dropIndexIfExists(
  collection: CollectionName,
  name: string,
): Promise<void> {
  const db = await getDb();
  try {
    await db.collection(collection).dropIndex(name);
  } catch (error) {
    const code = (error as { code?: number }).code;
    // 26: namespace not found, 27: index not found — both are fine.
    if (code !== 26 && code !== 27) throw error;
  }
}

/**
 * Prepares the workspace: tags legacy documents with the default tenant,
 * replaces the global unique indexes with tenant-scoped ones, then creates the
 * remaining indexes. Runs once per process.
 */
export async function ensureIndexes(): Promise<void> {
  if (!indexPromise) {
    indexPromise = (async () => {
      const db = await getDb();

      await Promise.all(
        COLLECTION_NAMES.map((name) =>
          db
            .collection<MongoRecord>(name)
            .updateMany(
              { tenantId: { $exists: false } },
              { $set: { tenantId: DEFAULT_TENANT_ID } },
            ),
        ),
      );

      await Promise.all(
        LEGACY_INDEXES.map(({ collection, name }) =>
          dropIndexIfExists(collection, name),
        ),
      );

      await Promise.all([
        db
          .collection("clients")
          .createIndex(
            { tenantId: 1, email: 1 },
            { unique: true, name: "uniq_client_tenant_email" },
          ),
        db
          .collection("clients")
          .createIndex(
            { tenantId: 1, createdAt: -1 },
            { name: "client_tenant_created" },
          ),
        db
          .collection("agencies")
          .createIndex(
            { tenantId: 1, status: 1 },
            { name: "agency_tenant_status" },
          ),
        db
          .collection("hotels")
          .createIndex(
            { tenantId: 1, status: 1 },
            { name: "hotel_tenant_status" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, reference: 1 },
            { unique: true, name: "uniq_booking_tenant_reference" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, status: 1 },
            { name: "booking_tenant_status" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, clientId: 1 },
            { name: "booking_tenant_client" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, hotelId: 1 },
            { name: "booking_tenant_hotel" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, agencyId: 1 },
            { name: "booking_tenant_agency" },
          ),
        db
          .collection("bookings")
          .createIndex(
            { tenantId: 1, checkIn: 1 },
            { name: "booking_tenant_checkin" },
          ),
        db
          .collection("payments")
          .createIndex(
            { tenantId: 1, bookingId: 1 },
            { name: "payment_tenant_booking" },
          ),
        db
          .collection("invoices")
          .createIndex(
            { tenantId: 1, number: 1 },
            { unique: true, name: "uniq_invoice_tenant_number" },
          ),
        db
          .collection("invoices")
          .createIndex(
            { tenantId: 1, bookingId: 1 },
            { name: "invoice_tenant_booking" },
          ),
        db
          .collection("invoices")
          .createIndex(
            { tenantId: 1, clientId: 1 },
            { name: "invoice_tenant_client" },
          ),
        db
          .collection("outbox")
          .createIndex({ tenantId: 1, at: -1 }, { name: "outbox_tenant_at" }),
        db
          .collection("webhook_events")
          .createIndex({ at: -1 }, { name: "webhook_event_at" }),
      ]);
    })().catch((error: unknown) => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

function fromMongo(doc: WithId<MongoRecord>): RecordWithId {
  const record: Record<string, unknown> = { ...doc };
  const id = String(record._id);
  delete record._id;
  delete record.tenantId;
  return { ...record, id };
}

async function readCollection(
  tenantId: string,
  name: CollectionName,
): Promise<RecordWithId[]> {
  const db = await getDb();
  const docs = await db
    .collection<MongoRecord>(name)
    .find({ tenantId })
    .sort(SORT[name])
    .toArray();
  return docs.map(fromMongo);
}

export function databaseCounts(
  database: Database,
): Record<CollectionName, number> {
  return {
    clients: database.clients.length,
    agencies: database.agencies.length,
    hotels: database.hotels.length,
    bookings: database.bookings.length,
    payments: database.payments.length,
    invoices: database.invoices.length,
    outbox: database.outbox.length,
  };
}

async function readLegacyDatabase(tenantId: string): Promise<Database> {
  const [clients, agencies, hotels, bookings, payments, invoices, outbox] =
    await Promise.all([
      readCollection(tenantId, "clients"),
      readCollection(tenantId, "agencies"),
      readCollection(tenantId, "hotels"),
      readCollection(tenantId, "bookings"),
      readCollection(tenantId, "payments"),
      readCollection(tenantId, "invoices"),
      readCollection(tenantId, "outbox"),
    ]);

  return {
    version: DB_VERSION,
    clients,
    agencies,
    hotels,
    bookings,
    payments,
    invoices,
    outbox,
  } as unknown as Database;
}

/** One atomic Mongo document per workspace, including on standalone MongoDB.
 * Legacy collections are imported once and retained as a migration backup. */
interface WorkspaceDocument {
  _id: string;
  revision: number;
  database: Database;
}

export async function readWorkspace(
  tenantId: string,
): Promise<WorkspaceDocument> {
  await ensureIndexes();
  const db = await getDb();
  const workspaces = db.collection<WorkspaceDocument>("workspace_snapshots");
  const existing = await workspaces.findOne({ _id: tenantId });
  if (existing) return existing;
  const database = await readLegacyDatabase(tenantId);
  await workspaces.updateOne(
    { _id: tenantId },
    { $setOnInsert: { revision: 0, database } },
    { upsert: true },
  );
  return (await workspaces.findOne({ _id: tenantId }))!;
}

export async function readDatabase(tenantId: string): Promise<Database> {
  return (await readWorkspace(tenantId)).database;
}

export async function collectionCounts(
  tenantId: string,
): Promise<Record<CollectionName, number>> {
  return databaseCounts(await readDatabase(tenantId));
}

export async function compareAndSwapWorkspace(
  tenantId: string,
  revision: number,
  database: Database,
): Promise<boolean> {
  // Preserve the uniqueness guarantees previously enforced by collection indexes.
  for (const values of [
    database.clients.map((row) => row.email.trim().toLowerCase()),
    database.bookings.map((row) => row.reference),
    database.invoices.map((row) => row.number),
  ]) {
    if (new Set(values).size !== values.length)
      throw Object.assign(
        new Error("Conflit : une valeur unique existe déjà."),
        { code: 11000 },
      );
  }
  const db = await getDb();
  const result = await db
    .collection<WorkspaceDocument>("workspace_snapshots")
    .updateOne(
      { _id: tenantId, revision },
      { $set: { database }, $inc: { revision: 1 } },
    );
  return result.modifiedCount === 1;
}

export async function mutateWorkspace(
  tenantId: string,
  change: (database: Database) => Database,
): Promise<Database> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const snapshot = await readWorkspace(tenantId);
    const database = change(snapshot.database);
    if (await compareAndSwapWorkspace(tenantId, snapshot.revision, database))
      return database;
  }
  throw new Error("Espace occupé, réessayez la modification.");
}

export async function replaceDatabase(
  tenantId: string,
  database: Database,
): Promise<Record<CollectionName, number>> {
  return databaseCounts(await mutateWorkspace(tenantId, () => database));
}

export async function bootstrapDatabase(tenantId: string): Promise<Database> {
  if (process.env.AUTO_SEED !== "false") {
    await seedDatabaseIfEmpty(tenantId);
  } else {
    await ensureIndexes();
  }

  return readDatabase(tenantId);
}

export interface SeedResult {
  seeded: boolean;
  counts: Record<CollectionName, number>;
}

/**
 * Seeds the workspace with the demo dataset when every domain collection is
 * empty. Existing data is never overwritten. Called on server startup and by
 * `GET /api/bootstrap`.
 */
export async function seedDatabaseIfEmpty(
  tenantId: string,
): Promise<SeedResult> {
  await ensureIndexes();
  const before = await collectionCounts(tenantId);
  const isEmpty = Object.values(before).every((count) => count === 0);

  if (!isEmpty) {
    return { seeded: false, counts: before };
  }

  const seeded = await mutateWorkspace(tenantId, (database) =>
    Object.values(databaseCounts(database)).every((count) => count === 0)
      ? createSeedDatabase()
      : database,
  );
  const counts = databaseCounts(seeded);
  return { seeded: true, counts };
}

export async function seedDatabase(
  tenantId: string,
): Promise<Record<CollectionName, number>> {
  await ensureIndexes();
  return replaceDatabase(tenantId, createSeedDatabase());
}

export async function listRecords(
  tenantId: string,
  name: CollectionName,
): Promise<RecordWithId[]> {
  return (await readDatabase(tenantId))[name] as unknown as RecordWithId[];
}

export async function getRecord(
  tenantId: string,
  name: CollectionName,
  id: string,
): Promise<RecordWithId | null> {
  return (
    (await listRecords(tenantId, name)).find((row) => row.id === id) ?? null
  );
}

export async function insertRecord(
  tenantId: string,
  name: CollectionName,
  record: RecordWithId,
): Promise<RecordWithId> {
  await mutateWorkspace(tenantId, (database) => {
    const rows = database[name] as unknown as RecordWithId[];
    if (rows.some((row) => row.id === record.id))
      throw new Error("Identifiant déjà utilisé.");
    return { ...database, [name]: [record, ...rows] };
  });
  return record;
}

export async function putRecord(
  tenantId: string,
  name: CollectionName,
  record: RecordWithId,
): Promise<RecordWithId> {
  await mutateWorkspace(tenantId, (database) => ({
    ...database,
    [name]: [...database[name].filter((row) => row.id !== record.id), record],
  }));
  return record;
}

export async function deleteRecord(
  tenantId: string,
  name: CollectionName,
  id: string,
): Promise<boolean> {
  let deleted = false;
  await mutateWorkspace(tenantId, (database) => {
    deleted = database[name].some((row) => row.id === id);
    return {
      ...database,
      [name]: database[name].filter((row) => row.id !== id),
    };
  });
  return deleted;
}

export function generateId(name: CollectionName): string {
  return `${ID_PREFIX[name]}_${randomUUID()}`;
}
