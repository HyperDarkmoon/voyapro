# Implementation Prompt — Multi-role Portals, Umrah Badge & Chat

> **Status: implemented.** All eight phases were delivered on `dev` and merged to
> production. Keep this document as the reusable implementation checklist.

Use this prompt to drive the implementation of `docs/ROLES_PORTALS_PLAN.md`.
Work in small, revertable commits on `dev`, one phase per commit, then merge to
`master` for production (see `docs/VERCEL.md`).

---

## Context you must read first

- `docs/ROLES_PORTALS_PLAN.md` — the plan (roles, portals, badge, chat, phases).
- `docs/UMRAH.md` — Umrah data model and APIs.
- `docs/BACKEND_PLAN.md` — auth, workspaces, Stripe, Gemini decisions.
- `docs/VERCEL.md` — hosting, env vars, serverless caveats.
- `src/lib/auth.ts` — current roles (`admin`, `operations`, `finance`,
  `partnerships`).
- `src/lib/server/auth/guards.ts`, `src/lib/server/auth/users.ts`,
  `src/lib/server/auth/session.ts` — auth flow.
- `src/components/app-shell.tsx` — sidebar nav (`MAIN_NAV`, `MOBILE_NAV`).
- `src/lib/types.ts` — domain types, `UmrahRegistration`.
- `src/lib/server/repository.ts` — Mongo collections, `seedDatabase`.
- `src/app/umrah/page.tsx`, `src/features/umrah/umrah-studio.tsx`.

## Constraints (non-negotiable)

- French UI, mobile-first PWA, local-first/offline behaviour preserved.
- One revertable commit per phase on `dev`; push after each.
- No real secrets committed; `.env*` stays ignored.
- AI calls (if any) keep local fallback and never receive names, emails, phones
  or booking refs.
- Server-authoritative data (identity, groups, chat) lives in Mongo only and is
  never part of the local workspace snapshot.
- Every new route is gated server-side via `requireRole` (or `requireSelfOrRole`
  for pilgrim-scoped resources); client-side redirects are UX only.
- Typecheck (`npm run typecheck`) must pass before each commit; run `npm run lint`
  on touched files.

## Phase 1 — Roles and routing

Admin assignment is mandatory for privileged and pilgrim roles. Public signup
creates a restricted client. See the [Phase 1 operating notes](ROLES_PORTALS_PLAN.md#phase-1-delivery-and-administration).

1. Extend `AUTH_ROLES` in `src/lib/auth.ts` with `guide`, `client`, `pilgrim`.
   Add labels: `guide: "Accompagnateur"`, `client: "Client"`,
   `pilgrim: "Pèlerin"`.
2. Update `src/lib/server/auth/users.ts`: seed demo accounts for the three new
   roles when the `users` collection is empty (gated by an env flag, default off
   in production).
3. Add `requireSelfOrRole` to `src/lib/server/auth/guards.ts`: a pilgrim may read
   only resources linked to their own dossier; admins/guides see all.
4. In `src/components/app-shell.tsx`, replace the single `MAIN_NAV` with a
   `navForRole(role)` map and filter items by role. Add role homes:
   - admin/operations → `/`
   - finance → `/finance`
   - partnerships (agency partner) → `/business`
   - guide → `/guide`
   - client → `/client`
   - pilgrim → `/pilgrim`
5. Add a client-side redirect in `src/app/page.tsx` (and a small `RoleGate`
   component) so forbidden deep links bounce to the role home.
6. Commit: `feat(auth): add guide, client and pilgrim roles with role-aware nav`.

## Phase 2 — Umrah guide portal

1. Create route group `src/app/guide/` with pages:
   - `/guide` (assigned departures, roster, today's schedule)
   - `/guide/departures/[id]` (pilgrims, hotels, transport, rites checklist,
     documents)
   - `/guide/chat` (rooms for assigned departures)
   - `/guide/badges/[pilgrimId]` (view/print badge)
2. Add `UmrahDeparture` type + repository CRUD (admin creates, guide reads
   assigned).
3. Extend `UmrahRegistration` with `guideId`, `groupCode`, `badgeId`,
   `emergencyContact`, `passport`, `visa`.
4. Commit: `feat(guide): add the Umrah guide portal`.

## Phase 3 — Umrah client (pilgrim) portal

1. Create `src/app/pilgrim/`:
   - `/pilgrim` (countdown, checklist progress, next rite step, badge)
   - `/pilgrim/badge`, `/pilgrim/guide`, `/pilgrim/chat`,
     `/pilgrim/checklist`, `/pilgrim/profile`
2. Split the existing `/umrah` preparation checklist so a pilgrim sees only
   their own dossier; staff keep the full view.
3. Commit: `feat(pilgrim): add the Umrah pilgrim portal`.

## Phase 4 — Badge + QR

1. Add `UmrahBadge` type and `POST /api/umrah/badges/issue`,
   `POST /api/umrah/badges/verify`.
2. Generate badge at dossier confirmation; re-issue revokes the old one.
3. Render a printable card on `/pilgrim/badge` with QR (client-side generator,
   e.g. `qrcode`). QR payload = signed token `{ badgeId, dossierId, groupCode }`
   using a dedicated asymmetric private key. No PII in payload.
4. Offline verification: guide app validates the signature with a public key. The online endpoint also checks revocation.
5. Add badge routes to the service worker precache list in `public/sw.js`.
6. Commit: `feat(umrah): add pilgrim badge with QR and offline verification`.

## Phase 5 — Chat rooms

1. Add `UmrahRoom` and `UmrahMessage` types and repository CRUD.
2. Endpoints: `GET /api/umrah/rooms`, `GET /api/umrah/rooms/[id]/messages`,
   `POST /api/umrah/rooms/[id]/messages`, `POST /api/umrah/rooms/[id]/read`.
3. Room types: `group` (one per departure) and `direct` (pilgrim↔guide).
4. Client: polling every 5 s while visible; drafts + outbox in
   `localStorage` (`voyapro.umrah.outbox`) flushed on reconnect.
5. Rate limit: 30 messages / 5 min per user per room (in-memory, best-effort).
6. Moderation: guides delete in their rooms; admins anywhere.
7. Add chat routes to SW precache.
8. Commit: `feat(umrah): add pilgrim and guide chat rooms`.

## Phase 6 — Business portal

1. Create `src/app/business/` with `/business`, `/business/agencies/[id]`,
   `/business/commissions`.
2. Scope all queries to the caller's agency/tenant.
3. Commit: `feat(business): add the agency business portal`.

## Phase 7 — Normal client portal

1. Create `src/app/client/` with `/client`, `/client/trips/[id]`,
   `/client/profile`.
2. Commit: `feat(client): add the normal traveller portal`.

## Phase 8 — Hardening

1. Role-based deep-link protection tests.
2. Offline verification of new portals (add to `scripts/verify-offline.cjs`).
3. Update `docs/UMRAH.md` data model section.
4. Commit: `test(portals): add role and offline coverage`.

## Constraints checklist (verify before each commit)

- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` clean on touched files.
- [ ] No secrets in the diff (`git diff -- .env*`).
- [ ] New routes return 401/403 for forbidden roles (manual check).
- [ ] Offline reload of a new portal renders from cache.
- [ ] Commit message follows `type(scope): description`.

## After all phases

- Merge `dev` → `master` (worktree + push) to deploy to Vercel.
- Update `docs/VERCEL.md` §0 with any new env vars (e.g. `BADGE_SECRET`).
- Update `HANDOFF.md` with the new surfaces and verified behaviour.