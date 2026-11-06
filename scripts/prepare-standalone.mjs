import { access, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const publicWorker = path.join(root, "public", "sw.js");

/**
 * Replace the `__BUILD_ID__` placeholder so each deployment gets fresh caches.
 * Returns false when the file is absent or already stamped.
 */
async function stampWorker(workerPath, buildId) {
  try {
    await access(workerPath);
  } catch {
    return false;
  }

  const worker = await readFile(workerPath, "utf8");
  if (!worker.includes("__BUILD_ID__")) return false;

  await writeFile(workerPath, worker.replace("__BUILD_ID__", buildId));
  return true;
}

async function readBuildId() {
  return (await readFile(path.join(root, ".next", "BUILD_ID"), "utf8")).trim();
}

/**
 * Vercel snapshots `public/` while `next build` runs, before npm's `postbuild`
 * has a chance to touch it. Stamping the worker therefore has to happen in
 * `prebuild`, where no `.next/BUILD_ID` exists yet — the deployment identity
 * from the environment is used instead.
 */
if (process.argv.includes("--stamp-public")) {
  if (process.env.VERCEL) {
    const deploymentId =
      process.env.VERCEL_DEPLOYMENT_ID ||
      process.env.VERCEL_GIT_COMMIT_SHA ||
      Date.now().toString(36);

    if (await stampWorker(publicWorker, deploymentId)) {
      console.info(`[prepare-standalone] sw.js estampillé avant le build (${deploymentId.slice(0, 7)}).`);
    }
  }

  process.exit(0);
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
await stampWorker(path.join(standalone, "public", "sw.js"), await readBuildId());
await mkdir(path.join(standalone, ".next"), { recursive: true });
await cp(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), {
  recursive: true,
  force: true,
});

console.log("[prepare-standalone] public/ et .next/static/ copiés dans .next/standalone.");
