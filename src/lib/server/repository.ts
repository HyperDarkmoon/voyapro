import { randomUUID } from "node:crypto";
import type { Sort, WithId } from "mongodb";
import { DB_VERSION } from "@/lib/config";
import { createSeedDatabase } from "@/lib/seed";
import type { Database } from "@/lib/types";
import { COLLECTION_NAMES, ID_PREFIX, type CollectionName } from "./collections";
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

async function dropIndexIfExists(collection: CollectionName, name: string): Promise<void> {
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
            .updateMany({ tenantId: { $exists: false } }, { $set: { tenantId: DEFAULT_TENANT_ID } }),
        ),
      );

      await Promise.all(LEGACY_INDEXES.map(({ collection, name }) => dropIndexIfExists(collection, name)));

      await Promise.all([
        db
          .collection("clients")
          .createIndex({ tenantId: 1, email: 1 }, { unique: true, name: "uniq_client_tenant_email" }),
        db.collection("clients").createIndex({ tenantId: 1, createdAt: -1 }, { name: "client_tenant_created" }),
        db.collection("agencies").createIndex({ tenantId: 1, status: 1 }, { name: "agency_tenant_status" }),
        db.collection("hotels").createIndex({ tenantId: 1, status: 1 }, { name: "hotel_tenant_status" }),
        db
          .collection("bookings")
          .createIndex({ tenantId: 1, reference: 1 }, { unique: true, name: "uniq_booking_tenant_reference" }),
        db.collection("bookings").createIndex({ tenantId: 1, status: 1 }, { name: "booking_tenant_status" }),
        db.collection("bookings").createIndex({ tenantId: 1, clientId: 1 }, { name: "booking_tenant_client" }),
        db.collection("bookings").createIndex({ tenantId: 1, hotelId: 1 }, { name: "booking_tenant_hotel" }),
        db.collection("bookings").createIndex({ tenantId: 1, agencyId: 1 }, { name: "booking_tenant_agency" }),
        db.collection("bookings").createIndex({ tenantId: 1, checkIn: 1 }, { name: "booking_tenant_checkin" }),
        db.collection("payments").createIndex({ tenantId: 1, bookingId: 1 }, { name: "payment_tenant_booking" }),
        db
          .collection("invoices")
          .createIndex({ tenantId: 1, number: 1 }, { unique: true, name: "uniq_invoice_tenant_number" }),
        db.collection("invoices").createIndex({ tenantId: 1, bookingId: 1 }, { name: "invoice_tenant_booking" }),
        db.collection("invoices").createIndex({ tenantId: 1, clientId: 1 }, { name: "invoice_tenant_client" }),
        db.collection("outbox").createIndex({ tenantId: 1, at: -1 }, { name: "outbox_tenant_at" }),
        db.collection("webhook_events").createIndex({ at: -1 }, { name: "webhook_event_at" }),
      ]);
    })().catch((error: unknown) => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

function toMongo(tenantId: string, record: RecordWithId): MongoRecord {
  const { id, ...rest } = record;
  return { _id: id, ...rest, tenantId };
}

function fromMongo(doc: WithId<MongoRecord>): RecordWithId {
  const record: Record<string, unknown> = { ...doc };
  const id = String(record._id);
  delete record._id;
  delete record.tenantId;
  return { ...record, id };
}

async function readCollection(tenantId: string, name: CollectionName): Promise<RecordWithId[]> {
  const db = await getDb();
  const docs = await db
    .collection<MongoRecord>(name)
    .find({ tenantId })
    .sort(SORT[name])
    .toArray();
  return docs.map(fromMongo);
}

export function databaseCounts(database: Database): Record<CollectionName, number> {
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

export async function collectionCounts(tenantId: string): Promise<Record<CollectionName, number>> {
  const db = await getDb();
  const entries = await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const count = await db.collection(name).countDocuments({ tenantId });
      return [name, count] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<CollectionName, number>;
}

export async function readDatabase(tenantId: string): Promise<Database> {
  const [clients, agencies, hotels, bookings, payments, invoices, outbox] = await Promise.all([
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

/**
 * Replace each collection with the provided snapshot. MongoDB standalone does
 * not support multi-document transactions, so each collection is updated with
 * an upsert + prune pass scoped to the caller's workspace.
 */
export async function replaceDatabase(
  tenantId: string,
  database: Database,
): Promise<Record<CollectionName, number>> {
  await ensureIndexes();
  const db = await getDb();

  await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const collection = db.collection<MongoRecord>(name);
      const docs = (database[name] as unknown as RecordWithId[]).map((record) =>
        toMongo(tenantId, record),
      );

      if (docs.length > 0) {
        await Promise.all(
          docs.map((doc) =>
            collection.replaceOne({ _id: doc._id, tenantId }, doc, { upsert: true }),
          ),
        );
      }

      const ids = docs.map((doc) => doc._id);
      await collection.deleteMany({ tenantId, _id: { $nin: ids } });
    }),
  );

  return collectionCounts(tenantId);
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
export async function seedDatabaseIfEmpty(tenantId: string): Promise<SeedResult> {
  await ensureIndexes();
  const before = await collectionCounts(tenantId);
  const isEmpty = Object.values(before).every((count) => count === 0);

  if (!isEmpty) {
    return { seeded: false, counts: before };
  }

  const counts = await replaceDatabase(tenantId, createSeedDatabase());
  return { seeded: true, counts };
}

export async function seedDatabase(tenantId: string): Promise<Record<CollectionName, number>> {
  await ensureIndexes();
  return replaceDatabase(tenantId, createSeedDatabase());
}

export async function listRecords(
  tenantId: string,
  name: CollectionName,
): Promise<RecordWithId[]> {
  await ensureIndexes();
  return readCollection(tenantId, name);
}

export async function getRecord(
  tenantId: string,
  name: CollectionName,
  id: string,
): Promise<RecordWithId | null> {
  await ensureIndexes();
  const db = await getDb();
  const doc = await db.collection<MongoRecord>(name).findOne({ _id: id, tenantId });
  return doc ? fromMongo(doc) : null;
}

export async function insertRecord(
  tenantId: string,
  name: CollectionName,
  record: RecordWithId,
): Promise<RecordWithId> {
  await ensureIndexes();
  const db = await getDb();
  await db.collection<MongoRecord>(name).insertOne(toMongo(tenantId, record));
  return record;
}

export async function putRecord(
  tenantId: string,
  name: CollectionName,
  record: RecordWithId,
): Promise<RecordWithId> {
  await ensureIndexes();
  const db = await getDb();
  await db
    .collection<MongoRecord>(name)
    .replaceOne({ _id: record.id, tenantId }, toMongo(tenantId, record), { upsert: true });
  return record;
}

export async function deleteRecord(
  tenantId: string,
  name: CollectionName,
  id: string,
): Promise<boolean> {
  await ensureIndexes();
  const db = await getDb();
  const result = await db.collection<MongoRecord>(name).deleteOne({ _id: id, tenantId });
  return result.deletedCount === 1;
}

export function generateId(name: CollectionName): string {
  return `${ID_PREFIX[name]}_${randomUUID()}`;
}
