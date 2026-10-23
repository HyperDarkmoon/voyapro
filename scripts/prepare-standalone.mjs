import { access, cp, mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");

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
await mkdir(path.join(standalone, ".next"), { recursive: true });
await cp(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), {
  recursive: true,
  force: true,
});

console.log("[prepare-standalone] public/ et .next/static/ copiés dans .next/standalone.");
