# VoyaPro

**Travel operations, under control** — a mobile-first PWA for managing bookings, hotels, clients, B2B agencies, payments and invoices, with a local analytics copilot and full offline mode.

> **Local-first** demo: data lives in the browser and the app stays usable offline. A Next.js + MongoDB backend is included for persistence and explicit sync, with no mandatory server dependency.
>
> Full blueprint (French): [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md)
> User stories, status and backlog: [`docs/USER_STORIES.md`](docs/USER_STORIES.md)
> Backend plan — auth, workspaces, Stripe, Gemini: [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md)

---

## Overview

| Module | What you can do |
| --- | --- |
| **Home** | Track monthly revenue, occupancy, arrivals/departures, unpaid invoices and priority signals |
| **Bookings** | Create, edit, confirm, check in/out, cancel with refund, collect payment, invoice |
| **Hotels** | Manage the catalogue, rates, capacity, availability and forecasts |
| **Clients** | Profiles, contact details, loyalty, agency, stay history and spending |
| **B2B agencies** | Contracts, commissions, activation/suspension, volumes and portfolio |
| **Finance** | Payments, balances, invoice statuses, printable invoice, visual reminders |
| **Copilot** | Local chat with optional Gemini, 7/30-day forecasts, actionable pricing advice, cancellation risk |
| **Settings** | Account & session, PWA install, service worker status, storage, JSON export, MongoDB backend, reset |

---

## Stack

- **Next.js 16.4** (App Router, Turbopack, typed routes)
- **React 19.3** + **strict TypeScript**
- **Tailwind CSS v4** (CSS tokens, custom utilities)
- **PWA**: manifest, hand-written service worker, full-screen offline experience
- **Data**: `localStorage` + reactive store via `useSyncExternalStore`
- **Backend**: Next.js route handlers + **MongoDB 7** (official `mongodb` driver, Zod validation)
- **Auth**: custom credentials accounts, `scrypt` hashing, signed JWT session cookie (`jose`)
- **Infrastructure**: Docker Compose (app, MongoDB, Mongo Express), Next.js `standalone` image
- **AI**: deterministic local heuristics, plus an optional Gemini layer on server-side aggregates (no client PII)
- **Currency / language**: TND, `fr-FR`, French UI

---

## Getting started

### App only (local-first)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app works without a backend; **Settings → Backend & synchronization** simply reports MongoDB as offline.

### App + local MongoDB

```bash
docker compose up -d mongo mongo-express
npm run dev
```

The app defaults to `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` with the `voyapro` database. To customize credentials, copy `.env.example` to `.env` (ignored by Git) and adjust the variables.

- MongoDB: `localhost:27017`
- Mongo Express: [http://localhost:8081](http://localhost:8081) — `admin` / `voyapro_admin`

Sign in through `/login` with the seeded administrator (`admin@admin.com` / `admin`) or create an account at `/register`; protected API routes need that session cookie. Change the admin password before exposing the stack.

### Full Docker stack

```bash
docker compose up --build -d
```

- App: [http://localhost:3000](http://localhost:3000)
- Mongo Express: [http://localhost:8081](http://localhost:8081)
- Logs: `docker compose logs -f app`
- Port `3000` already in use: change `APP_PORT` in `.env` (for example `3001`) and restart Compose
- Stop: `docker compose down` (the `mongo_data` volume is kept)
- Destructive reset: `docker compose down -v`

The production image uses `output: "standalone"` and a multi-stage build. The `app` service waits for MongoDB to become `healthy`, then the server seeds MongoDB with the demo dataset on startup when every domain collection is empty (`AUTO_SEED=true`, the default). Existing data is never overwritten, and `GET /api/bootstrap` repeats the check.

### One-command launch

The helper scripts build and start MongoDB, Mongo Express and the Next.js app (UI + API in the same container). On first run they copy `.env.example` to `.env`, start Docker Desktop when possible, wait until `/api/health` answers, then print the URLs and optionally open the app.

**Windows (PowerShell):**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1

# reuse the image, skip the browser, follow the app logs
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 -NoBuild -NoBrowser -FollowLogs
```

**macOS / Linux:**

```bash
./scripts/start.sh

# reuse the image, skip the browser, follow the app logs
./scripts/start.sh --no-build --no-browser --logs
```

**Stop:**

```powershell
# Windows - keep the MongoDB data
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1

# Windows - destructive reset (prompts for confirmation)
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1 -RemoveData
```

```bash
# macOS / Linux - keep the MongoDB data
./scripts/stop.sh

# macOS / Linux - destructive reset (prompts for confirmation)
./scripts/stop.sh --remove-data
```

Requirements: Docker Desktop (Windows/macOS) or Docker Engine with Compose v2 (Linux). The scripts honor `APP_PORT`, `MONGO_PORT`, `MONGO_EXPRESS_PORT` and the credential variables from your shell or `.env`.

### Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm start          # standalone server after build (required to test the SW)
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm run icons      # regenerate PWA icons (public/icons + src/app/icon.png)
```

`npm run build` also runs `postbuild` to copy `public/` and the build assets into `.next/standalone`. `npm start` serves that bundle and reads the `PORT` variable (default `3000`).

---

## Testing offline mode

The service worker is **disabled in development** so it does not interfere with HMR.

```bash
npm run build
npm start
```

1. Open `http://localhost:3000` and browse a few pages.
2. DevTools → **Application → Service workers** → check **Offline**.
3. Reload: the app remains usable and writes are queued.
4. Open a page you have never visited, or `/offline`: the full-screen offline experience appears (network state, local data snapshot, quick links, sync queue). Its assets are precached with the shell.
5. Go back online: the sync log marks queued operations as “synced”.

Installation is available from the browser menu (or Share → **Add to Home Screen** on iOS).

---

## Demo data

On first launch, the local database is filled with:

- 7 hotels (Tunis, Sousse, Hammamet, Djerba…)
- 5 partner agencies (active, pending, suspended)
- 12 clients (individuals and companies)
- 18 bookings spread around today’s date
- Consistent payments and invoices (paid, sent, overdue)

Reset: **Settings → Reset demo** (confirmation required). Export: **Export as JSON**. On the server, MongoDB is seeded with the same dataset at startup when the workspace is empty (and `GET /api/bootstrap` repeats the check); **Settings → Backend & synchronization** then lets you push (admin) or restore (any signed-in user) the snapshot.

---

## Business rules at a glance

- **10% VAT**, rate frozen at booking time, amounts in TND.
- Availability is calculated night by night; options hold rooms.
- Lifecycle: option → confirmed → in progress → completed, with controlled cancellation/no-show.
- Cancellation refund: **100%** more than 48 h before arrival, **50%** between 24 h and 48 h, **0%** afterwards.
- Payments are capped at the outstanding balance; full payment confirms an option.
- At most one active invoice per booking; numbering `VPY-YYYY-NNNN`, due date D+15.
- An agency can only be activated with a contract; suspension blocks new bookings.
- Deletions are protected when an entity is referenced (archive/suspend instead).

Full detail, ERD and CRUD matrix: [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md).

---

## Architecture

```text
src/
  app/                 App Router routes
    api/               backend: health, bootstrap, sync, seed, CRUD, auth, AI, payments, webhooks
    reservations/      list, create, detail, edit
    hotels/            list, create, detail
    clients/           list, create, detail
    agencies/          list, create, detail
    finance/           payments, invoices, printable invoice
    assistant/         copilot
    settings/          settings
    offline/           full-screen offline experience
  components/          shell, UI kit, icons, PWA, backend panel
  features/            domain views
  lib/
    types.ts           domain model
    domain.ts          pricing, availability, transitions, KPIs
    store.ts           CRUD, business actions, persistence, outbox
    seed.ts            demo data
    ai.ts              forecasts, pricing, risks, assistant
    api.ts             backend HTTP client
    server/
      auth/            scrypt users, session JWT, route guards
      ai/              Gemini client, aggregates, in-memory rate limit
      payments/        Stripe Checkout, signatures, reconciliation
      tenant.ts        default workspace id
      mongo.ts         cached MongoDB connection
      schemas.ts       Zod validation for entities and snapshots
      repository.ts    tenant-scoped reads/writes, indexes, seed, sync
      http.ts          no-store JSON responses
public/
  sw.js                service worker
  icons/               generated PWA icons
scripts/
  generate-icons.mjs   icon generation
  prepare-standalone.mjs  assets for `npm start`
docs/
  BLUEPRINT.md         functional and technical reference
  USER_STORIES.md      epics, stories, status, free APIs and backlog
Dockerfile             Next.js standalone image
docker-compose.yml     app + MongoDB + Mongo Express
.env.example           local / Docker variables
```

### Local store

```text
UI → business action → validation → immutable mutation
   → outbox log → localStorage → subscriber notification → re-render
```

Store functions return `Result<T>` (`{ ok: true, data }` or `{ ok: false, error }`), which makes it possible to replace the local layer with an API without rewriting the views.

---

## MongoDB backend

The backend is embedded in Next.js as **route handlers**: there is no second server to deploy. The official `mongodb` driver manages the collections, Zod validates entities and snapshots, and indexes enforce integrity (client emails, booking references, invoice numbers, foreign keys). Every account and document carries a `tenantId`, and each query is scoped to the caller's workspace.

```text
Browser (local source)                     Next.js server
┌─────────────────────────┐   PUT /api/sync   ┌──────────────────┐
│ localStorage            │ ────────────────▶ │ MongoDB          │
│ store + business rules  │ ◀──────────────── │ collections      │
└─────────────────────────┘ GET /api/bootstrap└──────────────────┘
        │
        └── Settings → Backend & synchronization
```

Synchronization is **explicit and intentional**: **Push** replaces the MongoDB snapshot with the local database, **Restore** replaces the local database with the latest MongoDB snapshot. There is no automatic exchange and no silent migration.

### Collections

`clients`, `agencies`, `hotels`, `bookings`, `payments`, `invoices`, `outbox` — `voyapro` database. Plus `users` for accounts, which is deliberately excluded from the generic `/api/{collection}` routes.

### API

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | MongoDB ping; collection counts and feature flags only when signed in (503 when unavailable) |
| `GET` | `/api/bootstrap` | session | Full workspace snapshot; auto-seed when all collections are empty |
| `PUT` | `/api/sync` | **admin** | Replace the server snapshot — body `{ "database": { ... } }` |
| `POST` | `/api/seed` | **admin** or `SEED_TOKEN` | Reset the demo dataset |
| `GET` / `POST` | `/api/{collection}` | session | List / create |
| `GET` / `PATCH` / `DELETE` | `/api/{collection}/{id}` | session | Read / partial update / delete |
| `POST` | `/api/ai/ask` | session | Gemini answer from workspace aggregates; `503` when unconfigured |
| `POST` | `/api/payments/checkout` | session | Create a Stripe Checkout Session for a booking balance |
| `GET` | `/api/payments/checkout?sessionId=...` | session | Retrieve a Checkout Session status |
| `POST` | `/api/webhooks/stripe` | Stripe signature | Record paid sessions idempotently |
| `POST` | `/api/auth/register` | public | Create an account and start a session |
| `POST` | `/api/auth/login` | public | Verify credentials and start a session |
| `POST` | `/api/auth/logout` | public | Clear the session cookie |
| `GET` | `/api/auth/me` | public | Current user, or `{ "user": null }` |

Examples:

```bash
curl http://localhost:3000/api/health

# Sign in first, then reuse the cookie for protected routes
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -c cookies.txt \
  -d '{"email":"admin@admin.com","password":"admin"}'

curl -b cookies.txt http://localhost:3000/api/bootstrap > snapshot.json
curl -b cookies.txt -X POST http://localhost:3000/api/seed
```

`AUTO_SEED=false` disables both the startup seed and the bootstrap auto-seed. If `SEED_TOKEN` is set, `POST /api/seed` also accepts `x-seed-token` or an `Authorization: Bearer` header, which lets automation seed without an admin session.

### Accounts & authentication

Accounts live in the `users` collection: unique lowercase email, Node `scrypt` password hash (no plaintext, no external auth provider), role, `tenantId` and creation date.

On a fresh database (empty `users` collection) the app seeds a default administrator from `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` (defaults: `admin@admin.com` / `admin`). Seeding is skipped whenever at least one user already exists, so existing deployments never receive a well-known account. Every following account gets the `operations` role.

```bash
DEFAULT_ADMIN_ENABLED=true
DEFAULT_ADMIN_EMAIL=admin@admin.com
DEFAULT_ADMIN_PASSWORD=admin
DEFAULT_ADMIN_NAME=Admin VoyaPro
```

> ⚠️ `admin` is a development password. Set a strong `DEFAULT_ADMIN_PASSWORD` (or `DEFAULT_ADMIN_ENABLED=false`) before exposing the stack, and change it in **Settings → Compte** after the first login.

Sessions are stateless signed JWTs (`HS256`, 7 days) stored in an httpOnly `voyapro_session` cookie with `SameSite=Lax`. `AUTH_COOKIE_SECURE=true` is required when the app is served over HTTPS. `AUTH_SECRET` signs the tokens and must be replaced with a long random value outside local development.

```bash
# Log in with the seeded administrator and reuse the session cookie
curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@admin.com","password":"admin"}'

# Register a team account (email must be unique, password >= 8 chars with a letter and a digit)
curl -i -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"name":"Nadia Trabelsi","email":"nadia@example.tn","password":"voyapro2026"}'

curl http://localhost:3000/api/auth/me -b cookies.txt
curl -X POST http://localhost:3000/api/auth/logout -b cookies.txt
```

Status codes: `201` on registration, `200` on login, `400` for invalid payloads, `409` for an already used email, `401` for wrong credentials, `503` when MongoDB is unreachable.

The UI exposes `/register`, `/login`, the account panel in **Settings**, and login/logout shortcuts in the sidebar and mobile menu. The local-first app remains fully usable without an account.

> 🔒 **Workspace security:** all domain routes require a session and are scoped to the caller's `tenantId`; `PUT /api/sync` and `POST /api/seed` are `admin`-only, and `/api/health` hides collection counts from anonymous callers. The product still runs a single default workspace (`DEFAULT_TENANT_ID = "default"`) — workspace creation, invitations and a selector are not implemented yet. Details: [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md).

### Online payments (optional, Stripe)

Card payments use **Stripe Checkout**: the server creates a hosted session for the booking balance, and a signed webhook records the payment, updates the booking balance and settles the invoice. Card data never reaches VoyaPro.

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CURRENCY=tnd
APP_URL=http://localhost:3000
```

- Local webhooks: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
- TND is a 3-decimal currency: amounts are multiplied by 1000 for Stripe and converted back on webhook.
- Without `STRIPE_SECRET_KEY`, checkout answers `503` and manual payments remain the primary rail.
- ⚠️ **Stripe does not onboard Tunisian businesses.** Real TND card collection requires a foreign legal entity with a Stripe account, or a local PSP adapter (Konnect/Flouci/Paymee). The storage model already carries optional gateway fields for that second adapter.

### Copilot (optional, Gemini)

The copilot works fully offline with the deterministic heuristics in `src/lib/ai.ts`. When `GEMINI_API_KEY` is set and the user is signed in, `POST /api/ai/ask` enriches answers through Gemini:

```bash
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.8-flash
```

Only workspace **aggregates** are sent (revenue, occupancy, unpaid totals, hotel names/cities, booking counts) — never client names, emails, phones or references. Requests are limited to 20 per 10 minutes per user (in memory) and every failure falls back to the local answer. The UI labels each answer as `Gemini · agrégats` or `Local · hors ligne`.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` | Host / app connection |
| `MONGODB_DB` | `voyapro` | Database name |
| `AUTH_SECRET` | dev fallback | Session JWT signing key — set a real random value |
| `AUTH_COOKIE_SECURE` | `false` | Send the session cookie over HTTPS only |
| `AUTO_SEED` | `true` | Seed an empty MongoDB at server startup and on bootstrap |
| `DEFAULT_ADMIN_ENABLED` | `true` | Seed the default admin on a fresh `users` collection |
| `DEFAULT_ADMIN_EMAIL` | `admin@admin.com` | Seeded administrator email |
| `DEFAULT_ADMIN_PASSWORD` | `admin` | Seeded administrator password — change it |
| `DEFAULT_ADMIN_NAME` | `Admin VoyaPro` | Seeded administrator display name |
| `SEED_TOKEN` | empty | Optional automation token for `POST /api/seed` |
| `STRIPE_SECRET_KEY` | empty | Enables Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | empty | Verifies `Stripe-Signature` |
| `STRIPE_CURRENCY` | `tnd` | Presentment currency (TND uses 3 decimals) |
| `APP_URL` | request origin | Base URL for Checkout success/cancel redirects |
| `GEMINI_API_KEY` | empty | Enables the server copilot |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Gemini model id |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | `voyapro` / `voyapro_dev` | Container root credentials |
| `MONGO_EXPRESS_USER` / `MONGO_EXPRESS_PASSWORD` | `admin` / `voyapro_admin` | Mongo Express access |
| `APP_PORT` / `MONGO_PORT` / `MONGO_EXPRESS_PORT` | `3000` / `27017` / `8081` | Published ports |

> ⚠️ Phase 1 now enforces sessions, roles and workspace scoping, but this is still a private, single-workspace deployment. Before exposing it publicly: TLS reverse proxy, a strong `AUTH_SECRET`, email verification and password reset, persistent rate limiting, MongoDB replica set + backups, and monitoring.

---

## PWA

- Manifest: name, 192/512 + maskable icons, `standalone`, shortcuts.
- Service worker: network-first for navigations and RSC, stale-while-revalidate for assets, precache of the shell, `/offline` and the chunks needed to hydrate it.
- Full-screen offline experience: connection state, local data snapshot, quick links, available features, sync queue and privacy reminder. A **Details** link leads there from the offline banner.
- Offline banner, sync indicator, PWA panel in settings, app update flow.
- The SW never intercepts `/api/*`: backend calls stay network-only and do not pollute the offline cache.
- The SW is only registered in production.

---

## Known limitations

- Local data is unencrypted and limited to the browser and device.
- MongoDB sync is an explicit **last-write-wins snapshot**: no fine-grained merge, conflict resolution or automatic per-entity sync yet.
- The backend is tenant-scoped but still single-workspace: no workspace creation, invitations or selector.
- Stripe cannot onboard a Tunisian entity; real TND card collection needs a foreign entity or a local PSP adapter. Gemini requires an API key and has free-tier quotas.
- AI stays heuristic by default; Gemini only reformulates answers from aggregates and never sees client PII.
- `localStorage` (~5 MB) is fine for the demo, not for multi-user production.
- MongoDB runs standalone in Compose (no multi-document transactions); plan for a replica set in production. AI rate limits are in memory, so they are per process.

---

## Next steps

1. Workspace onboarding: creation, invitations, a selector and per-action roles.
2. Wire store actions to business endpoints (server-side `domain.ts` validation, optimistic cache, per-entity sync).
3. MongoDB replica set + transactions and a conflict-resolution strategy.
4. Server-side PDF and transactional numbering.
5. IndexedDB + Background Sync for robust offline support.
6. A Tunisian PSP adapter (Konnect/Flouci/Paymee) or a foreign entity for real Stripe card collection.
7. Vitest + Playwright tests, API smoke tests, GitHub Actions CI.
8. TLS reverse proxy, MongoDB backups, password reset and email verification.

---

## License

Private demo project. All rights reserved.
