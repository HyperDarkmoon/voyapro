/* eslint-disable @typescript-eslint/no-require-imports -- Test-only TypeScript loader. */
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  ts = require("typescript");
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
const { createSeedDatabase } = require("../src/lib/seed.ts"),
  { cashFlowSeries } = require("../src/lib/finance-charts.ts"),
  { financeSummary } = require("../src/lib/finance.ts"),
  { roundMoney } = require("../src/lib/domain.ts");
const db = createSeedDatabase();
db.payments = [
  {
    ...db.payments[0],
    id: "receipt",
    amount: 100.125,
    method: "cash",
    status: "paid",
    paidAt: "2026-01-31T23:30:00Z",
  },
  {
    ...db.payments[0],
    id: "refund",
    amount: 20.025,
    method: "cash",
    status: "refunded",
    paidAt: "2026-02-02T12:00:00Z",
  },
  {
    ...db.payments[0],
    id: "credit",
    amount: 400,
    method: "agency_credit",
    status: "paid",
    paidAt: "2026-02-03T12:00:00Z",
  },
];
db.expenses = [
  {
    id: "expense",
    label: "Transfer",
    amount: 200.1,
    date: "2026-02-03",
    category: "transport",
    supplier: "",
    notes: "",
    createdAt: "2026-02-03T12:00:00Z",
  },
];
for (const [from, to] of [
  ["2026-02-01", "2026-02-28"],
  ["2026-01-28", "2026-04-30"],
  ["2025-11-20", "2027-03-10"],
  ["2010-01-01", "2026-12-31"],
]) {
  const series = cashFlowSeries(db, from, to),
    summary = financeSummary(db, from, to);
  for (const [field, total] of [
    ["collected", summary.collected],
    ["refunded", summary.refunded],
    ["spent", summary.spent],
    ["net", summary.afterExpenses],
  ])
    assert.equal(
      roundMoney(series.reduce((sum, row) => sum + row[field], 0)),
      total,
      field + " must match Finance totals",
    );
  assert.equal(series[0].from, from);
  assert.equal(series.at(-1).to, to);
  assert(series.length <= 36);
}
const daily = cashFlowSeries(db, "2026-02-01", "2026-02-28");
assert.equal(daily[0].collected, 100.125, "Use Tunis calendar date");
assert.equal(daily[2].net, -200.1, "Negative cash flow is preserved");
assert.equal(daily[2].collected, 0, "Agency credit is not cash");
assert.deepEqual(cashFlowSeries(db, "2026-02-30", "2026-03-01"), []);
assert.deepEqual(cashFlowSeries(db, "2026-03-01", "2026-02-01"), []);
assert(
  cashFlowSeries(
    { ...db, payments: [], expenses: [] },
    "2026-02-01",
    "2026-02-28",
  ).every((row) => row.net === 0),
);
console.log(
  "PASS: daily/weekly/monthly chart buckets reconcile to Finance totals, preserve negative values and millimes, respect Tunis dates, exclude agency credit, and handle empty/invalid periods",
);
