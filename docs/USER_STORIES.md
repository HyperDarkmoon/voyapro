# VoyaPro — User stories & feature backlog

> Status snapshot: **24 October 2026**, commit `e22444b` (`dev`), plus the phase 1 backend described in [`BACKEND_PLAN.md`](BACKEND_PLAN.md).
> This document turns the five business areas into testable stories, records what already ships, and expands the roadmap with free APIs and advanced capabilities.
> The UI stays French; story IDs and technical notes are English so they match the README.

---

## 1. How to read this

### Status legend

| Marker | Meaning |
| --- | --- |
| ✅ **Done** | Implemented and usable today |
| 🟡 **Partial** | MVP exists; the gap is spelled out in the story |
| ⬜ **Planned** | Not implemented |
| 🔒 **Blocked** | Needs a decision or an external account |

### Sources of truth

1. `src/lib/domain.ts` — pricing, availability, lifecycle, refunds, invoices, stats.
2. `src/lib/store.ts` — every write action and its guards (local-first store).
3. `src/lib/types.ts` — the domain model.
4. `README.md` — API, auth, environment.
5. `docs/BLUEPRINT.md` — French functional reference (personas, rules, CRUD matrix, ERD).

### Personas

| Persona | Role | Main jobs |
| --- | --- | --- |
| **Operations manager** | Operations manager / owner | Today's occupancy, cash, priorities, pricing decisions |
| **Ines** | Booking agent | Find a client/hotel, check availability, book, collect, invoice |
| **Karim** | Finance / accountant | Payments, balances, invoices, overdue follow-up |
| **Sonia** | Partnerships manager | Agency contracts, commissions, volumes, suspensions |
| **Admin** | Seeded default administrator | Manage accounts and (soon) permissions |

### Definition of done (applies to every story)

- Business rules live in `src/lib/domain.ts` (or the server equivalent) and are reused by UI and API.
- The action is available offline, is written to the local outbox, and survives a reload.
- Validation failures return a readable French message, never a silent no-op.
- `npm run lint`, `npm run typecheck` and `npm run build` pass.
- The story is reflected in `README.md` and/or this file when it changes scope.

---

## 2. The five requested areas — where they stand

Your five areas **were documented in prose** (`docs/BLUEPRINT.md` §3 *Périmètre fonctionnel*) and **implemented as an MVP**, but they were **never written as user stories**. They are now numbered below.

| Area | Epic | Documented before? | Shipped today | Biggest gaps |
| --- | --- | --- | --- | --- |
| Reservations: add, edit, cancel, track | `BKG` | Prose + code | Full local lifecycle, availability guard, refund policy, filters, detail view | Calendar, holds/options, groups, iCal, server-side persistence |
| B2B partner agencies: add, edit, activate, track | `AGY` | Prose + code | CRUD, commission guard, contract-start rule, suspend, attached clients/bookings, stats | Contract expiry, credit limits, statements, agency portal, allotments |
| Hotels: info, prices, availability | `HTL` | Prose + code | CRUD, capacity guard, live availability, occupancy forecast, price advice | Seasonal rates, room types, block-outs, geocoding, OTA sync |
| Payments & invoices: track, history, generate | `PAY` | Prose + code | Payments, balances, auto-confirm, invoice generation, numbering, overdue, print | Real PDF, email delivery, dunning, multi-currency, PSP, credit notes |
| Clients: info + booking history | `CLI` | Prose + code | CRUD, unique email, delete guard, history, spend stats, search | Merge/dedupe, consent/GDPR, segmentation, portal, documents |

**Structural gap shared by all five:** writes are **client-side local** (`localStorage` + outbox). MongoDB only receives an **explicit snapshot** (`PUT /api/sync`) or per-collection API calls that the UI does not use yet — those APIs now require an authenticated session and tenant scope (`AUTH-06`). Moving each entity to server persistence is `PLT-05`, the prerequisite for multi-user work.

---

## 3. Epics & stories

### 3.1 Accounts & access — `AUTH`

**Today:** MongoDB `users`, scrypt hashing, JWT cookie session, `/login`, `/register`, Settings panel. Every user and domain document carries a `tenantId`; the domain APIs require a session and destructive sync/seed require `admin`. See `src/lib/server/auth/` and `docs/BACKEND_PLAN.md`.

| ID | Story | Status |
| --- | --- | --- |
| AUTH-01 | As a new team member, I want to create an account with name, email and password, so that I can access my workspace. | ✅ |
| AUTH-02 | As a returning user, I want to sign in with my email and password, so that I find my data again. | ✅ |
| AUTH-03 | As a signed-in user, I want my session to survive reloads for 7 days, so that I do not retype my password all day. | ✅ |
| AUTH-04 | As a signed-in user, I want to sign out, so that a shared device does not keep my session. | ✅ |
| AUTH-05 | As the workspace owner, I want a default admin account seeded on a fresh installation, with later accounts as operations, so that the workspace has an owner from day one. | ✅ |
| AUTH-06 | As an admin, I want domain APIs to reject anonymous callers and enforce roles, so that data is not world-writable. | ✅ |
| AUTH-07 | As a workspace owner, I want each account to see only its own workspace data, so that two companies can share the deployment safely. | 🟡 |
| AUTH-08 | As a user, I want password reset and email verification, so that I can recover access safely. | ⬜ |
| AUTH-09 | As an operator, I want login rate limiting and lockout, so that credential stuffing is impractical. | ⬜ |
| AUTH-10 | As an admin, I want to invite, deactivate and re-role teammates, so that access follows the team. | ⬜ |

**Acceptance highlights**

- **AUTH-01:** `201` + session; duplicate email `409`; password ≥ 8 chars with a letter and a digit; email normalized to lowercase.
- **AUTH-02:** unknown email and wrong password return the **same** `401` message and take comparable time (dummy scrypt hash).
- **AUTH-05:** when `users` is empty and `DEFAULT_ADMIN_ENABLED` is not `false`, the app inserts `admin@admin.com` / `admin` as `admin`; existing deployments are never seeded; the default password must be changed in production.
- **AUTH-06:** every `/api/{collection}`, `/api/sync`, `/api/bootstrap`, `/api/seed` and `/api/ai/*` call validates the session; `401`/`403` are explicit; `PUT /api/sync` and `POST /api/seed` are admin-only (`SEED_TOKEN` still allows automation); `/api/health` is public but only returns collection counts to a signed-in caller.
- **AUTH-07:** every document carries `tenantId`; server queries are always scoped; a cross-tenant read returns `404`, not `403`. **Partial:** the product still uses one default workspace (`DEFAULT_TENANT_ID = "default"`) with no workspace creation, invitation or selector, so two companies cannot yet share a deployment without a separate one.

### 3.2 Reservations — `BKG`

**Today:** `/reservations` (list + filters), `/reservations/new`, `/reservations/[id]`, `/reservations/[id]/edit`; `createBooking`, `updateBooking`, `setBookingStatus`, `cancelBooking`; rules in `validateBooking`, `availableRooms`, `allowedTransitions`, `refundQuote`.

| ID | Story | Status |
| --- | --- | --- |
| BKG-01 | As a booking agent, I want to create a reservation with client, hotel, dates, rooms and guests, so that the stay is recorded and priced consistently. | ✅ |
| BKG-02 | As a booking agent, I want the app to refuse a reservation beyond available rooms, so that I never oversell a hotel. | ✅ |
| BKG-03 | As a booking agent, I want to edit a reservation and have totals recomputed, so that a date or room change stays financially correct. | ✅ |
| BKG-04 | As a booking agent, I want the reservation to follow a controlled lifecycle (pending → confirmed → checked-in → checked-out, plus cancelled/no-show), so that invalid jumps are impossible. | ✅ |
| BKG-05 | As a booking agent, I want to cancel with an automatic refund quote (100 % ≥ 48 h, 50 % ≥ 24 h, 0 % after), so that policy is applied the same way every time. | ✅ |
| BKG-06 | As an operations manager, I want to search and filter reservations by status, hotel, client and date, so that I find the file in seconds. | ✅ |
| BKG-07 | As a finance user, I want the reservation detail to show payments and invoice, so that I can answer "what is still owed?" without switching screens. | ✅ |
| BKG-08 | As a booking agent, I want a month calendar per hotel with drag-to-extend stays, so that I can plan visually instead of reading a list. | ⬜ |
| BKG-09 | As a booking agent, I want to place a time-limited option (hold) on rooms, so that a client can decide without blocking inventory forever. | ⬜ |
| BKG-10 | As a booking agent, I want group and multi-room reservations under one reference, so that a family or a company trip stays one file. | ⬜ |
| BKG-11 | As an operations manager, I want to export/import reservations as iCal, so that stays also appear in Google Calendar and OTA calendars. | ⬜ |
| BKG-12 | As a booking agent, I want to share a quote or a deposit link with the client, so that confirmation does not require a phone call. | ⬜ |
| BKG-13 | As a booking agent, I want a waitlist per hotel/date, so that cancellations are resold immediately. | ⬜ |
| BKG-14 | As an operations manager, I want no-shows to be flagged automatically after the arrival day, so that revenue reporting stays honest. | ⬜ |
| BKG-15 | As an operations manager, I want every change to be audited (who, when, before/after), so that disputes are resolvable. | ⬜ |

**Acceptance highlights**

- **BKG-02:** availability is the **minimum free rooms across every night** of the range, excluding the booking being edited; zero free rooms returns "Complet sur ces dates…".
- **BKG-03:** editing re-runs availability and pricing; changing rooms downward below current occupancy is refused.
- **BKG-04:** `pending → checked_in` and `checked_out → cancelled` are rejected with an explicit French message.
- **BKG-05:** refund is capped at the amount actually paid; the refund is stored as a `refunded` payment and linked invoices are cancelled.
- **BKG-08:** calendar reads the same `availableRooms` selector — no second availability implementation.

**Advanced backlog**

| Feature | Why it matters | Effort | Free dependency |
| --- | --- | --- | --- |
| Availability calendar + drag | Fastest way to avoid double bookings | M | none (CSS grid) |
| Holds with expiry | Converts phone enquiries without losing inventory | S | none (cron/route handler) |
| Group bookings | B2B and family trips are one file | M | none |
| iCal export/import | Sync with Google Calendar, Booking.com-style feeds | M | `ical-generator`, `node-ical` (libs) |
| Dynamic rate plans | Weekend/season/holiday pricing | L | Nager.Date or `date-holidays` |
| Waitlist + auto-offer | Recovers cancellations | M | none |
| Quote/deposit link | Contactless confirmation | M | signed URL (existing `jose`) |
| Channel manager lite | Avoid manual OTA re-entry | XL | iCal first, API later |
| Arrival/departure board | Front-desk daily screen | S | none |
| Repeat-guest detection | Personalization and upsell | S | none |
| Concurrency guard (`version`) | Prevents lost updates when two users edit | S | none |

### 3.3 Partner agencies (B2B) — `AGY`

**Today:** `/agencies`, `/agencies/new`, `/agencies/[id]`; `saveAgency`, `setAgencyStatus`, `deleteAgency`; `agencyStats`; commission 0–50 %; activation requires a contract start date; deletion blocked when clients or bookings are attached.

| ID | Story | Status |
| --- | --- | --- |
| AGY-01 | As a partnerships manager, I want to create and edit an agency (contact, city, country, commission, contract start), so that the partner file is complete. | ✅ |
| AGY-02 | As a partnerships manager, I want commission validation between 0 % and 50 %, so that typos cannot create absurd payouts. | ✅ |
| AGY-03 | As a partnerships manager, I want to activate, suspend or keep an agency pending, so that only valid contracts can produce bookings. | ✅ |
| AGY-04 | As a partnerships manager, I want to be blocked from deleting an agency with attached clients or bookings, so that history survives. | ✅ |
| AGY-05 | As an operations manager, I want an agency detail page with volumes, revenue, commission and attached clients, so that I can judge the partnership. | ✅ |
| AGY-06 | As a partnerships manager, I want contract expiry reminders, so that no agency keeps booking on an expired contract. | ⬜ |
| AGY-07 | As a finance user, I want a credit limit and aging per agency, so that unpaid B2B debt is visible before it grows. | ⬜ |
| AGY-08 | As a finance user, I want a monthly agency statement (bookings, commission, balance) as PDF, so that invoicing is one click. | ⬜ |
| AGY-09 | As a partner, I want a read-only portal to see my bookings and statements, so that I stop asking by email. | ⬜ |
| AGY-10 | As a partnerships manager, I want negotiated rates and room allotments per agency, so that contracted volumes are enforceable. | ⬜ |
| AGY-11 | As a partnerships manager, I want a scorecard (volume, cancellation rate, payment delay, ADR), so that renewals are data-driven. | 🟡 |
| AGY-12 | As an operations manager, I want an agency ledger of invoices, payments and credit notes, so that B2B accounting reconciles. | ⬜ |

**Acceptance highlights**

- **AGY-03:** activation without `contractStart` is refused; suspension keeps existing bookings readable but blocks new ones (`validateBooking` already enforces `status === "active"`).
- **AGY-05:** stats derive from bookings only — no duplicated counters that can drift.
- **AGY-07:** credit limit is checked at booking time for `agency_credit` and shown as a warning, not a silent block.

**Advanced backlog**

| Feature | Why it matters | Effort | Free dependency |
| --- | --- | --- | --- |
| Contract file + expiry cron | Compliance | S | none |
| Credit limit + aging buckets | Cash protection | M | none |
| Monthly statement PDF | Removes manual Excel | M | `pdf-lib` |
| Agency portal (magic link) | Fewer support emails | L | `jose` signed links |
| Allotments + release rules | Real B2B contracting | L | none |
| Rate agreements per season | Margin control | M | none |
| Performance scorecard | Renewal decisions | S | `Recharts` |
| Auto-suspend on overdue | Policy enforcement | S | none |
| KYC document upload | Compliance | M | local disk / S3-compatible free tier |

### 3.4 Hotels — `HTL`

**Today:** `/hotels`, `/hotels/new`, `/hotels/[id]`; `saveHotel`, `deleteHotel`; capacity cannot shrink while stays are active or upcoming; `hotelStats`, `occupancyRate`, `occupancyForecast`, `recommendPrice`.

| ID | Story | Status |
| --- | --- | --- |
| HTL-01 | As an operations manager, I want to create and edit a hotel (address, stars, description, amenities, base price, rooms, rating), so that the catalogue is accurate. | ✅ |
| HTL-02 | As an operations manager, I want capacity reductions blocked while stays are active or upcoming, so that confirmed guests are never homeless. | ✅ |
| HTL-03 | As an operations manager, I want a hotel detail page with occupancy, revenue and forecast, so that I can steer the property. | ✅ |
| HTL-04 | As a booking agent, I want today's availability per hotel, so that I know what I can still sell. | ✅ |
| HTL-05 | As an operations manager, I want a pricing recommendation I can apply in one action, so that advice becomes revenue. | 🟡 |
| HTL-06 | As an operations manager, I want seasonal and date-range rates, so that August is not sold at February prices. | ⬜ |
| HTL-07 | As an operations manager, I want room types (single/double/suite) with their own inventory, so that availability matches reality. | ⬜ |
| HTL-08 | As an operations manager, I want to block rooms for maintenance, so that renovations are not sellable. | ⬜ |
| HTL-09 | As a booking agent, I want the hotel on a map with coordinates, so that transfers and neighbourhood questions are answered instantly. | ⬜ |
| HTL-10 | As a marketing user, I want a photo gallery and amenities filters, so that the catalogue is presentable. | ⬜ |
| HTL-11 | As a revenue manager, I want minimum-stay, closed-to-arrival and closed-to-departure rules, so that weekends are protected. | ⬜ |
| HTL-12 | As an operations manager, I want two-way iCal sync with OTAs, so that external bookings reduce my availability. | ⬜ |
| HTL-13 | As a finance user, I want cost and margin per hotel (supplier rate vs sell rate), so that I know which property earns. | ⬜ |
| HTL-14 | As a revenue manager, I want weather and holiday signals in the forecast, so that demand peaks are anticipated. | ⬜ |

**Acceptance highlights**

- **HTL-05:** the recommendation is a **proposal**; applying it updates `basePrice`, writes an outbox entry, and never rewrites past bookings.
- **HTL-06:** rates resolve by date range (most specific wins), fall back to `basePrice`, and are used by `quoteStay` on both client and server.
- **HTL-12:** iCal import is idempotent (UID + `SEQUENCE`), and imported blocks are visually distinct from owned bookings.

**Advanced backlog**

| Feature | Why it matters | Effort | Free dependency |
| --- | --- | --- | --- |
| Season/date-range rates | Core revenue lever | M | none |
| Room types + inventory | Correct availability | L | none |
| Block-outs | Maintenance reality | S | none |
| Geocoding + Leaflet map | Ops and client answers | S | Nominatim + OSM tiles |
| Distance/transfer estimate | Transfer pricing | S | OSRM demo server |
| Photo gallery | Sales quality | M | `next/image`, local files |
| Min-stay / CTA / CTD | Protect peak nights | M | none |
| iCal two-way sync | OTA coexistence | M | `node-ical` + `ical-generator` |
| Weather-aware forecast | Better pricing | S | Open-Meteo |
| Competitor rate benchmark | Market context | M | manual entry first |
| Cost & margin per hotel | Profitability | S | none |

### 3.5 Payments & invoices — `PAY`

**Today:** `/finance` (payments + invoices tabs), `/finance/invoices/[id]`; `recordPayment`, `generateInvoice`, `markInvoicePaid`, `setInvoiceStatus`; VAT 10 %, deposit 30 %, 15-day due date, `VPY-YYYY-NNNN` numbering, overdue resolution, browser print.

| ID | Story | Status |
| --- | --- | --- |
| PAY-01 | As a finance user, I want to record a payment against a reservation with method and note, so that the balance is always current. | ✅ |
| PAY-02 | As a finance user, I want overpayment refused, so that a typo cannot create negative balances. | ✅ |
| PAY-03 | As a booking agent, I want a pending reservation to confirm automatically once fully paid, so that the workflow needs no extra click. | ✅ |
| PAY-04 | As a finance user, I want to generate one invoice per reservation with hotel, nights and rooms, so that billing is traceable. | ✅ |
| PAY-05 | As a finance user, I want sequential yearly invoice numbers, so that the numbering is audit-friendly. | ✅ |
| PAY-06 | As a finance user, I want invoice statuses (draft, sent, paid, overdue, cancelled) resolved from amounts and due dates, so that nothing is manually stale. | ✅ |
| PAY-07 | As a finance user, I want to mark an invoice paid in one action, so that settlement is fast. | ✅ |
| PAY-08 | As a finance user, I want to print an invoice with company and client details, so that I can hand it over immediately. | ✅ |
| PAY-09 | As a finance user, I want a real PDF (not a browser print dialog), so that invoices can be archived and emailed unchanged. | ⬜ |
| PAY-10 | As a finance user, I want invoices and reminders emailed automatically, so that collection does not depend on memory. | ⬜ |
| PAY-11 | As a finance user, I want an aging report (0–30/31–60/61–90/90+) and dunning levels, so that overdue cash is prioritized. | ⬜ |
| PAY-12 | As a finance user, I want credit notes and cancellations as proper documents, so that corrections are auditable. | ⬜ |
| PAY-13 | As an operations manager, I want a daily cash close (expected vs counted per method), so that the till reconciles. | ⬜ |
| PAY-14 | As a finance user, I want multi-currency invoices with a frozen FX rate, so that foreign clients and partners are billed correctly. | ⬜ |
| PAY-15 | As a finance user, I want online card payment (PSP) with automatic reconciliation, so that deposits arrive without manual entry. | 🟡 |
| PAY-16 | As a finance user, I want to import a bank statement (CSV/OFX) and match transactions, so that reconciliation is minutes not hours. | ⬜ |
| PAY-17 | As a finance user, I want a payment allocation table (payment ↔ invoice), so that one payment can settle several documents. | ⬜ |

**Acceptance highlights**

- **PAY-02:** `amount > total - paid` is refused with the exact remaining balance.
- **PAY-04:** only one active invoice per booking; cancelled invoices do not block regeneration.
- **PAY-06:** `paid` wins over `overdue`; `dueAt < today` flips `sent → overdue`; `cancelled` and `draft` are never auto-changed.
- **PAY-09:** the PDF is generated server-side from stored data, includes VAT breakdown, legal mentions, invoice number and a QR code; identical bytes for the same invoice (deterministic).
- **PAY-14:** the FX rate is stored on the invoice at issue time; reprints never re-convert.
- **PAY-15:** Stripe Checkout creates a hosted session for the remaining balance; a signed webhook (`checkout.session.completed` / `async_payment_succeeded`) appends one idempotent payment, updates `booking.paid`, confirms a pending booking when fully paid and settles the invoice. Card data never reaches the server. **Partial:** Stripe cannot onboard a Tunisian entity, so real TND card collection needs a foreign entity or a local PSP (Konnect/Flouci/Paymee); without keys the endpoint answers `503` and manual payments remain the rail.

**Advanced backlog**

| Feature | Why it matters | Effort | Free dependency |
| --- | --- | --- | --- |
| Server-side PDF + QR | Archiving, sharing, legal | M | `pdf-lib`, `qrcode` |
| Email delivery | Collection automation | S | Brevo (300/day) or Resend (100/day) |
| Reminder ladder (J+3/7/15) | Cash acceleration | M | route handler + cron |
| Aging + dunning dashboard | Prioritization | S | `Recharts` |
| Credit notes | Audit correctness | M | none |
| Daily cash close | Fraud/theft prevention | S | none |
| Multi-currency + FX snapshot | Foreign clients | M | Frankfurter (ECB, no key) |
| Payment ↔ invoice allocation | Partial payments at scale | M | none |
| Bank import + matching | Hours saved monthly | L | CSV parser / `ofx-js` |
| PSP deposit link | Faster confirmation | L | Konnect / Flouci / Paymee (paid, sandbox first) |
| Receipt OCR | Less typing | M | `tesseract.js` (local, free) |
| Immutable invoice audit | Compliance | S | append-only collection |

### 3.6 Clients — `CLI`

**Today:** `/clients`, `/clients/new`, `/clients/[id]`; `saveClient`, `deleteClient`; unique email, delete blocked when bookings exist, `clientStats` (stays, nights, spend), search and filters.

| ID | Story | Status |
| --- | --- | --- |
| CLI-01 | As a booking agent, I want to create and edit a client (name, contact, city, country, type, tier, agency, notes), so that the file is usable for booking and billing. | ✅ |
| CLI-02 | As a booking agent, I want duplicate emails refused, so that one person does not become three records. | ✅ |
| CLI-03 | As an operations manager, I want deletion blocked when a client has bookings, so that history is preserved. | ✅ |
| CLI-04 | As a booking agent, I want a client page with stay history, nights and total spend, so that I can personalize the next sale. | ✅ |
| CLI-05 | As a booking agent, I want to search clients by name, email, city and agency, so that I find them while on the phone. | ✅ |
| CLI-06 | As a data owner, I want duplicate detection and merge (same phone/email/name), so that reporting is not split. | ⬜ |
| CLI-07 | As a data owner, I want consent, export and deletion (GDPR-style), so that client data is handled lawfully. | ⬜ |
| CLI-08 | As a marketing user, I want RFM/LTV segments, so that campaigns target the right clients. | ⬜ |
| CLI-09 | As an operations manager, I want loyalty tiers to update from nights/spend, so that the tier means something. | ⬜ |
| CLI-10 | As a client, I want a secure portal to see my bookings and invoices, so that I stop asking for copies. | ⬜ |
| CLI-11 | As a booking agent, I want to attach ID/passport and travel documents, so that check-in is paperless. | ⬜ |
| CLI-12 | As a data owner, I want CSV import/export with column mapping, so that migration is possible. | ⬜ |
| CLI-13 | As a booking agent, I want a no-show/incident flag, so that risky repeat bookings are visible. | ⬜ |

**Acceptance highlights**

- **CLI-02:** comparison is case-insensitive and trimmed; the message names the conflict without leaking the other client's data.
- **CLI-04:** stats are computed on read from bookings — never stored counters.
- **CLI-07:** export returns a JSON bundle (client + bookings + invoices); deletion anonymizes rather than breaks invoices.

**Advanced backlog**

| Feature | Why it matters | Effort | Free dependency |
| --- | --- | --- | --- |
| Merge/dedupe | Data quality | M | none |
| Consent + export/delete | Legal baseline | M | none |
| RFM/LTV segments | Marketing ROI | M | none |
| Loyalty automation | Retention | S | none |
| Client portal (magic link) | Fewer emails | L | `jose` |
| Document uploads | Paperless check-in | M | local disk / S3 free tier |
| CSV import/export | Migration | S | `papaparse` |
| Birthday/anniversary triggers | Repeat business | S | cron + Brevo |
| NPS survey | Service quality | S | Brevo/Resend |
| Fuzzy search | Phone-speed lookup | S | `fuse.js` |

### 3.7 Platform, offline & data — `PLT`

**Today:** `localStorage` store with `useSyncExternalStore`, outbox, service worker, `/offline`, explicit Mongo snapshot (push/restore), PWA install/update, `/api/health`.

| ID | Story | Status |
| --- | --- | --- |
| PLT-01 | As a field user, I want the app to work offline for read and write, so that a weak connection never stops the desk. | ✅ |
| PLT-02 | As a field user, I want my offline writes queued and replayed, so that nothing is lost when the network returns. | ✅ |
| PLT-03 | As an operations manager, I want explicit push/restore of the MongoDB snapshot, so that I stay in control of what leaves the device. | ✅ |
| PLT-04 | As a mobile user, I want to install the PWA and receive updates, so that it behaves like an app. | ✅ |
| PLT-05 | As a multi-user team, I want each entity persisted server-side with optimistic concurrency, so that two devices do not overwrite each other. | ⬜ |
| PLT-06 | As an auditor, I want a server-side audit log (actor, action, before/after), so that changes are attributable. | ⬜ |
| PLT-07 | As a developer, I want automated tests and CI, so that domain rules cannot regress silently. | ⬜ |
| PLT-08 | As an operator, I want backups, health checks and error monitoring, so that recovery is boring. | 🟡 |
| PLT-09 | As a user, I want conflict resolution when the same booking changed on two devices, so that data is not lost. | ⬜ |
| PLT-10 | As a developer, I want seeded demo data and reset, so that demos and QA are reproducible. | ✅ |

**Acceptance highlights**

- **PLT-02:** the outbox survives reloads, never duplicates a replayed write (idempotency key), and shows pending/synced states.
- **PLT-05:** writes send `If-Match`/`version`; a stale write returns `409` with a merge proposal instead of clobbering.
- **PLT-07:** domain unit tests cover availability, transitions, refunds, invoice totals/numbering; one Playwright smoke path covers book → pay → invoice.

---

## 4. Free APIs & integrations

All calls must go through **server route handlers** (keys never in the client), use a **3–5 s timeout**, **cache** results, and **degrade gracefully** to the local heuristics. None of them may block offline usage: the UI shows the last cached value with a "hors ligne" hint.

| Provider | Used for | Free? | Key? | Limits / notes |
| --- | --- | --- | --- | --- |
| **Open-Meteo** | Weather forecast & climate for demand/pricing and arrival alerts | Yes, non-commercial free | No | ~10k req/day fair use; cache 1–3 h; attribution required |
| **Nager.Date** | Public holidays per country/year | Yes | No | Cache per year; no SLA |
| **`date-holidays`** (npm) | Same, offline | Yes, MIT | No | Best fit for local-first; no network |
| **Frankfurter** | ECB FX rates for multi-currency invoices | Yes | No | Daily rates; freeze the rate on the invoice |
| **REST Countries** | Country/currency/flag metadata for client & hotel forms | Yes | No | Cache 24 h |
| **Nominatim (OSM)** | Geocode hotel and client addresses | Yes | No | **1 req/s max**, valid User-Agent required, cache results permanently |
| **OSM tiles + Leaflet** | Maps | Yes | No | Attribution required; use a tile proxy/cache if traffic grows |
| **OSRM demo server** | Drive time / distance for transfers | Yes (demo) | No | Not for production SLA; self-host later |
| **Brevo** | Transactional email (invoice, reminders, portal links) | Free tier 300 emails/day | Yes | Verify sender domain; keep templates in code |
| **Resend** | Alternative transactional email | Free tier 100/day | Yes | Simpler API; pick one |
| **Upstash Redis** | Rate limiting and idempotency keys | Free tier ~10k cmd/day | Yes | Only if needed beyond in-memory limits |
| **Sentry** | Error monitoring | Free tier | Yes (DSN) | Scrub PII before sending |
| **Gemini** (chosen) | Server copilot on workspace aggregates | Free tier | Yes (`GEMINI_API_KEY`) | Default `gemini-3.1-flash-lite`; aggregates only; falls back to `src/lib/ai.ts`; see `docs/BACKEND_PLAN.md` |
| **Stripe** | Online card payments (Checkout + signed webhooks) | Fees per transaction | Yes | Not available to Tunisian entities: foreign entity or local PSP required |
| **`pdf-lib` / `@react-pdf/renderer`** | Invoice & statement PDFs | Yes, MIT | No | Server-side, deterministic output |
| **`qrcode`** | QR on invoices/booking confirmations | Yes, MIT | No | Encode a verification URL, not PII |
| **`tesseract.js`** | Receipt OCR | Yes, local | No | Runs in a worker; slow on low-end phones |
| **`ical-generator` / `node-ical`** | Calendar export/import | Yes, MIT | No | Idempotent import by UID |
| **`Recharts`** | Finance/hotel charts | Yes, MIT | No | Client-only, no data leaves the app |
| **`fuse.js` / `papaparse`** | Fuzzy search / CSV | Yes, MIT | No | Bundle-size aware |

**Integration rules**

1. **Server-only.** Every key lives in `.env`; the client calls `/api/integrations/*`, never the provider.
2. **Cache.** Weather 1–3 h, holidays 1 year, FX 6 h, geocoding permanent (address-keyed). Store the fetch time and show staleness.
3. **Fallback.** If the provider fails, return `{ available: false, cached }` and keep the local heuristic result; never break a booking or invoice flow.
4. **Privacy.** No client name, email, phone or free-text note leaves the deployment. Aggregate or anonymize before any LLM call.
5. **Attribution & policy.** Nominatim/OSM require attribution and a descriptive `User-Agent`; respect 1 req/s. Open-Meteo requires attribution.
6. **Cost guard.** A per-provider daily budget counter in Mongo (or Upstash) stops runaway calls.
7. **Offline.** External results are cached locally (last known value) and clearly marked; nothing is required to complete a booking.
8. **Implemented today.** Gemini → `POST /api/ai/ask` (session, 20 questions / 10 min / user, aggregates only, local fallback). Stripe → `POST /api/payments/checkout` + `POST /api/webhooks/stripe` (hosted Checkout, HMAC signature, idempotent reconciliation). Both stay disabled until their keys are set.

**Not free / not ready — keep out of the MVP:** real card acquiring in Tunisia (Stripe does not onboard Tunisian entities; Konnect, Flouci and Paymee are paid with sandbox access), WhatsApp Business API (per-conversation pricing after the free tier), Google Maps (billing account required), paid channel managers.

---

## 5. High-impact combinations

1. **Weather + holidays → pricing:** Open-Meteo + Nager.Date feed `recommendPrice`; a sunny long weekend raises the proposal. All offline-cached.
2. **Geocoding + OSRM → transfers:** hotel coordinates give distance and drive time; transfers become a priced line item.
3. **FX snapshot + agency statements:** Frankfurter rate frozen at invoice issue; statements stay stable when the dinar moves.
4. **PDF + email + portal link:** one server action produces the invoice, emails it, and exposes it in the client portal — no attachment chaos.
5. **Aging + dunning + agency credit limit:** overdue B2B debt automatically warns the booking screen before a new credit booking is accepted.
6. **Outbox + per-entity API + audit:** offline writes replay idempotently and every change is attributable — the bridge from demo to multi-user.

---

## 6. Suggested delivery order

| Phase | Scope | Unlocks |
| --- | --- | --- |
| **P1 — Trust** | `AUTH-06` ✅, `AUTH-07` 🟡 (default workspace), `PLT-05` (bookings first), `PLT-06`, tests (`PLT-07`) | Safe multi-user use, no lost writes |
| **P2 — Money** | `PAY-09`, `PAY-10`, `PAY-11`, `PAY-12`, `PAY-17` | Invoice PDF, reminders, aging, corrections |
| **P3 — Revenue** | `HTL-06`, `BKG-08`, `BKG-09`, `HTL-05` applied | Seasonal pricing, calendar, holds |
| **P4 — Partners** | `AGY-07`, `AGY-08`, `AGY-11`, `AGY-12` | B2B control and statements |
| **P5 — Clients** | `CLI-06`, `CLI-07`, `CLI-08`, `CLI-10` | Data quality, compliance, retention |
| **P6 — Integrations** | Weather, holidays, maps, iCal, PSP sandbox | Market-aware operations |

---

## 7. Traceability (story → code)

| Area | Routes | Logic | Persistence |
| --- | --- | --- | --- |
| Reservations | `src/app/reservations/**` | `src/lib/store.ts` (`createBooking` … `cancelBooking`), `src/lib/domain.ts` (`validateBooking`, `availableRooms`, `refundQuote`) | local store + outbox; `/api/bookings` unused by UI |
| Agencies | `src/app/agencies/**` | `saveAgency`, `setAgencyStatus`, `deleteAgency`, `agencyStats` | local store + outbox |
| Hotels | `src/app/hotels/**` | `saveHotel`, `deleteHotel`, `hotelStats`, `occupancyRate`, `recommendPrice` | local store + outbox |
| Payments & invoices | `src/app/finance/**` | `recordPayment`, `generateInvoice`, `markInvoicePaid`, `resolveInvoiceStatus`, `nextInvoiceNumber` | local store + outbox |
| Clients | `src/app/clients/**` | `saveClient`, `deleteClient`, `clientStats` | local store + outbox |
| Auth | `src/app/api/auth/**`, `/login`, `/register` | `src/lib/server/auth/*` (session, guards, scrypt) | MongoDB `users`, `tenantId` |
| Sync | `/api/sync`, `/api/bootstrap`, `/api/health` | `src/lib/server/repository.ts` | MongoDB snapshot, tenant-scoped, last-write-wins |
| Online payments | `/api/payments/checkout`, `/api/webhooks/stripe` | `src/lib/server/payments/stripe.ts` | `payments`, `bookings`, `invoices`, `webhook_events` |
| Copilot | `/api/ai/ask`, `/assistant` | `src/lib/server/ai/*`, `src/lib/ai.ts` | aggregates only, nothing persisted |

---

## 8. Out of scope (for now)

- General ledger, payroll, tax filing.
- Consumer-facing booking engine and payments from the public site.
- Full channel-manager certification (Booking.com/Expedia APIs).
- Multi-tenant billing/subscriptions.
- Native mobile apps.
- Automatic bank feeds (only manual import in `PAY-16`).

---

## 9. Open decisions

1. **Tenancy model — decided:** `tenantId` from day one with `DEFAULT_TENANT_ID = "default"`. Still open: workspace creation, invitations and a selector for true multi-company sharing.
2. **Server persistence order:** bookings → payments → invoices → clients → hotels → agencies, or a generic `/api/{collection}` UI adapter?
3. **Email provider:** Brevo (larger free tier, EU) vs Resend (simpler API).
4. **PDF engine:** `pdf-lib` (full control) vs `@react-pdf/renderer` (faster templates).
5. **PSP — partially decided:** the Stripe Checkout + webhook adapter is implemented behind config. Open: use a foreign entity for Stripe TND, or add a Konnect/Flouci/Paymee adapter for the Tunisian entity?
6. **Copilot — decided:** deterministic local rules stay the default; Gemini is an optional, aggregate-only layer with a local fallback.
