/* eslint-disable @typescript-eslint/no-require-imports -- This test installs a CommonJS TypeScript transpile hook. */
/* Regression checks for real outbox acknowledgements, concurrent edits and the
 * service-worker fallback. No browser, database or API keys required. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(code, filename);
};

const { mergeDatabases } = require("../src/lib/sync-merge.ts");
const { offlineCityTimes } = require("../src/lib/prayer-offline.ts");
const empty = () => ({
  version: 1,
  clients: [],
  hotels: [],
  agencies: [],
  bookings: [],
  payments: [],
  invoices: [],
  outbox: [],
});
const copy = (value) => structuredClone(value);

async function main() {
  const { canAccessPage, hasWorkspaceAccess, roleHome } = require("../src/lib/access.ts");
  for (const role of ["guide", "client", "pilgrim", "partnerships"]) {
    assert(canAccessPage(role, roleHome(role)));
    assert(!canAccessPage(role, "/finance/invoices/private"));
    assert(!canAccessPage(role, "/settings/accounts"));
    assert(!hasWorkspaceAccess(role));
  }
  assert(canAccessPage("admin", "/settings/accounts"));
  assert(!canAccessPage("operations", "/settings/accounts"));
  assert(!canAccessPage("finance", "/reservations"));
  console.log("PASS: role homes and staff workspace boundaries");
  const base = empty();
  base.clients = [
    { id: "c1", email: "original@example.test" },
    { id: "c2", email: "second@example.test" },
  ];
  let local = copy(base),
    remote = copy(base);
  local.clients[0].email = "local@example.test";
  remote.clients[1].email = "remote@example.test";
  let merged = mergeDatabases(base, local, remote);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.database.clients[0].email, "local@example.test");
  assert.equal(merged.database.clients[1].email, "remote@example.test");
  remote.clients[0].email = "concurrent@example.test";
  assert.deepEqual(mergeDatabases(base, local, remote).conflicts, [
    { collection: "clients", id: "c1" },
  ]);
  local = copy(base);
  remote = copy(base);
  local.clients = local.clients.slice(1);
  assert.equal(mergeDatabases(base, local, remote).database.clients.length, 1);
  remote.clients[0].email = "changed-before-delete@example.test";
  assert.equal(mergeDatabases(base, local, remote).conflicts.length, 1);
  remote = copy(base);
  remote.clients[0] = { email: "original@example.test", id: "c1" };
  local = copy(base);
  local.clients[0].email = "updated@example.test";
  assert.equal(
    mergeDatabases(base, local, remote).conflicts.length,
    0,
    "Property order is not an edit",
  );
  const umrah = mergeDatabases(
    empty(),
    { ...empty(), umrah: { stage: "1" } },
    { ...empty(), umrah: { "journal:1": "entry" } },
  );
  assert.deepEqual(umrah.database.umrah, { stage: "1", "journal:1": "entry" });
  console.log(
    "PASS: independent edits, conflicts, deletions, property order and Umrah merge",
  );

  for (const id of ["makkah", "madinah"]) {
    const times = offlineCityTimes(
      id,
      new Date("2026-11-02T12:00:00Z"),
    ).timings;
    const minutes = (value) =>
      value.split(":").reduce((h, m) => h * 60 + Number(m), 0);
    const values = [
      times.fajr,
      times.sunrise,
      times.dhuhr,
      times.asr,
      times.maghrib,
      times.isha,
    ].map(minutes);
    assert(values.every(Number.isFinite));
    assert(values.every((value, index) => !index || value > values[index - 1]));
    assert.equal(values[5] - values[4], 90);
  }
  console.log("PASS: offline prayer estimates have ordered solar events");

  const { recommendHotelsLocally } = require("../src/lib/recommend.ts");
  const { createSeedDatabase } = require("../src/lib/seed.ts");
  const hotels = createSeedDatabase().hotels;
  const ranked = recommendHotelsLocally(hotels, {
    destination: hotels[0].city,
    preferences: "",
    budget: hotels[0].basePrice,
  });
  assert(ranked.matches.length);
  assert(
    ranked.matches.every((row) => row.hotel.basePrice <= hotels[0].basePrice),
  );
  assert.equal(ranked.matches[0].hotel.city, hotels[0].city);
  console.log(
    "PASS: hotel selection works without downloaded AI weights and respects budget",
  );

  const storage = new Map();
  global.window = new EventTarget();
  global.localStorage = window.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  Object.defineProperty(global, "navigator", {
    value: { onLine: false },
    configurable: true,
  });
  const store = require("../src/lib/store.ts");
  const { STORAGE_KEY } = require("../src/lib/config.ts");
  store.hydrateStore();
  store.configureSync({
    id: "test",
    tenantId: "test-only",
    role: "operations",
  });
  store.setUmrahValue("stage", "1");
  const localState = () => JSON.parse(storage.get(`${STORAGE_KEY}:test-only`));
  assert.equal(store.pendingSyncCount(localState()), 1);
  navigator.onLine = true;
  global.fetch = async () =>
    new Response(JSON.stringify({ error: "unavailable" }), { status: 503 });
  await store.flushOutbox();
  assert.equal(
    store.pendingSyncCount(localState()),
    1,
    "Failed upload must remain pending",
  );
  let release;
  global.fetch = (_url, options) =>
    new Promise((resolve) => {
      const sent = JSON.parse(options.body).database;
      release = () =>
        resolve(
          Response.json({
            database: {
              ...sent,
              outbox: sent.outbox.map((row) => ({ ...row, synced: true })),
            },
          }),
        );
    });
  const upload = store.flushOutbox();
  store.setUmrahValue("count:tawaf", "2");
  release();
  await upload;
  assert.equal(
    store.pendingSyncCount(localState()),
    1,
    "An in-flight edit must stay pending",
  );
  assert.equal(localState().umrah["count:tawaf"], "2");
  global.fetch = async (_url, options) =>
    Response.json({ database: JSON.parse(options.body).database });
  await store.flushOutbox();
  assert.equal(store.pendingSyncCount(localState()), 0);
  store.setUmrahValue("stage", "2");
  global.fetch = (_url, options) =>
    new Promise((resolve) => {
      const sent = JSON.parse(options.body).database;
      release = () =>
        resolve(
          Response.json({
            database: { ...sent, umrah: { ...sent.umrah, "count:tawaf": "4" } },
          }),
        );
    });
  const concurrentUpload = store.flushOutbox();
  store.setUmrahValue("count:tawaf", "3");
  release();
  await concurrentUpload;
  assert(store.pendingSyncCount(localState()) > 0);
  assert.match(store.getSyncError(), /conflit/);
  assert.equal(
    localState().umrah["count:tawaf"],
    "3",
    "Conflicting edits received during upload must not overwrite local work",
  );
  let restrictedUploads = 0;
  global.fetch = async () => {
    restrictedUploads++;
    return Response.json({}, { status: 403 });
  };
  store.configureSync({ id: "test", tenantId: "test-only", role: "client" });
  await store.flushOutbox();
  assert.equal(restrictedUploads, 0);
  const guest = JSON.parse(storage.get(`${STORAGE_KEY}:guest`));
  assert.equal(guest.umrah?.["count:tawaf"], undefined);
  assert.equal(localState().umrah["count:tawaf"], "3");
  navigator.onLine = false;
  store.configureSync({
    id: "other",
    tenantId: "another-test-only",
    role: "operations",
  });
  assert.equal(
    JSON.parse(storage.get(`${STORAGE_KEY}:another-test-only`)).umrah?.[
      "count:tawaf"
    ],
    undefined,
  );
  console.log(
    "PASS: durable outbox, failed upload, acknowledgement, in-flight edit/conflict and tenant isolation",
  );

  const handlers = new Map(),
    cache = new Map();
  cache.set(
    "/offline-app",
    new Response("FULL_WORKSPACE", {
      headers: { "Content-Type": "text/html" },
    }),
  );
  const context = vm.createContext({
    URL,
    Request,
    Response,
    Set,
    Promise,
    self: {
      location: { origin: "https://voyapro.test" },
      addEventListener: (name, handler) => handlers.set(name, handler),
    },
    caches: {
      match: async (request) =>
        cache.get(
          typeof request === "string" ? request : new URL(request.url).pathname,
        ),
      open: async () => ({ put: async () => {} }),
    },
    fetch: async () => {
      throw new Error("offline");
    },
  });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8"),
    context,
  );
  let response;
  handlers.get("fetch")({
    request: {
      method: "GET",
      url: "https://voyapro.test/reservations/new-offline-id",
      mode: "navigate",
    },
    respondWith: (promise) => {
      response = promise;
    },
  });
  assert.equal(await (await response).text(), "FULL_WORKSPACE");
  console.log(
    "PASS: an unseen deep link receives the full workspace, without redirecting",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
