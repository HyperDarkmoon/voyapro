/* eslint-disable @typescript-eslint/no-require-imports -- Read-only audit with a TypeScript loader. */
const fs = require("node:fs"),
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
const { MongoClient } = require("mongodb");
const { auditDatabase, financeSummary } = require("../src/lib/finance.ts");
const { dashboardMetrics } = require("../src/lib/domain.ts");
(async () => {
  const client = new MongoClient(
    process.env.MONGODB_URI ||
      "mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin",
    { serverSelectionTimeoutMS: 5000 },
  );
  try {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB || "voyapro");
    const snapshots = await database
      .collection("workspace_snapshots")
      .find({}, { projection: { database: 1, _id: 0 } })
      .toArray();
    for (const [index, snapshot] of snapshots.entries()) {
      const db = snapshot.database;
      const metrics = dashboardMetrics(db);
      const today = new Date().toISOString().slice(0, 10);
      const finance = financeSummary(db, `${today.slice(0, 7)}-01`, today);
      const issues = auditDatabase(db);
      console.log(
        JSON.stringify(
          {
            workspace: index + 1,
            counts: {
              clients: db.clients.length,
              bookings: db.bookings.length,
              payments: db.payments.length,
              invoices: db.invoices.length,
              expenses: db.expenses?.length ?? 0,
              umrahRegistrations: db.umrahRegistrations?.length ?? 0,
            },
            cashThisMonth: {
              gross: finance.collected,
              refunds: finance.refunded,
              net: finance.net,
              dashboard: metrics.revenueMonth,
            },
            currentReceivables: finance.outstanding,
            issues: issues.reduce(
              (counts, row) => ({
                ...counts,
                [row.message]: (counts[row.message] ?? 0) + 1,
              }),
              {},
            ),
          },
          null,
          2,
        ),
      );
    }
    console.log("Read-only database audit complete; no records changed.");
  } finally {
    await client.close();
  }
})().catch((error) => {
  console.error(error.codeName || error.name);
  process.exitCode = 1;
});
