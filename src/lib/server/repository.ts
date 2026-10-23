import { randomUUID } from "node:crypto";
import type { Sort, WithId } from "mongodb";
import { DB_VERSION } from "@/lib/config";
import { createSeedDatabase } from "@/lib/seed";
import type { Database } from "@/lib/types";
import { COLLECTION_NAMES, ID_PREFIX, type CollectionName } from "./collections";
import { getDb } from "./mongo";

type MongoRecord = { _id: string } & Record<string, unknown>;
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

let indexPromise: Promise<void> | undefined;

export async function ensureIndexes(): Promise<void> {
  if (!indexPromise) {
    indexPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection("clients").createIndex({ email: 1 }, { unique: true, name: "uniq_client_email" }),
        db.collection("agencies").createIndex({ status: 1 }, { name: "agency_status" }),
        db.collection("hotels").createIndex({ status: 1 }, { name: "hotel_status" }),
        db.collection("bookings").createIndex({ reference: 1 }, { unique: true, name: "uniq_booking_reference" }),
        db.collection("bookings").createIndex({ status: 1 }, { name: "booking_status" }),
        db.collection("bookings").createIndex({ clientId: 1 }, { name: "booking_client" }),
        db.collection("bookings").createIndex({ hotelId: 1 }, { name: "booking_hotel" }),
        db.collection("bookings").createIndex({ agencyId: 1 }, { name: "booking_agency" }),
        db.collection("bookings").createIndex({ checkIn: 1 }, { name: "booking_checkin" }),
        db.collection("payments").createIndex({ bookingId: 1 }, { name: "payment_booking" }),
        db.collection("invoices").createIndex({ number: 1 }, { unique: true, name: "uniq_invoice_number" }),
        db.collection("invoices").createIndex({ bookingId: 1 }, { name: "invoice_booking" }),
        db.collection("invoices").createIndex({ clientId: 1 }, { name: "invoice_client" }),
        db.collection("outbox").createIndex({ at: -1 }, { name: "outbox_at" }),
      ]);
    })().catch((error: unknown) => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

function toMongo(record: RecordWithId): MongoRecord {
  const { id, ...rest } = record;
  return { _id: id, ...rest };
}

function fromMongo(doc: WithId<MongoRecord>): RecordWithId {
  const { _id, ...rest } = doc;
  return { ...rest, id: String(_id) };
}

async function readCollection(name: CollectionName): Promise<RecordWithId[]> {
  const db = await getDb();
  const docs = await db.collection<MongoRecord>(name).find({}).sort(SORT[name]).toArray();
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

export async function collectionCounts(): Promise<Record<CollectionName, number>> {
  const db = await getDb();
  const entries = await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const count = await db.collection(name).countDocuments();
      return [name, count] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<CollectionName, number>;
}

export async function readDatabase(): Promise<Database> {
  const [clients, agencies, hotels, bookings, payments, invoices, outbox] = await Promise.all([
    readCollection("clients"),
    readCollection("agencies"),
    readCollection("hotels"),
    readCollection("bookings"),
    readCollection("payments"),
    readCollection("invoices"),
    readCollection("outbox"),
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
 * an upsert + prune pass. Suitable for the single-workspace demo; production
 * should use a replica set and a transactional sync strategy.
 */
export async function replaceDatabase(database: Database): Promise<Record<CollectionName, number>> {
  await ensureIndexes();
  const db = await getDb();

  await Promise.all(
    COLLECTION_NAMES.map(async (name) => {
      const collection = db.collection<MongoRecord>(name);
      const docs = (database[name] as unknown as RecordWithId[]).map(toMongo);

      if (docs.length > 0) {
        await Promise.all(
          docs.map((doc) => collection.replaceOne({ _id: doc._id }, doc, { upsert: true })),
        );
      }

      const ids = docs.map((doc) => doc._id);
      await collection.deleteMany(ids.length > 0 ? { _id: { $nin: ids } } : {});
    }),
  );

  return collectionCounts();
}

export async function bootstrapDatabase(): Promise<Database> {
  await ensureIndexes();
  const counts = await collectionCounts();
  const isEmpty = Object.values(counts).every((count) => count === 0);

  if (isEmpty && process.env.AUTO_SEED !== "false") {
    await replaceDatabase(createSeedDatabase());
  }

  return readDatabase();
}

export async function seedDatabase(): Promise<Record<CollectionName, number>> {
  await ensureIndexes();
  return replaceDatabase(createSeedDatabase());
}

export async function listRecords(name: CollectionName): Promise<RecordWithId[]> {
  await ensureIndexes();
  return readCollection(name);
}

export async function getRecord(name: CollectionName, id: string): Promise<RecordWithId | null> {
  await ensureIndexes();
  const db = await getDb();
  const doc = await db.collection<MongoRecord>(name).findOne({ _id: id });
  return doc ? fromMongo(doc) : null;
}

export async function insertRecord(name: CollectionName, record: RecordWithId): Promise<RecordWithId> {
  await ensureIndexes();
  const db = await getDb();
  await db.collection<MongoRecord>(name).insertOne(toMongo(record));
  return record;
}

export async function putRecord(name: CollectionName, record: RecordWithId): Promise<RecordWithId> {
  await ensureIndexes();
  const db = await getDb();
  await db
    .collection<MongoRecord>(name)
    .replaceOne({ _id: record.id }, toMongo(record), { upsert: true });
  return record;
}

export async function deleteRecord(name: CollectionName, id: string): Promise<boolean> {
  await ensureIndexes();
  const db = await getDb();
  const result = await db.collection<MongoRecord>(name).deleteOne({ _id: id });
  return result.deletedCount === 1;
}

export function generateId(name: CollectionName): string {
  return `${ID_PREFIX[name]}_${randomUUID()}`;
}
