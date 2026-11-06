import { MongoClient } from "mongodb";

/**
 * Local development defaults match the Docker Compose stack. Override them
 * with MONGODB_URI / MONGODB_DB in `.env` or the deployment environment.
 */
const DEFAULT_URI = "mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin";
const DEFAULT_DB = "voyapro";

export const MONGODB_URI = process.env.MONGODB_URI ?? DEFAULT_URI;
export const MONGODB_DB = process.env.MONGODB_DB ?? DEFAULT_DB;

const globalForMongo = globalThis as typeof globalThis & {
  __voyaproMongoClient?: Promise<MongoClient>;
};

export function getMongoClient(): Promise<MongoClient> {
  if (!globalForMongo.__voyaproMongoClient) {
    const client = new MongoClient(MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 5_000,
    });
    globalForMongo.__voyaproMongoClient = client.connect().catch((error: unknown) => {
      // Let the next request retry instead of caching a rejected promise.
      globalForMongo.__voyaproMongoClient = undefined;
      throw error;
    });
  }
  return globalForMongo.__voyaproMongoClient;
}

export async function getDb() {
  const client = await getMongoClient();
  return client.db(MONGODB_DB);
}

export async function pingDatabase(): Promise<void> {
  const db = await getDb();
  await db.command({ ping: 1 });
}
