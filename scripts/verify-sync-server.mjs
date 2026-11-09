/* Run ONLY against a disposable test database:
 * VOYAPRO_TEST_URL=http://localhost:3000 node scripts/verify-sync-server.mjs
 * Start the server with DEFAULT_ADMIN_EMAIL=offline-test@example.test,
 * DEFAULT_ADMIN_PASSWORD=offline-test-123, STRIPE_WEBHOOK_SECRET=offline-test-secret.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const origin = process.env.VOYAPRO_TEST_URL;
const runId = String(Date.now());
if (!origin)
  throw new Error(
    "Set VOYAPRO_TEST_URL explicitly to a disposable local test server.",
  );
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw new Error("Local test servers only.");
let cookie = "";
async function request(route, body, method = "POST") {
  const response = await fetch(`${origin}${route}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json();
  return { response, payload };
}
const login = await request("/api/auth/login", {
  email: "offline-test@example.test",
  password: "offline-test-123",
});
assert.equal(
  login.response.status,
  200,
  "Test account must exist in the disposable database",
);
cookie = login.response.headers.get("set-cookie").split(";")[0];
const adminCookie = cookie;
const signup = await request("/api/auth/register", {
  name: "Portal access fixture",
  email: `portal-${runId}@example.test`,
  password: "offline-test-123",
});
assert.equal(signup.response.status, 201);
assert.equal(signup.payload.user.role, "client");
const clientCookie = signup.response.headers.get("set-cookie").split(";")[0];
cookie = clientCookie;
assert.equal((await request("/api/bootstrap", undefined, "GET")).response.status, 403);
assert.equal((await request("/api/admin/accounts", undefined, "GET")).response.status, 403);
assert.equal((await request("/api/sync/auto", {})).response.status, 403);

cookie = adminCookie;
const roleChange = await request("/api/admin/accounts", {
  userId: signup.payload.user.id,
  role: "guide",
}, "PATCH");
assert.equal(roleChange.response.status, 200);
assert.equal(roleChange.payload.user.role, "guide");
cookie = clientCookie;
assert.equal((await request("/api/auth/me", undefined, "GET")).payload.user.role, "guide");
assert.equal((await request("/api/bootstrap", undefined, "GET")).response.status, 403);
cookie = adminCookie;
console.log("PASS: restricted signup, admin assignment and current-role checks on existing sessions");
const bootstrap = await request("/api/bootstrap", undefined, "GET");
assert.equal(bootstrap.response.status, 200);
const base = bootstrap.payload.database;
const first = structuredClone(base),
  second = structuredClone(base);
first.umrah = { ...first.umrah, [`test:first:${runId}`]: "one" };
second.umrah = { ...second.umrah, [`test:second:${runId}`]: "two" };
const [a, b] = await Promise.all([
  request("/api/sync/auto", { base, database: first }),
  request("/api/sync/auto", { base, database: second }),
]);
assert.equal(a.response.status, 200);
assert.equal(b.response.status, 200);
let state = (await request("/api/bootstrap", undefined, "GET")).payload
  .database;
assert.equal(state.umrah[`test:first:${runId}`], "one");
assert.equal(state.umrah[`test:second:${runId}`], "two");
const idempotent = await request("/api/sync/auto", { base, database: first });
assert.equal(
  idempotent.response.status,
  200,
  "A replay after a lost response must be idempotent",
);
assert.equal(idempotent.payload.database.umrah[`test:second:${runId}`], "two");
const conflictBase = structuredClone(state),
  ours = structuredClone(state),
  theirs = structuredClone(state);
ours.clients[0].city = `Local city ${runId}`;
theirs.clients[0].city = `Server city ${runId}`;
assert.equal(
  (await request("/api/sync/auto", { base: conflictBase, database: theirs }))
    .response.status,
  200,
);
assert.equal(
  (await request("/api/sync/auto", { base: conflictBase, database: ours }))
    .response.status,
  409,
);
state = (await request("/api/bootstrap", undefined, "GET")).payload.database;
assert.equal(state.clients[0].city, `Server city ${runId}`);
const client = {
  ...state.clients[0],
  id: `test-client-${Date.now()}`,
  email: `offline-${Date.now()}@example.test`,
};
const withClient = structuredClone(state);
withClient.clients.push(client);
assert.equal(
  (await request("/api/sync/auto", { base: state, database: withClient }))
    .response.status,
  200,
);
const clientRead = await request(`/api/clients/${client.id}`, undefined, "GET");
assert.equal(
  clientRead.response.status,
  200,
  "CRUD routes must read the same atomic snapshot",
);
const overbooked = structuredClone(withClient);
const original = overbooked.bookings[0];
const hotel = overbooked.hotels.find((row) => row.id === original.hotelId);
overbooked.bookings.push({ ...original, id: `overbooked-${runId}`, reference: `OVERBOOKED-${runId}`, status: "confirmed", rooms: hotel.roomsTotal + 1 });
assert.equal((await request("/api/sync/auto", { base: withClient, database: overbooked })).response.status, 409, "An offline merge cannot exceed hotel capacity");
const booking = state.bookings.find(
  (row) =>
    row.paid < row.total && !["cancelled", "no_show"].includes(row.status),
);
assert(booking);
const event = {
  id: `evt_test_${Date.now()}`,
  type: "checkout.session.completed",
  data: {
    object: {
      id: `cs_test_offline_${Date.now()}`,
      payment_status: "paid",
      amount_total: 100,
      currency: "eur",
      metadata: {
        tenantId: login.payload.user.tenantId,
        bookingId: booking.id,
      },
    },
  },
};
const raw = JSON.stringify(event),
  timestamp = Math.floor(Date.now() / 1000);
const signature = createHmac("sha256", "offline-test-secret")
  .update(`${timestamp}.${raw}`)
  .digest("hex");
for (let i = 0; i < 2; i++) {
  const response = await fetch(`${origin}/api/webhooks/stripe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Stripe-Signature": `t=${timestamp},v1=${signature}`,
    },
    body: raw,
  });
  assert.equal(response.status, 200);
}
state = (await request("/api/bootstrap", undefined, "GET")).payload.database;
assert.equal(
  state.payments.filter((row) => row.gatewaySessionId === event.data.object.id)
    .length,
  1,
);
assert.equal(
  state.bookings.find((row) => row.id === booking.id).paid,
  booking.paid + 1,
);
console.log(
  "PASS: real MongoDB CAS, concurrent merge, retry idempotency, conflict preservation, CRUD visibility and exactly-once Stripe reconciliation",
);
