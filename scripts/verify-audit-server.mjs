// Run against the same disposable server as verify-sync-server.mjs.
import assert from "node:assert/strict";
const origin = process.env.VOYAPRO_TEST_URL;
if (!origin || !["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw new Error("Explicit local test server required");
let cookie = "";
async function request(path, body, method = "POST") {
  const response = await fetch(origin + path, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { response, payload: await response.json() };
}
const login = await request("/api/auth/login", {
  email: "offline-test@example.test",
  password: "offline-test-123",
});
assert.equal(login.response.status, 200);
cookie = login.response.headers.get("set-cookie").split(";")[0];
const {
  payload: { database: base },
} = await request("/api/bootstrap", null, "GET");
let database = structuredClone(base);
const id = String(Date.now()),
  createdAt = new Date().toISOString();
database.expenses = [
  ...(database.expenses ?? []),
  {
    id: "expense-" + id,
    label: "Verification expense",
    amount: 12.345,
    date: createdAt.slice(0, 10),
    category: "transport",
    supplier: "Test",
    notes: "Disposable test only",
    createdAt,
  },
];
database.umrahRegistrations = [
  ...(database.umrahRegistrations ?? []),
  {
    id: "umrah-" + id,
    reference: "UMR-" + id,
    clientId: base.clients[0].id,
    packageName: "Verification group",
    departureDate: "2027-02-01",
    returnDate: "2027-02-10",
    travellers: 2,
    roomType: "double",
    status: "draft",
    visaStatus: "pending",
    permitStatus: "pending",
    makkahHotel: "",
    madinahHotel: "",
    bookingId: null,
    notes: "Disposable test only",
    createdAt,
  },
];
let result = await request("/api/sync/auto", { base, database });
assert.equal(result.response.status, 200, JSON.stringify(result.payload));
let state = (await request("/api/bootstrap", null, "GET")).payload.database;
assert.equal(state.expenses.at(-1).amount, 12.345);
assert.equal(state.umrahRegistrations.at(-1).packageName, "Verification group");
const bad = structuredClone(state);
bad.umrahRegistrations.at(-1).clientId = "nonexistent";
result = await request("/api/sync/auto", { base: state, database: bad });
assert.equal(result.response.status, 409);
database = structuredClone(state);
database.expenses = database.expenses.filter(
  (row) => row.id !== "expense-" + id,
);
database.umrahRegistrations = database.umrahRegistrations.filter(
  (row) => row.id !== "umrah-" + id,
);
result = await request("/api/sync/auto", { base: state, database });
assert.equal(result.response.status, 200);
console.log(
  "PASS: expense and staff Umrah snapshots persist in MongoDB, reject orphan clients, and synchronize deletion",
);
// Current browser-only aggregates deliberately differ from the server snapshot.
const snapshot = structuredClone(base);
snapshot.payments = [
  {
    ...base.payments[0],
    id: "ai-receipt",
    amount: 100,
    status: "paid",
    paidAt: createdAt,
  },
  {
    ...base.payments[0],
    id: "ai-refund",
    amount: 25,
    status: "refunded",
    paidAt: createdAt,
  },
];
for (const language of ["en", "fr"]) {
  result = await request("/api/ai/ask", {
    question:
      language === "en"
        ? "What is the net collected this month, after refunds?"
        : "Quel est le net encaissé ce mois après remboursements ?",
    database: snapshot,
    language,
  });
  assert.equal(result.response.status, 200, JSON.stringify(result.payload));
  assert.equal(result.payload.source, "gemini");
  assert.equal(result.payload.snapshot, "browser");
  assert.match(JSON.stringify(result.payload.answer), /75/);
  console.log(
    "PASS: live Gemini " +
      language +
      " uses current browser aggregate 100 - 25 = 75 TND; model " +
      result.payload.model,
  );
}
