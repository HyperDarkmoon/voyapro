/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the real TypeScript handlers with fixture sessions. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const uri = process.env.MONGODB_URI ?? "";
assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:27119\/?$/, "Use only the dedicated local test MongoDB");
assert.match(process.env.MONGODB_DB ?? "", /^voyapro_portals_test_[a-z0-9]+$/);
let actor = null;
const resolve = Module._resolveFilename, load = Module._load;
Module._resolveFilename = function(name, ...args) {
  return resolve.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name, ...args);
};
Module._load = function(name, parent, ...args) {
  if (name === "server-only") return {};
  if (name === "./session" && parent?.filename.endsWith("guards.ts")) return { getCurrentUser: async () => actor };
  return load.call(this, name, parent, ...args);
};
require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const { getDb, getMongoClient } = require("../src/lib/server/mongo.ts");
const { replaceDatabase } = require("../src/lib/server/repository.ts");
const { createSeedDatabase } = require("../src/lib/seed.ts");
const { portalData, saveDeparture, saveAssignment, updateChecklist, recordCommissionPayout } = require("../src/lib/server/portal-data.ts");
const { getBadge, verifyBadge, revokeBadge, badgePublicKey } = require("../src/lib/server/portal-badges.ts");
const { listMessages, sendMessage, deleteMessage, markRoomRead, rooms } = require("../src/lib/server/portal-chat.ts");
const api = require("../src/app/api/portals/route.ts");

const account = (id, role, tenantId = "fixture") => ({ id, name: id, email: id + "@example.test", role, tenantId, createdAt: new Date().toISOString() });
const date = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function main() {
  const db = await getDb();
  const admin = account("admin", "admin"), guide = account("guide", "guide"), otherGuide = account("other-guide", "guide");
  const pilgrim = account("pilgrim", "pilgrim"), otherPilgrim = account("other-pilgrim", "pilgrim");
  const client = account("client", "client"), partner = account("partner", "partnerships");
  const foreign = account("foreign", "guide", "other");
  await db.collection("users").insertMany([admin, guide, otherGuide, pilgrim, otherPilgrim, client, partner, foreign].map(user => ({ ...user, _id: user.id, passwordHash: "fixture" })));
  const seed = createSeedDatabase();
  const clientId = seed.clients[0].id;
  const booking = seed.bookings[0];
  booking.clientId = clientId;
  booking.agencyId = seed.agencies[0].id;
  booking.status = "confirmed";
  seed.umrahRegistrations = [{
    id: "dossier", reference: "UMR-TEST", clientId, packageName: "Groupe test", departureDate: date(2), returnDate: date(7),
    travellers: 1, roomType: "double", status: "confirmed", visaStatus: "approved", permitStatus: "pending",
    makkahHotel: "Hôtel A", madinahHotel: "Hôtel B", bookingId: booking.id, notes: "", createdAt: new Date().toISOString(),
  }];
  await replaceDatabase(admin.tenantId, seed);
  assert.equal((await api.GET()).status, 401);
  actor = pilgrim;
  assert.equal((await api.POST(new Request("http://localhost/api/portals", { method: "POST", body: "{}" }))).status, 403);
  assert.equal((await portalData(pilgrim)).departures.length, 0);
  const input = { reference: "G-TEST", packageName: "Groupe test", departureDate: date(2), returnDate: date(7),
    guideId: guide.id, makkahHotel: "Hôtel A", madinahHotel: "Hôtel B", transport: "Bus", schedule: [], status: "confirmed" };
  await assert.rejects(saveDeparture(admin, { ...input, guideId: foreign.id }), { status: 400 });
  const departure = await saveDeparture(admin, input);
  await saveAssignment(admin, { kind: "pilgrim", userId: pilgrim.id, departureId: departure.id, targetId: "dossier", passport: "TEST-PRIVATE" });
  await saveAssignment(admin, { kind: "client", userId: client.id, targetId: clientId });
  await saveAssignment(admin, { kind: "partnerships", userId: partner.id, targetId: seed.agencies[0].id });
  assert.equal((await portalData(guide)).roster.length, 1);
  assert.equal((await portalData(otherGuide)).roster.length, 0);
  assert.equal((await portalData(otherPilgrim)).departures.length, 0);
  assert(!JSON.stringify(await portalData(guide)).includes("TEST-PRIVATE"));
  assert.equal((await portalData(pilgrim)).profile.passport, "TEST-PRIVATE");
  await updateChecklist(pilgrim, departure.id, "documents", true);
  assert.equal((await portalData(guide)).roster[0].items.documents, true);
  await assert.rejects(updateChecklist(pilgrim, "another-departure", "documents", false), { status: 403 });
  const badge = await getBadge(pilgrim, pilgrim.id);
  assert.equal((await getBadge(guide, pilgrim.id)).id, badge.id);
  assert.equal((await badgePublicKey()).d, undefined);
  assert(!JSON.stringify(JSON.parse(Buffer.from(badge.token.split(".")[1], "base64url"))).includes("TEST-PRIVATE"));
  assert.equal((await verifyBadge(guide, badge.token)).valid, true);
  await assert.rejects(verifyBadge(otherGuide, badge.token), { status: 403 });
  await revokeBadge(admin, pilgrim.id);
  await assert.rejects(verifyBadge(guide, badge.token), { status: 409 });
  assert.notEqual((await getBadge(admin, pilgrim.id, true)).id, badge.id);
  const roomId = departure.id;
  const message = { id: "message-test", body: "Rendez-vous à 9 h." };
  await sendMessage(pilgrim, roomId, message);
  await sendMessage(pilgrim, roomId, message);
  assert.equal((await listMessages(guide, roomId)).messages.length, 1);
  assert.equal((await rooms(guide)).find(row => row.id === roomId).unread, true);
  await markRoomRead(guide, roomId);
  assert.equal((await rooms(guide)).find(row => row.id === roomId).unread, false);
  const direct = roomId + "." + pilgrim.id;
  await sendMessage(guide, direct, { id: "private-test", body: "Votre rendez-vous." });
  await assert.rejects(listMessages(otherPilgrim, direct), { status: 403 });
  await assert.rejects(listMessages(otherGuide, roomId), { status: 403 });
  await deleteMessage(guide, roomId, pilgrim.id + ":" + message.id);
  assert.equal((await listMessages(pilgrim, roomId)).messages[0].body, "");
  const clientData = await portalData(client);
  assert(clientData.trips.some(row => row.id === booking.id));
  assert(clientData.trips.every(row => seed.bookings.find(item => item.id === row.id).clientId === clientId));
  await recordCommissionPayout(admin, booking.id);
  await recordCommissionPayout(admin, booking.id);
  assert.equal((await portalData(partner)).payouts.length, 1);
  console.log("PASS: MongoDB portal assignments, tenant and role isolation, private documents, checklist, ES256 badges, revocation, chat idempotency, moderation, read receipts and scoped commissions.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  const client = await getMongoClient().catch(() => null);
  await client?.close();
});
