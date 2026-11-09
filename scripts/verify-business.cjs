/* eslint-disable @typescript-eslint/no-require-imports -- Test-only TypeScript loader. */
const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
require.extensions[".ts"] = (module, file) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const domain = require("../src/lib/domain.ts");
const { createSeedDatabase } = require("../src/lib/seed.ts");
const now = new Date("2026-11-02T12:00:00Z");
const db = createSeedDatabase();
db.bookings = [
  {
    ...db.bookings[0],
    id: "b",
    clientId: db.clients[0].id,
    checkIn: "2026-10-30",
    checkOut: "2026-11-01",
    rooms: 2,
    subtotal: 400,
    taxes: 40,
    total: 440,
    nightlyRate: 100,
    paid: 100,
    status: "checked_out",
    createdAt: "2026-10-15T12:00:00Z",
  },
  {
    ...db.bookings[0],
    id: "old",
    checkIn: "2025-01-01",
    checkOut: "2025-02-01",
    rooms: 1,
    subtotal: 3100,
    total: 3410,
    paid: 3410,
    status: "checked_out",
    createdAt: "2025-01-01T12:00:00Z",
  },
  {
    ...db.bookings[0],
    id: "future",
    checkIn: "2027-01-01",
    checkOut: "2027-01-03",
    subtotal: 20000,
    total: 22000,
    paid: 0,
    status: "confirmed",
    createdAt: "2026-11-01T12:00:00Z",
  },
  {
    ...db.bookings[0],
    id: "no-show",
    total: 500,
    paid: 0,
    status: "no_show",
    createdAt: "2026-10-15T12:00:00Z",
  },
];
db.payments = [
  {
    ...db.payments[0],
    id: "p",
    bookingId: "b",
    amount: 100,
    paidAt: "2026-11-01T12:00:00Z",
    status: "paid",
  },
  {
    ...db.payments[0],
    id: "refund",
    bookingId: "b",
    amount: 25,
    paidAt: "2026-11-02T12:00:00Z",
    status: "refunded",
  },
];
db.invoices = [];
const metrics = domain.dashboardMetrics(db, now);
assert.equal(
  metrics.revenueMonth,
  75,
  "Cash collected must deduct actual refunds in the same reporting period",
);
assert.equal(
  metrics.averageNightlyRate,
  100,
  "ADR must use the same booked-stay cohort and include room nights",
);
assert.equal(
  metrics.pendingRevenue,
  22340,
  "No-show balances must follow the same exclusion policy as cancelled stays",
);
assert.equal(
  domain.quoteStay(
    { ...db.hotels[0], basePrice: 100.125, roomTypes: undefined, rateRules: undefined },
    "2026-11-01",
    "2026-11-02",
    1,
  ).subtotal,
  100.125,
  "TND amounts preserve millimes",
);
assert.equal(
  domain.resolveInvoiceStatus(
    {
      ...createSeedDatabase().invoices[0],
      status: "sent",
      total: 100,
      paid: 100,
      dueAt: "2026-01-01",
    },
    now,
  ),
  "paid",
);
global.window = new EventTarget();
const storage = new Map();
global.localStorage = window.localStorage = {
  getItem: (k) => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: (k) => storage.delete(k),
};
Object.defineProperty(global, "navigator", {
  value: { onLine: false },
  configurable: true,
});
const store = require("../src/lib/store.ts");
store.replaceDatabase(db);
const payment = store.recordPayment("b", 12.345, "cash");
assert(payment.ok);
assert.equal(
  payment.data.amount,
  12.345,
  "Manual payments must not silently change the amount entered",
);
console.log(
  "PASS: cash/refunds, ADR date cohort and room nights, no-show policy, millime precision and paid invoice status",
);
const {
  financeSummary,
  auditDatabase,
  csvDocument,
} = require("../src/lib/finance.ts");
assert.equal(
  auditDatabase(createSeedDatabase()).length,
  0,
  "New demo data must have matching receipts, refunds and booking balances",
);
const summary = financeSummary(db, "2026-11-01", "2026-11-30", now);
assert.equal(summary.net, 75);
assert.equal(
  store.saveExpense({
    label: "Bus transfer",
    amount: 0,
    date: "2026-11-02",
    category: "transport",
    supplier: "Test",
    notes: "",
  }).ok,
  false,
);
assert.equal(
  store.saveExpense({
    label: "Bus transfer",
    amount: 12.345,
    date: "2026-11-02",
    category: "transport",
    supplier: "Test",
    notes: "",
  }).ok,
  true,
);
assert(csvDocument([["=SUM(A1)", "a,b", 'a"b']]).includes("'=SUM(A1)"));
const input = {
  clientId: db.clients[0].id,
  packageName: "Test Umrah",
  departureDate: "2026-12-01",
  returnDate: "2026-12-10",
  travellers: 2,
  roomType: "double",
  status: "draft",
  visaStatus: "pending",
  permitStatus: "pending",
  makkahHotel: "",
  madinahHotel: "",
  bookingId: null,
  notes: "",
};
assert.equal(
  store.saveUmrahRegistration({ ...input, returnDate: "2026-11-01" }).ok,
  false,
);
const registration = store.saveUmrahRegistration(input);
assert(registration.ok);
assert.equal(
  store.deleteClient(input.clientId).ok,
  false,
  "Clients linked to Umrah must be protected from deletion",
);
assert(
  store.saveUmrahRegistration(
    { ...input, status: "confirmed", visaStatus: "approved" },
    registration.data.id,
  ).ok,
);
assert.equal(store.deleteUmrahRegistration(registration.data.id).ok, false);
assert(
  store.saveUmrahRegistration(
    { ...input, status: "cancelled" },
    registration.data.id,
  ).ok,
);
assert(store.deleteUmrahRegistration(registration.data.id).ok);
assert.equal(
  store.recordGatewayPayment({
    id: "foreign",
    reference: "foreign",
    bookingId: "b",
    gateway: "stripe",
    amount: 10,
    currency: "EUR",
  }).ok,
  true,
);
const { redactCopilotQuestion } = require("../src/lib/server/ai/privacy.ts");
assert(
  !redactCopilotQuestion(`Question ${db.clients[0].email}`, db).includes(
    db.clients[0].email,
  ),
);
console.log(
  "PASS: fresh demo consistency, expense validation, CSV escaping, internal Umrah CRUD and client protection, demo currency reconciliation and copilot redaction",
);

const creditDb = structuredClone(db);
creditDb.payments.push({
  ...db.payments[0],
  id: "credit-only",
  amount: 200,
  method: "agency_credit",
});
assert.equal(financeSummary(creditDb, "2026-11-01", "2026-11-30", now).net, 75);
assert.equal(
  financeSummary(creditDb, "2026-11-01", "2026-11-30", now).agencyCredit,
  200,
);
assert.equal(domain.dashboardMetrics(creditDb, now).revenueMonth, 75);
console.log("PASS: agency credit is reported separately from cash receipts");

const cancelDb = createSeedDatabase();
const cancelTarget = cancelDb.bookings.find(
  (row) => row.status === "confirmed",
);
cancelTarget.checkIn = "2027-06-01";
cancelTarget.checkOut = "2027-06-02";
cancelTarget.paid = 200;
cancelDb.payments = cancelDb.payments.filter(
  (row) => row.bookingId !== cancelTarget.id,
);
cancelDb.payments.push({
  ...db.payments[0],
  id: "credit-for-cancel",
  bookingId: cancelTarget.id,
  amount: 200,
  method: "agency_credit",
  status: "paid",
});
store.replaceDatabase(cancelDb);
const cancelled = store.cancelBooking(cancelTarget.id, "Verification");
assert(cancelled.ok);
assert.equal(cancelled.data.refund, 200);
const reversal = JSON.parse(
  storage.get(require("../src/lib/config.ts").STORAGE_KEY),
).payments.find(
  (row) => row.bookingId === cancelTarget.id && row.status === "refunded",
);
assert.equal(reversal.method, "agency_credit");
assert.equal(reversal.amount, 200);
console.log(
  "PASS: cancellation reverses the recorded payment method without inventing a cash refund for agency credit",
);
