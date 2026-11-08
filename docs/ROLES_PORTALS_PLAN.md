# VoyaPro — Multi-role Portals & Umrah Passenger Features (Plan)

Planning document only. **No code yet.** Scope: give each audience its own surface,
issue a per-pilgrim Umrah badge with a QR code, and add chat rooms between pilgrims
and between a pilgrim and their assigned guide.

Related docs: [`UMRAH.md`](UMRAH.md), [`USER_STORIES.md`](USER_STORIES.md),
[`BACKEND_PLAN.md`](BACKEND_PLAN.md), [`VERCEL.md`](VERCEL.md).

---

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
- Role is carried in the JWT (`role` claim) and re-checked server-side via
  `requireRole`.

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
- Middleware (`src/middleware.ts` if added) can do the coarse redirect; fine-grained
  checks stay in handlers and components.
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

UmrahDossier (existing UmrahRegistration) — add:
  + guideId?: ID
  + groupCode: string            (e.g. "UMR-2026-042")
  + badgeId: ID
  + emergencyContact: { name, phone, relation }
  + passport: { number, expiry, nationality }
  + visa: { number, issuedAt, expiresAt }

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
signed with `AUTH_SECRET` (or a dedicated `BADGE_SECRET`), so a scanned badge can be
verified offline by the guide's app without a network round-trip. Payload stays
PII-light: no passport numbers, no phone.

## 6. Umrah client badge + QR

- Route `/pilgrim/badge` renders a printable card: agency logo, pilgrim name,
  group code, departure/return dates, hotels, emergency contact phone, QR code.
- QR encodes the signed token (§5). Verification endpoint
  `POST /api/umrah/badges/verify` returns the badge + dossier summary for a guide
  scanning it.
- Badge is generated at dossier confirmation and stored as `UmrahBadge`; re-issue
  creates a new badge and revokes the old one (`revokedAt`).
- Offline: the badge image/QR is cached by the service worker once viewed; the
  verification token can be checked locally by the guide app using the shared secret.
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

## 9. Delivery phases

1. **Roles & routing** — extend `AUTH_ROLES`, role-aware nav, redirects, guards.
   Add `guide`/`client`/`pilgrim` to the seed user creation.
2. **Umrah guide portal** — departures, roster, rites checklist per pilgrim.
3. **Umrah client portal** — countdown, checklist, badge, guide contact.
4. **Badge + QR** — generation, print, verification endpoint, offline validation.
5. **Chat** — rooms, messages, polling, outbox, moderation, rate limits.
6. **Business portal** — agency KPIs and commission ledger (can ship in parallel).
7. **Normal client portal** — trips, invoices, profile.
8. **Hardening** — role tests, deep-link protection, offline verification.

Each phase is one revertable commit on `dev`, then merged to `master` for
production, per the existing workflow.

## 10. Open questions

- Self-registration for `client`/`pilgrim`: open signup with email verification,
  or agency-created accounts only? (Current app has `/register`.)
- One guide per departure, or many guides per departure with a lead guide?
- Chat retention: keep messages indefinitely, or archive after departure + 90 days?
- Badge QR: signed token only, or also a short human-readable code for manual
  entry?
- Should the pilgrim portal reuse the existing `/umrah` page or be a separate
  `/pilgrim` route? (Recommend separate, to keep staff and pilgrim UX apart.)
- Real-time: polling first, or invest in SSE/WebSocket now? (Recommend polling
  first; serverless-friendly.)

## 11. Files likely touched (for later implementation)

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

No code in this document; implementation starts after review of this plan.