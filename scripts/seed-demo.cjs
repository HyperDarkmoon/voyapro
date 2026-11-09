/* eslint-disable @typescript-eslint/no-require-imports -- Load the app's TypeScript domain and MongoDB helpers. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { randomBytes } = require("node:crypto");
const ts = require("typescript");
const resolve = Module._resolveFilename, load = Module._load;
Module._resolveFilename = function(name, ...args) {
  return resolve.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name, ...args);
};
Module._load = function(name, ...args) {
  return name === "server-only" ? {} : load.call(this, name, ...args);
};
require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const { getDb, getMongoClient } = require("../src/lib/server/mongo.ts");
const { createSeedDatabase } = require("../src/lib/seed.ts");
const { readDatabase, mutateWorkspace } = require("../src/lib/server/repository.ts");
const { databaseSchema } = require("../src/lib/server/schemas.ts");
const { hashPassword, ensureUserIndexes } = require("../src/lib/server/auth/users.ts");
const { quoteStay, roundMoney } = require("../src/lib/domain.ts");
const { getBadge, verifyBadge } = require("../src/lib/server/portal-badges.ts");
const { portalData, rooms } = Object.assign({}, require("../src/lib/server/portal-data.ts"), require("../src/lib/server/portal-chat.ts"));

const target = process.argv[2];
assert(["local", "hosted", "test"].includes(target), "Specify local, hosted or test");
assert(process.env.MONGODB_URI, "Load the target environment first");
assert(target === "hosted" ? process.env.MONGODB_URI.startsWith("mongodb+srv://") :
  /^mongodb:\/\/(?:[^@/]+@)?(?:localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.MONGODB_URI), "MongoDB target does not match the requested environment");
const tenantId = "default";
const prefix = "demo25-";
const ref = i => "DEMO-" + String(i + 1).padStart(3, "0");
const recordId = (kind, index) => prefix + kind + "-" + (index + 1);
const demoCount = rows => rows.filter(row => row.id.startsWith(prefix)).length;

async function main() {
  const db = await getDb();
  await db.command({ ping: 1 });
  const adminRecord = await db.collection("users").findOne({ role: "admin", tenantId });
  assert(adminRecord, "An existing admin is required before injection");
  const admin = { id: adminRecord._id, name: adminRecord.name, email: adminRecord.email, tenantId, role: "admin", createdAt: adminRecord.createdAt };
  const meta = await db.collection("demo_injections").findOneAndUpdate({ _id: prefix }, { $setOnInsert: { startedAt: new Date().toISOString() } }, { upsert: true, returnDocument: "after" });
  const now = new Date(meta.startedAt);
  const date = offset => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);
  const stamp = offset => date(offset) + "T11:00:00.000Z";
  const seed = createSeedDatabase();
  const hotels = [
    ["Résidence Jasmin", "Hammamet", "Tunisie"],
    ["Hôtel Safa Démo", "La Mecque", "Arabie saoudite"],
    ["Hôtel Quba Démo", "Médine", "Arabie saoudite"],
  ].map(([name, city, country], i) => ({
    ...seed.hotels[0], id: recordId("hotel", i), name, city, country, address: city, description: "Établissement fictif pour la démonstration.",
    location: undefined, roomsTotal: 36, basePrice: 150 + 20 * i, status: "active",
    roomTypes: [{ id: "standard", name: "Standard", code: "STD", inventory: 30, maxGuests: 2, basePrice: 150 + 20 * i, description: "", amenities: [], active: true },
      { id: "family", name: "Familiale", code: "FAM", inventory: 6, maxGuests: 4, basePrice: 220 + 20 * i, description: "", amenities: [], active: true }],
    rateRules: [{ id: "demo-weekend", name: "Week-end", startDate: date(-150), endDate: date(90), daysOfWeek: [5, 6], priority: 1, active: true, mode: "percentage", value: 10, minStay: null, closedToArrival: false, closedToDeparture: false }],
    blockouts: [{ id: "demo-maintenance", roomTypeId: "family", startDate: date(5), endDate: date(8), rooms: 1, type: "maintenance", reason: "Entretien", notes: "" }],
    costProfile: { variableCostPerOccupiedRoom: 45, housekeepingCostPerStay: 15, fixedMonthlyCost: 3000 }, createdAt: stamp(-150),
  }));
  const agencies = ["Cap Jasmin", "Carthage Escales", "Sahel Voyages"].map((name, i) => ({
    ...seed.agencies[0], id: recordId("agency", i), name, contactName: "Contact Démo", city: ["Tunis", "Sousse", "Sfax"][i], country: "Tunisie",
    email: "demo.agency" + i + "@example.test", phone: "", commissionRate: [0.08, 0.12, 0.15][i],
    contractStart: date(-150), status: "active", notes: "Agence fictive de démonstration", createdAt: stamp(-150),
  }));
  const names = [["Sami","Ben Salem"],["Leïla","Mansour"],["Youssef","Khelifi"],["Ahmed","Saïdi"],["Maryam","Trabelsi"],["Omar","Gharbi"],["Inès","Bouslama"],["Nour","Ayadi"]];
  const clients = names.map(([firstName, lastName], i) => ({
    ...seed.clients[0], id: recordId("client", i), firstName, lastName, email: "demo.customer" + i + "@example.test",
    phone: "", agencyId: i % 2 === 0 ? agencies[i % 3].id : null, city: ["Tunis", "Sousse", "Sfax"][i % 3], country: "Tunisie",
    type: i === 6 ? "corporate" : "individual", tier: ["standard", "silver", "gold"][i % 3], notes: "Fiche fictive", createdAt: stamp(-150),
  }));
  const payments = [], invoices = [];
  const offsets = [-112, -85, -63, -48, -30, -16, -6, -1, 6, 12, 23, 40];
  const statuses = ["checked_out", "checked_out", "checked_out", "cancelled", "checked_out", "cancelled", "checked_out", "checked_in", "confirmed", "pending", "confirmed", "pending"];
  const bookings = offsets.map((offset, i) => {
    const client = clients[i % clients.length];
    const hotel = hotels[i % hotels.length];
    const checkIn = date(offset), checkOut = date(offset + 3);
    const { subtotal, taxes, total, nightlyRate, breakdown } = quoteStay(hotel, checkIn, checkOut, 1, "standard");
    const collected = i >= 8 ? (i === 8 ? roundMoney(total * 0.3) : 0) : i === 4 || i === 6 ? roundMoney(total * 0.4) : total;
    const refund = statuses[i] === "cancelled" ? collected : 0;
    const paid = roundMoney(collected - refund);
    const id = recordId("booking", i);
    const method = ["cash", "card", "transfer"][i % 3];
    if (collected) payments.push({ id: recordId("receipt", i), reference: "R-" + ref(i), bookingId: id, amount: collected, method, status: "paid", paidAt: stamp(Math.min(offset - 1, -1)), note: "Encaissement fictif" });
    if (refund) payments.push({ id: recordId("refund", i), reference: "A-" + ref(i), bookingId: id, amount: refund, method, status: "refunded", paidAt: stamp(offset), note: "Remboursement fictif" });
    if (i < 8) invoices.push({
      id: recordId("invoice", i), number: "FAC-" + ref(i), bookingId: id, clientId: client.id,
      issuedAt: date(offset - 5), dueAt: date(offset + 3), status: refund ? "cancelled" : paid >= total ? "paid" : offset + 3 < 0 ? "overdue" : "sent",
      lines: [{ label: hotel.name + " · 3 nuits", quantity: 1, unitPrice: subtotal }], subtotal, taxes, total, paid, notes: "Facture fictive",
    });
    return {
      id, reference: ref(i), clientId: client.id, agencyId: client.agencyId, hotelId: hotel.id, checkIn, checkOut, guests: 2, rooms: 1,
      status: statuses[i], roomTypeId: "standard", roomTypeName: "Standard", nightlyRate, nightlyRates: breakdown?.map(row => row.rate),
      subtotal, taxes, total, paid, channel: client.agencyId ? "agency" : "direct", notes: "Séjour fictif", createdAt: stamp(Math.min(offset - 7, -7)),
      cancellation: refund ? { at: stamp(offset), reason: "Annulation de démonstration", refund } : null,
    };
  });
  const expenses = ["Hébergement groupe", "Bus de transfert", "Assistance aéroport", "Fournitures", "Hébergement guide", "Navette", "Communication", "Frais de dossier"].map((label, i) => ({
    id: recordId("expense", i), label, amount: 90 + i * 45, date: date(-104 + i * 14), category: ["hotel", "transport", "supplier", "operations", "other"][i % 5], supplier: "Prestataire démo", notes: "Dépense fictive", createdAt: stamp(-104 + i * 14),
  }));
  const groupOffsets = [-54, -26, -2, 25];
  const groups = groupOffsets.map((offset, i) => ({
    id: recordId("departure", i), reference: "OMRA-" + ref(i), packageName: ["Omra Découverte", "Omra Sérénité", "Omra Confort", "Omra Essentielle"][i],
    departureDate: date(offset), returnDate: date(offset + 9), guideId: recordId("user", 3 + i % 2), makkahHotel: hotels[1].name,
    madinahHotel: hotels[2].name, transport: "Transfert collectif en autocar", status: ["completed", "completed", "travelling", "confirmed"][i],
    schedule: [{ date: date(offset), time: "09:00", title: "Rendez-vous à l’aéroport" }, { date: date(offset + 2), time: "10:00", title: "Point avec l’accompagnateur" }],
  }));
  const membership = [0, 1, 2, 2, 3, 3];
  const dossiers = membership.map((index, i) => {
    const group = groups[index];
    return { id: recordId("dossier", i), reference: "DOS-" + ref(i), clientId: clients[(i + 3) % 8].id,
      packageName: group.packageName, departureDate: group.departureDate, returnDate: group.returnDate,
      travellers: 1, roomType: "double", status: group.status, visaStatus: i === 5 ? "pending" : "approved",
      permitStatus: i >= 4 ? "pending" : "approved", makkahHotel: group.makkahHotel, madinahHotel: group.madinahHotel,
      bookingId: i === 1 ? bookings[4].id : null, notes: "Dossier fictif", createdAt: stamp(-80),
    };
  });
  const data = { clients, agencies, hotels, bookings, payments, invoices, expenses, umrahRegistrations: dossiers };
  for (const booking of bookings) {
    assert.equal(booking.paid, roundMoney(payments.filter(payment => payment.bookingId === booking.id).reduce((sum, payment) => sum + (payment.status === "refunded" ? -payment.amount : payment.amount), 0)));
    assert(booking.paid <= booking.total);
  }
  await mutateWorkspace(tenantId, workspace => {
    const next = { ...workspace };
    for (const [kind, records] of Object.entries(data)) {
      const current = workspace[kind] ?? [];
      const existing = new Set(current.map(row => row.id));
      next[kind] = [...current, ...records.filter(row => !existing.has(row.id))];
    }
    databaseSchema.parse(next);
    return next;
  });

  const accounts = [
    ["ops", "Opérations Démo", "operations"], ["finance", "Finance Démo", "finance"], ["partners", "Cap Jasmin Démo", "partnerships"],
    ["guide.karim", "Karim Démo", "guide"], ["guide.fatma", "Fatma Démo", "guide"],
    ...["sami", "leila", "youssef"].map((handle, i) => ["client." + handle, names[i].join(" "), "client"]),
    ...["ahmed", "maryam", "omar", "ines", "nour", "sami"].map((handle, i) => ["pilgrim." + handle, names[(i + 3) % 8].join(" "), "pilgrim"]),
  ].map(([handle, name, role], i) => ({ id: recordId("user", i), email: handle + "@demo.example.test", name, role, tenantId, avatar: 1 + i % 4, createdAt: stamp(-90) }));
  await ensureUserIndexes();
  const users = db.collection("users");
  const credentials = ".env.demo-" + target;
  let password;
  if (fs.existsSync(credentials)) password = fs.readFileSync(credentials, "utf8").match(/^DEMO_PASSWORD=(.+)$/m)?.[1].trim();
  if (!password) {
    assert.equal(await users.countDocuments({ _id: { $in: accounts.map(user => user.id) } }), 0, "Recover the existing demo credentials file before rerunning");
    password = "Demo-" + randomBytes(16).toString("hex") + "7";
    fs.writeFileSync(credentials, "DEMO_PASSWORD=" + password + "\n" + accounts.map((user, index) => "DEMO_ACCOUNT_" + (index + 1) + "=" + user.email).join("\n") + "\n", { flag: "wx", mode: 0o600 });
  }
  const passwordHash = await hashPassword(password);
  for (const { id, ...account } of accounts) {
    await users.updateOne({ _id: id, tenantId }, { $setOnInsert: { ...account, passwordHash } }, { upsert: true });
  }
  await users.updateOne({ _id: admin.id, tenantId, avatar: { $exists: false } }, { $set: { avatar: 4 } });
  for (const group of groups) await db.collection("umrah_departures").updateOne({ _id: group.id, tenantId }, { $setOnInsert: group }, { upsert: true });
  const assignments = [
    { userId: accounts[2].id, kind: "partnerships", targetId: agencies[0].id },
    ...accounts.slice(5, 8).map((user, i) => ({ userId: user.id, kind: "client", targetId: clients[i].id })),
    ...accounts.slice(8).map((user, i) => ({ userId: user.id, kind: "pilgrim", targetId: dossiers[i].id, departureId: groups[membership[i]].id })),
  ];
  for (const row of assignments) await db.collection("portal_assignments").updateOne({ _id: row.userId, tenantId }, { $setOnInsert: row }, { upsert: true });
  for (const [i, user] of accounts.slice(8).entries()) {
    await db.collection("umrah_checklists").updateOne({ _id: user.id, tenantId }, { $setOnInsert: { departureId: groups[membership[i]].id, items: { documents: true, bagages: i < 4, ihram: i < 3, tawaf: i < 2 } } }, { upsert: true });
  }
  const messages = [];
  for (const [i, group] of groups.entries()) {
    const pilgrimIndex = membership.indexOf(i);
    const guide = accounts.find(row => row.id === group.guideId);
    const pilgrim = accounts[8 + pilgrimIndex];
    ["Bienvenue dans le groupe. Retrouvez le programme dans votre espace.", "Merci, j’ai consulté les horaires.", "Pensez à préparer vos documents avant le rendez-vous."].forEach((body, j) => messages.push({ roomId: group.id, author: j === 1 ? pilgrim : guide, body, day: Math.min(groupOffsets[i], -1) }));
    if (i >= 2) messages.push({ roomId: group.id + "." + pilgrim.id, author: pilgrim, body: "Bonjour, où se trouve le point de rendez-vous ?", day: -1 },
      { roomId: group.id + "." + pilgrim.id, author: guide, body: "Dans le hall de l’hôtel, près de la réception.", day: -1 });
  }
  for (const [i, { roomId, author, body, day }] of messages.entries()) {
    const id = recordId("message", i);
    await db.collection("umrah_messages").updateOne({ _id: id, tenantId }, { $setOnInsert: { id, roomId, authorId: author.id, authorName: author.name, body, createdAt: date(day) + "T11:" + String(i).padStart(2, "0") + ":00.000Z" } }, { upsert: true });
  }
  let badges = 0;
  for (const [i, user] of accounts.slice(8).entries()) {
    if (Date.parse(groups[membership[i]].returnDate + "T23:59:59Z") <= Date.now()) continue;
    const badge = await getBadge(admin, user.id);
    assert((await verifyBadge(admin, badge.token)).valid);
    badges++;
  }
  const settled = bookings[0];
  await db.collection("agency_commission_payouts").updateOne({ _id: tenantId + ":" + settled.id, tenantId }, { $setOnInsert: {
    bookingId: settled.id, agencyId: settled.agencyId, paidAt: stamp(-108), amount: roundMoney(settled.total * agencies[0].commissionRate),
  } }, { upsert: true });
  const final = await readDatabase(tenantId);
  const guide = accounts[3];
  const traveller = accounts[5];
  const partner = accounts[2];
  assert((await portalData(traveller)).trips.length);
  assert((await portalData(partner)).payouts.length);
  assert((await portalData(guide)).roster.length);
  assert((await rooms(guide)).length);
  console.log(JSON.stringify({
    target, seeded: Object.fromEntries(Object.keys(data).map(kind => [kind, demoCount(final[kind] ?? [])])),
    accounts: accounts.length, departures: groups.length, messages: messages.length, activeBadgesVerified: badges, credentials,
  }, null, 2));
}

main().catch(error => { console.error("Demo injection failed:", error.name, error.code ?? "", error.name === "ZodError" || error.name === "AssertionError" ? error.message : ""); process.exitCode = 1; }).finally(async () => {
  const client = await getMongoClient().catch(() => null);
  await client?.close();
});
