# VoyaPro — Multi-role Portals & Umrah Passenger Features (Plan)

**Implemented.** Every phase below is shipped: role-aware routing and account
administration, guide/pilgrim/client/business portals, printable ES256 badges with
QR verification, and group/direct chat. This document keeps the original design
and decisions as the implementation reference. Scope: give each audience its own
surface, issue a per-pilgrim Umrah badge with a QR code, and add chat rooms
between pilgrims and between a pilgrim and their assigned guide.

Related docs: [`UMRAH.md`](UMRAH.md), [`USER_STORIES.md`](USER_STORIES.md),
[`BACKEND_PLAN.md`](BACKEND_PLAN.md), [`VERCEL.md`](VERCEL.md).

---

## Account administration

In **Réglages → Comptes et rôles**, an administrator can create a user or change
a non-admin user's role within the same tenant. Existing admin accounts are
protected. Public registration creates a restricted `client` account.
Existing accounts keep their stored roles. Review legacy operations accounts
before inviting external users.

| Role | Home | Access |
| --- | --- | --- |
| Admin | `/` | Staff workspace, account administration, departures and assignments |
| Operations | `/` | Staff workspace |
| Finance | `/finance` | Finance and Settings UI. Trusted staff snapshot access |
| Partnerships | `/business` | Partner KPI, clients, commission ledger and agency statement |
| Guide | `/guide` | Assigned departures, roster, badges, badge verification and chat |
| Client | `/client` | Own trips, invoices, payments and profile |
| Pilgrim | `/pilgrim` | Departure, checklist, badge, guide contact, chat and profile |

The partner role uses the existing `partnerships` identifier. The guide,
client, pilgrim and partner shells do not retrieve the staff snapshot.
Bootstrap, automatic sync, generic CRUD, booking Checkout and staff AI routes
check the current MongoDB role. An existing JWT does not override a role change.
Finance remains a trusted internal role at the snapshot boundary. Its narrower
menu does not provide record-level isolation inside the staff workspace.

Account management requires connectivity and lives outside the offline
snapshot. Offline navigation can show the portal shell using the cached account
profile. Local caches belong to the browser profile. Use separate browser
profiles for staff and external users on shared devices. A role update can
take effect on the device once it reconnects.

Run `npm run typecheck`, lint the touched files and run `npm run test:offline`
before publishing. The disposable-server runner
`scripts/verify-sync-server.mjs` covers public client signup, admin-only role
changes, current-role checks on an existing session and restricted snapshot
access. Run it against a local disposable MongoDB database using the setup in
the script header. Check an admin account and each role home on desktop and
mobile before moving the phase to production.

For a disposable fresh workspace only, set `DEMO_PORTAL_ACCOUNTS=true` and an
eight-character or longer `DEMO_PORTAL_PASSWORD` to seed guide, client and
pilgrim accounts when default-admin bootstrap creates the first user. Leave
the flag off for hosted environments. Existing installations use the admin UI.

## 1. Goal and constraints

- One codebase, one deployment, **role-aware routing**. A user sees only the
  surfaces their role allows; deep links to forbidden routes redirect to their
  own home.
- Preserve the local-first/offline model: every portal must render from
  `localStorage` and tolerate a missing network, including chat drafts.
- Keep the existing admin/business surfaces intact; add new surfaces rather than
  rewrite them.
- No real secrets committed; AI calls (if any) stay anonymised with local
  fallback.

## 2. Roles

Extend `AUTH_ROLES` in `src/lib/auth.ts`. Proposed additions:

| Role | Who | Auth source |
| --- | --- | --- |
| `admin` | Agency owner / platform admin (existing) | MongoDB `users` |
| `operations` | Agency staff handling bookings (existing) | MongoDB `users` |
| `finance` | Accounting staff (existing) | MongoDB `users` |
| `partnerships` | B2B agency managers (existing) | MongoDB `users` |
| `guide` | Umrah guide assigned to a departure | MongoDB `users` (new) |
| `client` | Paying customer (normal travel) | MongoDB `users` (new, or self-registration) |
| `pilgrim` | Umrah traveller linked to a dossier | MongoDB `users` (new, created at booking) |

Rules:
- A `pilgrim` is always attached to exactly one `UmrahDossier` (see §5).
- A `guide` is attached to one or more `UmrahDeparture`s.
- `client` and `pilgrim` are end-user roles: no access to `/finance`, `/hotels`,
  `/agencies`, `/settings` data push, or the copilot's agency aggregates.
- The session identifies the account. The server loads the current role from MongoDB for each protected request.

## 3. Portals and pages

Each portal is a route group under `src/app/`. Navigation in `app-shell.tsx`
becomes role-filtered instead of one global `MAIN_NAV`.

### 3.1 Admin / business portal (existing, refined)

Roles: `admin`, `operations`, `finance`, `partnerships`.

Routes (unchanged, but gated):
- `/` dashboard, `/reservations`, `/hotels`, `/clients`, `/agencies`, `/finance`,
  `/umrah` (staff dossier view), `/assistant`, `/settings`.
- `/settings` keeps Push/Restore for `admin` only; others read-only.

### 3.2 Business portal (agency-facing, lighter)

Role: `partnerships` (+ `admin`).

Routes:
- `/business` — agency KPIs (bookings, revenue, commissions), own client list.
- `/business/agencies/[id]` — partner agency detail and statement.
- `/business/commissions` — commission ledger and payouts.

Shares data with admin but scoped to the partner's tenant/agency.

### 3.3 Umrah guide portal

Role: `guide`.

Routes:
- `/guide` — assigned departures, group roster, today's schedule.
- `/guide/departures/[id]` — departure detail: pilgrims, hotel, transport, rites
  checklist per pilgrim, documents.
- `/guide/chat` — chat rooms for assigned departures (see §7).
- `/guide/badges/[pilgrimId]` — view/print a pilgrim's badge.

### 3.4 Client portal (normal traveller)

Role: `client`.

Routes:
- `/client` — my trips, upcoming stays, payments due, documents.
- `/client/trips/[id]` — booking detail, invoice, payment.
- `/client/profile` — personal details, password.

No agency data, no finance aggregates, no other clients.

### 3.5 Umrah client (pilgrim) portal

Role: `pilgrim`.

Routes:
- `/pilgrim` — departure countdown, checklist progress, next rites step, badge.
- `/pilgrim/badge` — printable badge with QR code (see §6).
- `/pilgrim/guide` — assigned guide contact + chat.
- `/pilgrim/chat` — group chat with fellow pilgrims of the same departure + guide.
- `/pilgrim/checklist` — preparation checklist (already exists on `/umrah`, to be
  split out per pilgrim).
- `/pilgrim/profile` — personal details, emergency contact, passport/visa.

## 4. Routing and access control

- Add a client-side role gate in `app-shell.tsx`: filter `MAIN_NAV` by a
  `navForRole(role)` map; unknown/forbidden routes redirect to the role's home.
- Server-side: extend `requireRole` usage in route handlers; add a new helper
  `requireSelfOrRole` for pilgrim-scoped resources (a pilgrim may read only their
  own dossier).
- RoleGate handles client navigation. Protected handlers and portal pages enforce server checks.
- Deep-link protection: `/finance` for a `pilgrim` → redirect to `/pilgrim`.

## 5. Data model additions

Extend `src/lib/types.ts` and `src/lib/server/repository.ts`. All new collections
are part of `workspace_snapshots`? No — these are **server-authoritative** identity
and group data, not local-first domain data. They live in Mongo only, fetched via
API, with an offline cache in `localStorage` for read-only display.

New entities:

```text
User (extended)
  + role: AuthRole (now includes guide/client/pilgrim)
  + linkedPilgrimId?: ID
  + linkedDepartureIds?: ID[]   (guides)

UmrahDossierAccess (new, server only, references UmrahRegistration.id)
  + tenantId, dossierId, pilgrimUserId, departureId
  + guideId?: ID
  + groupCode: string            (e.g. "UMR-2026-042")
  + badgeId: ID
  + emergencyContact: { name, phone, relation }
  + passport: { number, expiry, nationality } (restricted projection)
  + visa: { number, issuedAt, expiresAt } (restricted projection)

UmrahDeparture (new)
  id, reference, packageName, departureDate, returnDate,
  makkahHotel, madinahHotel, guideId, pilgrimIds[], status

UmrahBadge (new)
  id, dossierId, pilgrimName, groupCode, departureDate, qrPayload, issuedAt, revokedAt?

UmrahMessage (new)
  id, roomId, authorId, authorRole, authorName, body, createdAt, readBy[]

UmrahRoom (new)
  id, type: "group" | "guide", departureId, memberIds[], createdAt
```

QR payload: a signed, short-lived token containing `{ badgeId, dossierId, groupCode }`
signed by a dedicated asymmetric private key on the server. The guide app can verify the signature offline using the public key. Payload stays
PII-light: no passport numbers, no phone.

The admin creates assignments in MongoDB. Resolve ownership and tenant from
those assignments before serving portal data. Passport and visa identifiers
stay in the restricted server record. Offline UI may cache a minimal
account-scoped projection, such as readiness status and the itinerary.

## 6. Umrah client badge + QR

- Route `/pilgrim/badge` renders a printable card: agency logo, pilgrim name,
  group code, departure/return dates, hotels, emergency contact phone, QR code.
- QR encodes the signed token (§5). Verification endpoint
  `POST /api/umrah/badges/verify` returns the badge + dossier summary for a guide
  scanning it.
- Badge is generated at dossier confirmation and stored as `UmrahBadge`; re-issue
  creates a new badge and revokes the old one (`revokedAt`).
- Offline: the badge image/QR is cached by the service worker once viewed; the
  verification token can be checked locally with a public key. Current revocation status requires an online check.
- Print: CSS `@media print` hides chrome; a "Télécharger / Imprimer" button.

QR library: a client-side generator (e.g. `qrcode`) added to dependencies; no
server round-trip needed for rendering.

## 7. Chat rooms

Two room types, both backed by `UmrahRoom` + `UmrahMessage`:

1. **Group room** — one per departure; members = all pilgrims of that departure +
   the assigned guide. Pilgrims see only their own departure's room.
2. **Guide room** — one per pilgrim↔guide pair (or folded into the group room with
   a `@guide` mention). Recommended: keep group room only, plus a direct-message
   thread per pilgrim for private questions. Simpler data model: `type: "group" |
   "direct"`.

API:
- `GET  /api/umrah/rooms` — rooms the caller can see.
- `GET  /api/umrah/rooms/[id]/messages?since=<cursor>` — paginated, cursor-based.
- `POST /api/umrah/rooms/[id]/messages` — send (rate-limited per user).
- `POST /api/umrah/rooms/[id]/read` — mark read.

Real-time: start with **polling** (every 5 s while the tab is visible) to stay
serverless-friendly and offline-tolerant; upgrade to SSE or a managed realtime
provider later if needed. Offline: queue outgoing messages in `localStorage`
(`voyapro.umrah.outbox`) and flush on reconnect, mirroring the existing sync
outbox pattern.

Moderation: guides can delete messages in their rooms; admins anywhere. Rate
limit: 30 messages / 5 min per user per room (in-memory, best-effort, same as
the copilot guard).

PII: messages are stored server-side (not local-first) because they are shared;
they must never contain passport numbers or payment data — enforce a max length
and a basic filter, and document the rule.

## 8. Offline and PWA impact

- New portals reuse the existing service worker; add their routes to the precache
  list so they render offline.
- Chat drafts and the outbox live in `localStorage`; reads use a cached snapshot.
- Badge verification token can be validated offline by the guide app.
- No change to `Push`/`Restore`: identity/group/chat data is server-authoritative
  and not part of the local workspace snapshot.

## 9. Delivery phases (shipped)

1. **Roles & routing** — `AUTH_ROLES` includes `guide`/`client`/`pilgrim`,
   role-aware nav, redirects, guards, admin account management.
2. **Umrah guide portal** — assigned departures, today's programme, roster,
   per-pilgrim checklist progress, badge view and badge verification.
3. **Umrah client portal** — departure, preparation checklist, badge, guide
   contact, chat and profile.
4. **Badge + QR** — ES256-signed token, printable card, online verification and
   offline signature validation with a cached public key.
5. **Chat** — group and direct rooms, cursor pagination, 5-second polling,
   offline outbox, read receipts, moderation and rate limits.
6. **Business portal** — agency KPI, attached clients and commission ledger.
7. **Normal client portal** — trips, invoices, payments and profile.
8. **Hardening** — role/deep-link tests, offline role coverage, MongoDB
   verification (`scripts/verify-portals.cjs`).

All phases are reachable from the role homes and are merged to production.
`npm run test:offline` covers role boundaries; `verify-portals.cjs` covers tenant
and role isolation, badges, chat and commissions against a disposable MongoDB.

## 10. Decisions and remaining questions

Decided:
- Public signup creates a restricted client. An admin alone assigns guide,
  pilgrim, partner and staff roles.
- One guide per departure (`guideId`). Multiple guides with a lead guide is a
  future extension.
- The QR payload is the signed token only. Guides scan the image or paste the
  token; there is no short manual code.
- The pilgrim portal is separate from the staff `/umrah` page.
- Chat uses 5-second polling while the tab is visible, with an offline outbox.

Still open:
- Chat retention: keep messages indefinitely, or archive after departure + 90
  days?
- Per-message push notifications and SSE/WebSocket upgrades.

## 11. Files touched (implemented)

- `src/lib/auth.ts` — roles, labels.
- `src/lib/server/auth/users.ts` — seed/guards.
- `src/lib/server/auth/guards.ts` — `requireSelfOrRole`.
- `src/lib/types.ts` — new entities.
- `src/lib/server/repository.ts` — collections + CRUD.
- `src/components/app-shell.tsx` — role-filtered nav, redirects.
- `src/app/(portals)/...` — new route groups.
- `src/app/api/umrah/...` — badge, rooms, messages endpoints.
- `public/sw.js` — precache new routes.
- `docs/UMRAH.md` — update data model section.

All phases are implemented. Run `npm run typecheck`, `npm run lint`, `npm run test:offline` and `scripts/verify-portals.cjs` before changing portal permissions. Portal collections are server-authoritative and must be backed up with `workspace_snapshots` and `users`.
