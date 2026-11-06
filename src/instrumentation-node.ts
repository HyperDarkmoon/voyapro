import { seedDatabaseIfEmpty } from "./lib/server/repository";
import { DEFAULT_TENANT_ID } from "./lib/server/tenant";

export async function registerNodeInstrumentation(): Promise<void> {
  if (process.env.AUTO_SEED === "false") {
    console.info("[seed] AUTO_SEED=false: startup seed disabled.");
    return;
  }

  try {
    const { seeded, counts } = await seedDatabaseIfEmpty(DEFAULT_TENANT_ID);
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

    if (seeded) {
      console.info(`[seed] Empty MongoDB seeded with the demo dataset (${total} records).`);
    } else {
      console.info(`[seed] MongoDB already populated (${total} records): seed skipped.`);
    }
  } catch (error) {
    // App-only mode must still boot when MongoDB is unreachable.
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[seed] Startup seed skipped: ${message}`);
  }
}
