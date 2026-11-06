import { access, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");

/** Replace the `__BUILD_ID__` placeholder so each deployment gets fresh caches. */
async function stampWorker(workerPath) {
  const buildId = (await readFile(path.join(root, ".next", "BUILD_ID"), "utf8")).trim();
  const worker = await readFile(workerPath, "utf8");
  await writeFile(workerPath, worker.replace("__BUILD_ID__", buildId));
}

/**
 * Vercel serves `public/` as-is and never runs the standalone server, so the
 * worker must be stamped in place before the deployment is snapshotted.
 */
if (process.env.VERCEL) {
  await stampWorker(path.join(root, "public", "sw.js"));
}

try {
  await access(standalone);
} catch {
  console.warn("[prepare-standalone] .next/standalone introuvable — build ignoré.");
  process.exit(0);
}

await cp(path.join(root, "public"), path.join(standalone, "public"), {
  recursive: true,
  force: true,
});
await stampWorker(path.join(standalone, "public", "sw.js"));
await mkdir(path.join(standalone, ".next"), { recursive: true });
await cp(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), {
  recursive: true,
  force: true,
});

console.log("[prepare-standalone] public/ et .next/static/ copiés dans .next/standalone.");
