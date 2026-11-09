# VoyaPro — Demo Data Injection Plan

The original counts below are planning targets. The compact dataset is now installed in both environments. See [the demo run book](DEMO_SEED.md) for the delivered counts, login locations and verified behavior. Goal: one rich, coherent
dataset that exercises every module and role, suitable for a professor demo on
the live Vercel deployment or a fresh local stack.

Related: [`UMRAH.md`](UMRAH.md), [`ROLES_PORTALS_PLAN.md`](ROLES_PORTALS_PLAN.md),
[`VERCEL.md`](VERCEL.md), `src/lib/seed.ts`, `src/lib/server/repository.ts`.

---

## 1. Goals

- Cover **every collection and every role** with realistic, internally consistent
  records (no dangling foreign keys, totals that reconcile).
- Tell one believable story: a Tunisian travel agency running normal stays,
  Umrah departures and B2B agency business, over a ~6-month window around
  "today".
- Be **idempotent and reversible**: re-running injection never duplicates; a
  reset wipes and re-seeds cleanly.
- Work both locally (Docker Mongo) and on Vercel (Atlas) via the existing
  `POST /api/seed` + `SEED_TOKEN`, or `AUTO_SEED`.

## 2. Scope — collections and target counts

| Collection | Current | Target | Notes |
| --- | --- | --- | --- |
| `users` | 1 (admin) | ~12 | admin, operations, finance, partnerships, 2 guides, 3 clients, 3 pilgrims |
| `hotels` | 7 | 10 | Tunis, Hammamet, Djerba, Sousse, Makkah, Madinah |
| `clients` | 12 | 20 | mix of individual + corporate, some with stay history |
| `agencies` | 5 | 8 | B2B partners with 0–30 % commission |
| `bookings` | 18 | 30 | lifecycle spread: confirmed, option, checked-in, completed, cancelled |
| `payments` | 17 | 28 | cash, card, Stripe, partial, refunded |
| `invoices` | 12 | 20 | paid / unpaid / overdue / cancelled |
| `expenses` | ? | 15 | categories, date range, some linked to bookings |
| `umrahDossiers` | 0 | 12 | 4 departures × 3 pilgrims, statuses spread |
| `umrahDepartures` | 0 | 4 | 2 completed, 1 travelling, 1 upcoming |
| `umrahBadges` | 0 | 12 | one per dossier |
| `umrahRooms` / `umrahMessages` | 0 | 4 rooms, ~40 msgs | group + direct threads |
| `workspace_snapshots` | 1 | 1 | single tenant snapshot |

Total target: ~180 records. Keep it small enough to seed in < 5 s.

## 3. Personas and accounts

Seed users (passwords documented in a separate, git-ignored file; never in repo):

| Email | Role | Name |
| --- | --- | --- |
| admin@voyapro.tn | admin | Admin VoyaPro |
| ops@voyapro.tn | operations | Opérations |
| finance@voyapro.tn | finance | Finance |
| partners@voyapro.tn | partnerships | Partenariats |
| guide.karim@voyapro.tn | guide | Karim (guide) |
| guide.fatma@voyapro.tn | guide | Fatma (guide) |
| client.sami@voyapro.tn | client | Sami (normal traveller) |
| client.leila@voyapro.tn | client | Leïla |
| client.youssef@voyapro.tn | client | Youssef |
| pilgrim.ahmed@voyapro.tn | pilgrim | Ahmed (linked to dossier) |
| pilgrim.maryam@voyapro.tn | pilgrim | Maryam |
| pilgrim.omar@voyapro.tn | pilgrim | Omar |

Passwords: a single shared demo password (e.g. `demo1234`) for non-admin accounts;
admin keeps its own strong password. Document in the seed output, not in git.

## 4. Narrative (coherent story)

- **Agency**: "VoyaPro Travel", Tunis. 8 partner agencies (Tunis, Sousse, Sfax,
  Paris, Lyon, Dubai, Istanbul, Cairo) with commissions 5–20 %.
- **Hotels**: 4 Tunisian (Tunis, Hammamet, Djerba, Sousse) + 2 Makkah + 2 Madinah
  + 1 Riyadh + 1 Istanbul.
- **Clients**: 20, of which 6 are also pilgrims (linked to Umrah dossiers),
  3 are corporate (linked to agencies), rest individual.
- **Bookings**: 30 over the last 4 months + next 2 months, statuses spread:
  8 completed, 10 confirmed, 4 option, 3 checked-in, 5 cancelled (with refund
  quotes exercised).
- **Payments**: 28, mix cash/card/Stripe, including 3 partial and 2 refunds.
- **Invoices**: 20, including 4 overdue, 2 cancelled, 14 paid/partial.
- **Expenses**: 15 across categories (hotel, transport, supplier, operations,
  other), some linked to bookings.
- **Umrah**: 4 departures:
  - Nov 2026 — completed (3 pilgrims)
  - Dec 2026 — travelling (3 pilgrims)
  - Jan 2027 — upcoming (3 pilgrims)
  - Feb 2027 — upcoming (3 pilgrims)
  Each departure has a guide, makkah/madinah hotels, and 3 pilgrims with visa and
  permit statuses spread (pending/approved). One dossier linked to a financial
  booking. Chat: group room per departure + 2 direct threads, ~10 messages each.

## 5. Consistency rules

- Every foreign key (`clientId`, `agencyId`, `hotelId`, `bookingId`, `guideId`,
  `dossierId`) must resolve to an existing record.
- Booking totals = sum of payments + outstanding; invoice amounts match booking.
- Refund quotes on cancelled bookings computed via the existing domain helpers.
- Umrah dossier `travellers` matches the number of linked pilgrim users.
- Badge `groupCode` matches the departure's group code; QR token verifiable.
- Dates are relative to "today" using the same `day()`/`stamp()` helpers as the
  existing seed, so the demo stays fresh.
- Currency: bookings/payments in TND; Stripe test checkout in EUR (per the demo
  account constraint).

## 6. Injection mechanism

- Extend `createSeedDatabase()` in `src/lib/seed.ts` (or add a parallel
  `createDemoSeedDatabase()`). Keep the existing one for the empty-DB fallback.
- Add a `DEMO_SEED` env flag (default `false`). When `true`, `seedDatabase` uses
  the demo dataset; when `false`, the current minimal dataset.
- Users are seeded separately in `src/lib/server/auth/users.ts` (already handles
  empty `users` collection) — extend with the demo accounts, gated by
  `DEMO_SEED=true` or a new `DEFAULT_DEMO_USERS=true`.
- Trigger options:
  1. `AUTO_SEED=true` + `DEMO_SEED=true` on first boot (empty DB).
  2. `POST /api/seed` with `x-seed-token` (for re-seeding a populated DB —
     replaces everything, since `seedDatabase` calls `replaceDatabase`).
  3. A new `npm run seed:demo` script that calls the endpoint with the token.
- Idempotency: `seedDatabaseIfEmpty` only seeds when every collection is empty;
  `seedDatabase` (via `POST /api/seed`) always replaces. Document that re-seeding
  wipes local data too — clients must re-Pull.

## 7. Local-first and offline impact

- The seed is **server-side** (MongoDB). The browser workspace is separate and
  seeded only via `Push`/`Restore` or `bootstrapDatabase`.
- After injection, a fresh browser profile has an empty local workspace; the
  professor demo should start with **Restore** from the server, or use a seeded
  browser profile.
- Plan: add a "Demo profile" export (JSON) that can be imported via Settings →
  Restore, so the demo works fully offline without a server round-trip.
- Umrah chat messages are server-authoritative and not part of the local
  snapshot.

## 8. Demo script for the professor (suggested walkthrough)

1. Open `https://voyapro.vercel.app`, sign in as `admin@voyapro.tn`.
2. Dashboard: revenue vs previous month, occupancy ring, unpaid invoices.
3. Reservations: filter by status, open a booking, capture a payment, generate
   an invoice, cancel with refund quote.
4. Finance: cash flow chart, expense categories, receivables aging, CSV export.
5. Umrah (staff): open a dossier, update visa/permit status, link a booking.
6. Sign out, sign in as `guide.karim@voyapro.tn`: see assigned departure, roster,
   badge verification, group chat.
7. Sign in as `pilgrim.ahmed@voyapro.tn`: countdown, checklist, badge with QR,
   chat with the guide.
8. Sign in as `client.sami@voyapro.tn`: own trips, invoices, payments.
9. Go offline (DevTools → Network → Offline): navigate, edit a record, reload —
   data persists; Push fails gracefully.
10. Show the service worker version stamp in `/sw.js`.

## 9. Open questions

- Demo passwords: one shared password for all demo accounts, or per-role? (Shared
  is simpler for a demo; document clearly.)
- Should the demo dataset be the **default** seed (replacing the current minimal
  one) or opt-in via `DEMO_SEED`? (Recommend opt-in, to keep tests small.)
- Chat messages in the seed: synthetic but realistic, or empty rooms? (Recommend
  a few messages per room so the chat UI is non-empty.)
- Badge QR: include a real signed token in the seed, or a placeholder? (Real
  token, so verification works in the demo.)
- Should the demo include a Stripe test checkout end-to-end? (Yes, using the
  test-mode key already configured; document the test card `4242 4242 4242 4242`.)

## 10. Files likely touched (later implementation)

- `src/lib/seed.ts` — `createDemoSeedDatabase()`.
- `src/lib/server/auth/users.ts` — demo accounts.
- `src/lib/server/repository.ts` — `DEMO_SEED` flag, `seedDatabase` selection.
- `src/app/api/seed/route.ts` — already supports replace; no change needed.
- New: `scripts/seed-demo.cjs` (calls `POST /api/seed` with the token).
- New: `docs/DEMO_SEED.md` — the professor-facing walkthrough (§8 above).
- `package.json` — add `seed:demo` script.

No code in this document; implementation starts after review.