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
const { createSeedDatabase } = require("../src/lib/seed.ts");
const { assistantAnswer } = require("../src/lib/ai.ts");
const { setLanguage } = require("../src/lib/locale.ts");
const db = createSeedDatabase();
db.clients[0] = { ...db.clients[0], firstName: "Amira", lastName: "Test" };
db.umrahRegistrations = [
  {
    id: "umr-test",
    reference: "UMR-TEST",
    clientId: db.clients[0].id,
    packageName: "Spring group",
    departureDate: "2027-03-01",
    returnDate: "2027-03-10",
    travellers: 2,
    roomType: "double",
    status: "confirmed",
    visaStatus: "approved",
    permitStatus: "pending",
    makkahHotel: "",
    madinahHotel: "",
    bookingId: null,
    notes: "",
    createdAt: "2026-11-01T12:00:00Z",
  },
];
setLanguage("en");
const answer = assistantAnswer(
  db,
  "Who is our Umrah client? What is his status",
);
assert.match(
  JSON.stringify(answer),
  /Amira Test/,
  "The reported question must identify the actual registered client",
);
assert.match(JSON.stringify(answer), /Confirmed/);
assert.match(JSON.stringify(answer), /Visa: Approved/);
assert.match(JSON.stringify(answer), /Nusuk permit: Pending/);
console.log(
  "PASS: the reported Umrah client/status question uses actual dossiers",
);
const { umrahWorkspaceAnswer } = require("../src/lib/umrah-copilot.ts");
const first = umrahWorkspaceAnswer(
  db,
  "Who is our Umrah client? What is his status",
);
assert.equal(first.links[0].href, "/umrah");
assert.match(
  umrahWorkspaceAnswer(db, "What about his visa?", first.context).bullets[0],
  /Visa: Approved/,
);
assert.match(
  umrahWorkspaceAnswer(db, "What is Amira's status?").bullets[0],
  /Amira Test/,
);
assert.match(
  umrahWorkspaceAnswer(db, "Has she paid?", first.context).bullets[0],
  /No financial booking linked/,
);
db.clients[1] = { ...db.clients[1], firstName: "Nour", lastName: "Example" };
db.umrahRegistrations.push({
  ...db.umrahRegistrations[0],
  id: "other",
  reference: "UMR-OTHER",
  clientId: db.clients[1].id,
  status: "cancelled",
  visaStatus: "pending",
});
assert.equal(
  umrahWorkspaceAnswer(db, "Who are our Umrah clients?").bullets.length,
  2,
);
assert.equal(
  umrahWorkspaceAnswer(db, "Who are our active Umrah clients?").bullets.length,
  1,
);
assert.match(
  umrahWorkspaceAnswer(db, "Which Umrah clients have a pending visa?")
    .bullets[0],
  /Nour Example/,
);
assert.equal(umrahWorkspaceAnswer(db, "How to perform Umrah rituals?"), null);
setLanguage("fr");
assert.match(
  umrahWorkspaceAnswer(db, "Quels clients Omra attendent leur visa ?")
    .bullets[0],
  /Nour Example/,
);
assert.match(
  umrahWorkspaceAnswer(db, "Qui est notre client Omra Amira ?").bullets[0],
  /Confirmé/,
);
assert.deepEqual(
  umrahWorkspaceAnswer(
    { ...db, umrahRegistrations: [] },
    "Qui sont nos clients Omra ?",
  ).bullets,
  [],
);
console.log(
  "PASS: named lookup, follow-up context, multi-client ambiguity, status filters, French and missing data",
);
