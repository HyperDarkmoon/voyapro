# VoyaPro

VoyaPro is a French/English travel agency workspace for reservations, hotels, clients, B2B agencies, finances and staff-managed Umrah dossiers. The browser stores edits locally and automatically syncs them to MongoDB for signed-in users when the connection is available.

The November release includes a photo-led landing page with an animated aircraft, an installable offline workspace, interactive Finance charts, a copilot that looks up Umrah clients and their dossier statuses directly from the workspace, and role-scoped guide, pilgrim, client and business portals with printable Umrah badges and chat. See the [offline architecture](docs/OFFLINE_AND_UMRAH.md), [Finance, language and copilot audit](docs/AUDIT_FINANCE_I18N.md) and [role portals](docs/ROLES_PORTALS_PLAN.md).

Local development uses Docker Compose. The hosted deployment uses Vercel and MongoDB Atlas. See the [hosting run book](docs/VERCEL.md) for the recorded production URL, branch and deployment details.

**Documentation**

| Document | Contents |
| --- | --- |
| [`HANDOFF.md`](HANDOFF.md) | Current state, run book, verified behaviour, gotchas, next tasks |
| [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) | French functional reference: personas, rules, CRUD matrix, ERD |
| [`docs/USER_STORIES.md`](docs/USER_STORIES.md) | Epics, acceptance criteria, status, backlog, free APIs, delivery order |
| [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md) | Backend decisions: auth, workspaces, Stripe, Gemini |
| [`docs/UMRAH.md`](docs/UMRAH.md) | Umrah module: APIs, data model, flows |
| [`docs/VERCEL.md`](docs/VERCEL.md) | Hosting run book: MongoDB Atlas, environment variables, Stripe webhook, PWA stamping, previews, rollback |
| [`docs/ROLES_PORTALS_PLAN.md`](docs/ROLES_PORTALS_PLAN.md) | Implementation reference: roles, guide/pilgrim/client/business portals, badges with QR, chat (shipped) |
| [`docs/ROLES_PORTALS_IMPLEMENTATION_PROMPT.md`](docs/ROLES_PORTALS_IMPLEMENTATION_PROMPT.md) | Phased implementation checklist for the roles/portals work (completed) |
| [`docs/DEMO_SEED_PLAN.md`](docs/DEMO_SEED_PLAN.md) | Plan: rich demo dataset covering every module and role (documentation only) |

---

Administrators manage roles from **Réglages → Comptes et rôles** and departures
or assignments from **Réglages → Départs et affectations**. New public accounts
start as restricted clients. Guide, pilgrim, client and partner portals are live
and role-scoped. [Role matrix and implementation reference](docs/ROLES_PORTALS_PLAN.md)

## Contents

1. [What works today](#1-what-works-today)
2. [Quick start](#2-quick-start)
3. [Accounts and access](#3-accounts-and-access)
4. [Architecture and data](#4-architecture-and-data)
5. [HTTP API reference](#5-http-api-reference)
6. [External services consumed](#6-external-services-consumed)
7. [Configuration](#7-configuration)
8. [PWA and offline mode](#8-pwa-and-offline-mode)
9. [Business rules](#9-business-rules)
10. [Demo data and seeding](#10-demo-data-and-seeding)
11. [Verification and troubleshooting](#11-verification-and-troubleshooting)
12. [Known limitations and TODOs](#12-known-limitations-and-todos)
13. [Roadmap and expansion prospects](#13-roadmap-and-expansion-prospects)
14. [Project layout](#14-project-layout)
15. [License](#15-license)

---

## 1. What works today

### 1.1 At a glance

| Area | Working today | Where it is stored |
| --- | --- | --- |
| **Public site** | Landing page for anonymous visitors, `/register`, `/login`; signed-in users see the dashboard at `/` | Session cookie |
| **Dashboard** | Monthly revenue vs previous month, occupancy ring, 7-day occupancy forecast, arrivals/departures, unpaid/overdue invoices, priority insights, upcoming stays, quick actions | Browser |
| **Reservations** | Create, edit, search/filter, lifecycle transitions, cancellation with refund quote, payment capture, invoice generation, detail view | Browser |
| **Hotels** | Catalogue CRUD, archive/reactivate, capacity guard, search/filter, live availability, occupancy forecast, revenue stats, price advice display | Browser |
| **Clients** | CRUD, unique email, delete guard, stay history, nights/spend stats, search/filter | Browser |
| **B2B agencies** | CRUD, 0–50 % commission guard, activation requires a contract date, suspend/reactivate, delete guard, volumes/revenue/commission stats, attached clients and bookings | Browser |
| **Finance** | Payments, printable invoices, expense CRUD, date-filtered cash flow, expense categories, receivables aging and CSV exports | Browser + MongoDB + optional Stripe |
| **Copilot** | Offline analytics, forecasts and private Umrah client/status lookups, with optional Gemini for aggregate questions | Browser + optional Gemini |
| **Daily briefing** | Five priority actions rebuilt server-side from the workspace; local by default, optional anonymised rewrite through Groq/OpenAI | Browser + optional model |
| **Umrah** | Staff-managed client dossiers, virtual rite guide and counters, prayer times, weather, Quran readings, checklist and itinerary | Browser + MongoDB + public APIs |
| **Role portals** | Guide, pilgrim, client and business homes; admin account/role and departure assignment screens; printable ES256 Umrah badge with QR; group and direct chat with read receipts and moderation | Browser + MongoDB |
| **Accounts** | Register, login, logout, current user, 7-day JWT cookie, scrypt hashes, default admin seeding and admin-assigned roles | MongoDB `users` |
| **Backend persistence** | Health check, full snapshot read, admin snapshot push, admin/API-token seed reset, tenant-scoped CRUD | MongoDB |
| **Payments** | Stripe Checkout session for a booking balance, started from Finance → Encaisser; status retrieval and local reconciliation on return; optional signed webhook | Stripe + MongoDB + Browser |
| **PWA** | Installable manifest, service worker, precached workspace and offline detail links | Browser |
| **Launch** | Docker Compose stack (app + MongoDB + Mongo Express), one-command Windows/macOS/Linux scripts, automatic first-run seed | Docker |

### 1.2 Public site and onboarding

- `/` renders **`LandingView`** for anonymous visitors and **`DashboardView`** once a session exists. The app sidebar, mobile header and navigation are hidden on the landing page.
- `/register` creates an account (name, unique email, password ≥ 8 characters with a letter and a digit), starts a session and redirects into the app.
- `/login` verifies credentials and starts a session.
- `/settings` shows the account panel, session state, PWA controls, local data counters, JSON export, cache clearing, demo reset and the backend panel. **Logout is also available from the sidebar account row and the mobile “Plus” sheet.**
- `/umrah` opens staff dossiers, the virtual guide, preparation, itinerary and discovery. Staff register existing clients and track their visa and permit statuses.
- `/guide`, `/pilgrim`, `/client` and `/business` render the role-scoped portals. Guides see assigned departures, rosters, badges and chat; pilgrims see their departure, checklist, badge, guide contact and chat; clients see their trips, invoices and payments; partners see their agency KPI and commission ledger. Admins create accounts at `/settings/accounts` and departures or assignments at `/settings/portals`.
- No password change, password reset or email verification endpoint exists yet (see [TODOs](#12-known-limitations-and-todos)).

### 1.3 Dashboard

- KPI cards: cash collected this month and delta vs the previous month, active stays, pending revenue, unpaid/overdue invoices.
- Occupancy hero with a ring, occupied rooms, portfolio capacity, today's arrivals and departures, and a 7-day projected occupancy chart.
- Upcoming stays, priority business insights and quick actions (`Réserver`, `Client`, `Encaisser`, `Hôtel`).
- All figures are derived from the local database through `src/lib/domain.ts` and `src/lib/ai.ts`.

### 1.4 Reservations (`/reservations`)

- List with search by client name, email, booking reference, hotel or city.
- Filters: all, upcoming, checked in, pending, confirmed, checked out, cancelled; operational priority sort.
- Today's arrivals/departures and historical sold volume.
- Create and edit with client, hotel, agency, dates, guests, rooms, channel and notes.
- Night-by-night availability guard, 4 guests per room maximum, 10 % VAT, rate frozen at booking time.
- Lifecycle: `pending → confirmed → checked_in → checked_out`, plus `cancelled` and `no_show`; invalid transitions are rejected with an explicit French message.
- Cancellation refund quote (100 % ≥ 48 h, 50 % ≥ 24 h, 0 % afterwards), capped at the amount paid; linked invoices are cancelled and a refunded payment is recorded.
- Booking detail: payment progress, remaining balance, payment sheet, invoice generation/status, cancellation-risk signal, client/hotel/agency context, email links.
- Editing is available while the booking is `pending` or `confirmed`.

### 1.5 Hotels (`/hotels`)

- Catalogue with search (name, city, amenity), city filter and status filter.
- Create/edit: address, stars, description, amenities, base nightly price, room count, rating, status, visual tone.
- Capacity reductions are blocked while active or upcoming stays exist.
- Archive/reactivate and delete; deletion is blocked when any booking references the hotel.
- Detail page: occupancy, revenue, upcoming stays, 7-day forecast, local recommended price with factors and confidence.
- The recommendation can be applied in one action from the **Copilote** page; existing bookings keep their frozen rate.

### 1.6 Clients (`/clients`)

- List with search by name, email, phone or city, plus type/tier/agency filters.
- Create/edit: name, contact, city, country, individual/corporate, loyalty tier, attached agency, notes.
- Case-insensitive unique email.
- Detail page: stay history, nights, total spend, contact shortcuts.
- Deletion is blocked when the client has booking history (archive instead).

### 1.7 B2B agencies (`/agencies`)

- List with search and status filters; active/portfolio counters.
- Create/edit: contact, email, phone, city, country, commission, contract start, status, notes.
- Commission validation is 0–50 %.
- Activation requires a contract start date; suspension keeps history but blocks new bookings.
- Delete is blocked when clients or bookings are attached.
- Detail page: revenue, commission, booking volume, attached clients and bookings, email shortcut.

### 1.8 Finance (`/finance`)

- Date filters control the cash-flow chart and expense breakdown. Hover, tap or focus a chart point to read exact amounts, or open the data table.
- Current receivables aging is independent of the selected flow dates. Agency credit is shown separately from cash receipts. Export payments, invoices and expenses as CSV.

- Tabs for payments and invoices, with search across references, clients and bookings.
- Record a payment against an open booking: amount, method (card, cash, transfer, agency credit), note; overpayment is refused.
- A fully paid `pending` booking becomes `confirmed` automatically.
- Generate one active invoice per booking, numbered `VPY-YYYY-NNNN`, due D+15, with hotel/nights/rooms lines and 10 % VAT.
- Invoice detail: mark paid, mark sent, cancel, print via the browser (`PDF / Imprimer`).
- Invoice status resolution: `paid` wins, then `draft`/`cancelled` stay fixed, `sent` flips to `overdue` after the due date.
- Visual warning when agencies are suspended for unpaid balances.

### 1.9 Copilot (`/assistant`)

- Ask who your Umrah clients are, what their dossier statuses are, or follow up about a visa, permit or linked payment. The assistant reads the current browser workspace.

- Fully local chat over the workspace: revenue, occupancy, pending bookings, unpaid invoices, recommended price, cancellation risk, priority insights.
- 7/30-day occupancy and revenue outlooks.
- Price advisor per hotel with factors and confidence; applying it updates the hotel's base price.
- When `GEMINI_API_KEY` is set **and** the user is signed in, `POST /api/ai/ask` answers from anonymised aggregates. Answers are labelled `Gemini · agrégats` or `Local · hors ligne`.
- Gemini can retry the configured fallback model on provider errors. The UI shows the local answer and its fallback reason if Gemini is unavailable.
- Gemini receives workspace aggregates and the question with known identifiers masked. Umrah client names, dossier statuses and linked balances are looked up directly in the browser.

### 1.10 Settings and data (`/settings`)

- Account/session panel with role and email.
- PWA install card, service-worker state and update controls.
- Backend panel: health, database name, feature flags, collection counts (only when signed in), **Push** (admin) and **Restore** (any signed-in user).
- Local data counters, storage size, JSON export, cache clearing and demo reset with confirmation.
- The static "modules" list in this screen still contains older roadmap copy; the README and `docs/` are the source of truth.

### 1.11 Backend and sync

- MongoDB connection with a cached client and 5 s server-selection timeout.
- Tenant-scoped indexes and queries; every account and document has a `tenantId`.
- Startup auto-seed of the default workspace when all domain collections are empty.
- Automatic three-way snapshot sync with conflict detection. Settings retains admin Push and signed-in Restore for manual recovery.
- Per-collection CRUD with Zod validation.
- Health endpoint that hides collection counts from anonymous callers.
- Optional Stripe and Gemini features advertised through `/api/health`.

### 1.12 PWA and launch

- Installable manifest with 192/512/maskable icons and shortcuts.
- One-click install from the dashboard/Settings card, with a platform-aware help sheet when the native prompt is unavailable.
- Hand-written service worker: network-first navigation/RSC, stale-while-revalidate assets, precached shell and `/offline`.
- Precached `/offline-app` renders the workspace at the requested URL, including previously unvisited record detail and edit URLs.
- Windows PowerShell and macOS/Linux launch/stop scripts, Docker healthchecks, automatic `.env` creation.
- MongoDB, Mongo Express and the Next.js app (UI + API) start together; the app container serves both.

---

## 2. Quick start

### Requirements

- **Node.js ≥ 20.9** (Docker image uses Node 24).
- npm (the repository ships `package-lock.json`).
- **Docker Desktop** (Windows/macOS) or **Docker Engine + Compose v2** (Linux) for the full stack.
- No API key is required to run the product; Stripe and Gemini are optional.

### 2.1 App only (local-first)

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The app can run in local demo mode without MongoDB or an account. The backend panel reports MongoDB as offline, and the copilot stays fully local.

### 2.2 App + local MongoDB

```bash
docker compose up -d mongo mongo-express
npm run dev
```

- MongoDB: `localhost:27017`
- Mongo Express: <http://localhost:8081> — `admin` / `voyapro_admin`
- Default database: `voyapro`, credentials `voyapro` / `voyapro_dev`

Copy `.env.example` to `.env` (ignored by Git) to change credentials, ports or keys. Keep `MONGO_ROOT_*` and `MONGODB_URI` in sync when you rotate credentials.

On the first server start, an empty database is seeded with the demo dataset. Sign in at `/login` with the seeded administrator:

```text
admin@admin.com / admin
```

`/api/bootstrap`, `/api/sync` and the generic CRUD routes require that session cookie. **Change the default password before exposing the stack** — see [Accounts and access](#3-accounts-and-access) for the safe procedure.

### 2.3 Full Docker stack

```bash
docker compose up --build -d
```

| Service | URL / port | Notes |
| --- | --- | --- |
| App + API | <http://localhost:3000> | `output: "standalone"`, one container |
| MongoDB | `localhost:27017` | Volume `mongo_data` |
| Mongo Express | <http://localhost:8081> | `admin` / `voyapro_admin` |

```bash
docker compose logs -f app     # application + seed logs
docker compose ps              # health status
docker compose down            # stop, keep mongo_data
docker compose down -v         # destructive reset (drops the database volume)
```

If port `3000` is busy, set `APP_PORT=3001` in `.env` and restart Compose. The app container always listens on `3000` internally.

### 2.4 One-command launch scripts

For an existing Windows setup, open Docker Desktop and run:

```powershell
.\scripts\rebuild.ps1
```

This builds the images before updating the stack and waits for service health checks. It preserves MongoDB volumes and `.env`. Use `-NoCache` for a clean image build or `-WaitTimeout 300` for more startup time.

The scripts check Docker, start Docker Desktop when possible, copy `.env.example` to `.env` on first run, build and start all services, wait for `/api/health`, then print the URLs and optionally open the browser.

**Windows (PowerShell 5.1+):**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1

# reuse the image, skip the browser, follow app logs
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 -NoBuild -NoBrowser -FollowLogs

# stop, keep MongoDB data
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1

# destructive reset (confirmation required)
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1 -RemoveData
```

**macOS / Linux:**

```bash
./scripts/start.sh
./scripts/start.sh --no-build --no-browser --logs
./scripts/stop.sh
./scripts/stop.sh --remove-data
```

The scripts honor `APP_PORT`, `MONGO_PORT`, `MONGO_EXPRESS_PORT` and the credential variables from the shell or `.env`.

### 2.5 npm scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js development server (service worker disabled) |
| `npm run prebuild` | Stamps `public/sw.js` with the deployment id on Vercel (no-op locally) |
| `npm run build` | Production build, then `postbuild` copies `public/` and static assets into `.next/standalone` |
| `npm start` | Serve the standalone bundle (required to test the service worker) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run icons` | Regenerate PWA icons into `public/icons` and `src/app/icon.png` |

### 2.6 Hosting on Vercel

Docker Compose is the reference way to run the full stack locally. To publish the app, Vercel serves the Next.js build and the database moves to a managed MongoDB — the rest of the app is unchanged.

1. Create a free **MongoDB Atlas** cluster and copy its `mongodb+srv://…` URI.
2. Import the repository into Vercel (Next.js preset, Node.js 22.x).
3. Set at least `MONGODB_URI`, `MONGODB_DB`, `AUTH_SECRET`, `AUTH_COOKIE_SECURE=true` and `APP_URL` (the public `https://` origin) in the project's environment variables.
4. Deploy, check `GET /api/health` (`database: "connected"`), then sign in with the `DEFAULT_ADMIN_*` credentials and set `AUTO_SEED=false`.

The full run book — Atlas roles and networking, every environment variable, Stripe webhook wiring, service-worker stamping per deploy, preview-database isolation, rollback and troubleshooting — is in [`docs/VERCEL.md`](docs/VERCEL.md).

---

## 3. Accounts and access

### 3.1 Session model

- Accounts live in the MongoDB `users` collection.
- Passwords are hashed with Node `scrypt` (`N=16384, r=8, p=1`) and a per-user salt; no plaintext is stored.
- A stateless **HS256 JWT** is stored in the httpOnly `voyapro_session` cookie, `SameSite=Lax`, `Path=/`, valid for **7 days**.
- `AUTH_COOKIE_SECURE=true` is required when the app is served over HTTPS.
- `AUTH_SECRET` signs the JWT. The development fallback is insecure; set a long random value outside local use.
- Logout clears the cookie. Because sessions are stateless, an already-issued token remains valid until expiry unless `AUTH_SECRET` is rotated.

### 3.2 Roles

| Role | Current rights |
| --- | --- |
| `admin` | Everything below, plus `PUT /api/sync` and `POST /api/seed` |
| `operations` | Domain reads/writes, bootstrap, checkout, AI |
| `finance` | Finance and Settings UI with trusted staff snapshot access |
| `partnerships` | Partner KPI, attached clients, agency statement and commission ledger |
| `guide` | Assigned departures, roster, checklist progress, badges, verification and chat |
| `client` | Own trips, invoices, Stripe balance payment and profile; public signup default |
| `pilgrim` | Own departure, checklist, printable badge, guide contact, chat and profile |
| anonymous | Landing page, `/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` |

The staff snapshot is shared by admins, operations and finance. The partner, guide, client and pilgrim roles cannot read or write it.

### 3.3 Default administrator

On a fresh database (empty `users` collection) and unless `DEFAULT_ADMIN_ENABLED=false`, the first auth operation seeds:

```text
DEFAULT_ADMIN_EMAIL=admin@admin.com
DEFAULT_ADMIN_PASSWORD=admin
DEFAULT_ADMIN_NAME=Admin VoyaPro
```

Seeding only happens when the collection is completely empty, so an existing deployment never receives a well-known account. Public registration creates a restricted `client` account. An admin can assign another role.

On a fresh database, bootstrap an administrator before opening public registration. With `DEFAULT_ADMIN_ENABLED=false`, public signup creates clients and cannot bootstrap an admin.

> ⚠️ `admin` is a development password. There is **no password-change endpoint yet**. To use a strong password, set `DEFAULT_ADMIN_PASSWORD` **before the first launch** (or before clearing the `users` collection). Editing the variable later does not update an existing account.

Safe rotation on a fresh/disposable install:

```bash
# 1. Set a strong DEFAULT_ADMIN_PASSWORD in .env
# 2. Delete existing accounts (DESTRUCTIVE: removes every account)
docker compose exec mongo mongosh -u voyapro -p voyapro_dev \
  --authenticationDatabase admin voyapro --eval 'db.users.deleteMany({})'

# 3. Recreate the app; the next auth request reseeds the admin
docker compose up -d --force-recreate app
```

### 3.4 Auth routes

| Method | Route | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | `201 { user }` + session cookie | `400` validation, `409` email taken, `503` database |
| `POST` | `/api/auth/login` | `200 { user }` + session cookie | `400`, `401` same message for unknown email/wrong password, `503` |
| `POST` | `/api/auth/logout` | `200 { ok: true }`, cookie cleared | `503` |
| `GET` | `/api/auth/me` | `200 { user }` or `{ user: null }` | `503` |

Password rules: 8–200 characters, at least one letter and one digit. Emails are trimmed and lowercased. Login uses a dummy scrypt hash for unknown emails so timing stays comparable.

The UI exposes `/register`, `/login` and the account panel in `/settings`. The landing page is public; the local app remains usable without an account.

---

## 4. Architecture and data

### 4.1 Runtime shape

```text
Browser (local source of truth)                Next.js 16 route handlers
┌───────────────────────────────┐              ┌──────────────────────────────┐
│ localStorage `voyapro.db.v1`  │  PUT /api/sync│ /api/health  /api/bootstrap  │
│ store + domain rules          │ ─────────────▶│ /api/sync    /api/seed       │
│ outbox journal                │ ◀─────────────│ /api/{collection}[/{id}]     │
│ optional Gemini answers       │ GET bootstrap │ /api/ai/ask                  │
└───────────────────────────────┘               │ /api/payments/checkout       │
        │                                        │ /api/webhooks/stripe         │
        └── Settings → Backend & sync            │ /api/auth/*                  │
                                                 └──────────────┬───────────────┘
                                                                │ mongodb driver
                                                 ┌──────────────▼───────────────┐
                                                 │ MongoDB 7                    │
                                                 │ users, clients, agencies,    │
                                                 │ hotels, bookings, payments,  │
                                                 │ invoices, outbox,            │
                                                 │ workspace_snapshots          │
                                                 └──────────────────────────────┘
```

There is no second server and no background worker. Webhooks and AI calls are route handlers. The **service worker never intercepts `/api/*`**, so auth, sync, payments and health are always network calls.

### 4.2 Local store

```text
UI → business action → validation → immutable mutation
   → outbox entry → localStorage → subscriber notification → re-render
```

- State is read with `useSyncExternalStore`.
- Store functions return `Result<T>`: `{ ok: true, data }` or `{ ok: false, error }`.
- The outbox keeps edits pending until the server acknowledges them. The browser sends the local snapshot and last acknowledged base to `POST /api/sync/auto` after edits, on reconnect and periodically while open.
- `localStorage` is unencrypted and typically capped around 5 MB per origin.

### 4.3 MongoDB collections

- `workspace_snapshots` is the canonical business store. Each tenant has a revisioned snapshot with clients, agencies, hotels, bookings, payments, invoices, expenses, Umrah dossiers and outbox data.
- `users` holds accounts and scrypt password hashes. Back up both collections.
- The repository imports legacy domain collections on first access. Generic CRUD endpoints read and mutate the canonical snapshot, and workspace writes use compare-and-swap.

### 4.4 Snapshot synchronization

- **Restore** (`GET /api/bootstrap`, any signed-in user) replaces the local database with the latest MongoDB snapshot for the caller's tenant.
- **Push** (`PUT /api/sync`, admin only) replaces the server snapshot with the local database.
- Automatic sync merges independent records and returns HTTP 409 for conflicting changes. Pending edits remain on the device.
- Manual admin Push replaces the workspace snapshot. Export local data before restoring a conflicting remote copy.

### 4.5 Startup seed

`src/instrumentation.ts` → `src/instrumentation-node.ts` runs once when the Next.js server starts:

1. If `AUTO_SEED=false`, log and stop.
2. Otherwise call `seedDatabaseIfEmpty("default")`.
3. If all domain collections are empty, insert the demo dataset.
4. If any data exists, skip. Existing data is never overwritten.
5. If MongoDB is unreachable, log a warning and let the app boot; health later returns `503`.

The Docker healthcheck and the launch scripts call `/api/health`, which triggers the first request and therefore the startup work in practice. `GET /api/bootstrap` repeats the same empty-check, so an app that booted before MongoDB was reachable still seeds on the first signed-in restore.

Log lines:

```text
[seed] Empty MongoDB seeded with the demo dataset (69 records).
[seed] MongoDB already populated (69 records): seed skipped.
[seed] AUTO_SEED=false: startup seed disabled.
[seed] Startup seed skipped: <reason>
```

---

## 5. HTTP API reference

All routes are **Next.js route handlers** under `src/app/api`. There is no separate API server.

### 5.1 Conventions

- JSON request and response bodies; responses use `Cache-Control: no-store`.
- Authentication is the `voyapro_session` httpOnly cookie. There is no `Authorization` bearer mode except the optional `SEED_TOKEN` for `/api/seed`.
- Errors are `{ "error": "message" }`, with messages in French for UI consumption.
- Guard responses: `401 { "error": "Authentification requise." }`; `403 { "error": "Accès refusé pour ce rôle." }`.
- MongoDB unavailable or an unexpected database failure → `503`.
- No CORS headers: the API is same-origin. No explicit CSRF token; the cookie is `SameSite=Lax`.

### 5.2 Endpoint map

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | Database ping, feature flags; counts only for a signed-in caller |
| `GET` | `/api/bootstrap` | session | Full workspace snapshot; seeds when all collections are empty |
| `POST` | `/api/sync/auto` | session | Merge local edits against the last acknowledged snapshot |
| `PUT` | `/api/sync` | **admin** | Replace the tenant snapshot with `{ "database": { ... } }` |
| `POST` | `/api/seed` | **admin** or `SEED_TOKEN` | Reset the demo dataset |
| `GET` | `/api/{collection}` | session | List tenant records |
| `POST` | `/api/{collection}` | session | Create a record |
| `GET` | `/api/{collection}/{id}` | session | Read one record |
| `PATCH` | `/api/{collection}/{id}` | session | Partial update + full re-validation |
| `DELETE` | `/api/{collection}/{id}` | session | Delete one record |
| `POST` | `/api/ai/ask` | session | Gemini answer from workspace aggregates |
| `POST` | `/api/reservations/briefing` | session | Daily briefing rebuilt server-side, optionally rephrased |
| `GET` | `/api/umrah/times` | public | Prayer times for Makkah and Madinah (Aladhan, 1 h in-memory cache) |
| `POST` | `/api/payments/checkout` | session | Create a Stripe Checkout Session |
| `GET` | `/api/payments/checkout?sessionId=...` | session | Retrieve a Checkout Session |
| `POST` | `/api/webhooks/stripe` | Stripe signature | Record paid Checkout Sessions idempotently |
| `POST` | `/api/auth/register` | public | Create an account + session |
| `POST` | `/api/auth/login` | public | Start a session |
| `POST` | `/api/auth/logout` | public | Clear the session cookie |
| `GET` | `/api/auth/me` | public | Current user or `null` |

`{collection}` is one of `clients`, `agencies`, `hotels`, `bookings`, `payments`, `invoices`, `outbox`. `users` and `webhook_events` are deliberately excluded.

### 5.3 `GET /api/health`

Public. Pings MongoDB.

```json
{
  "status": "ok",
  "database": "connected",
  "db": "voyapro",
  "authenticated": true,
  "collections": {
    "clients": 12,
    "agencies": 5,
    "hotels": 7,
    "bookings": 18,
    "payments": 15,
    "invoices": 12,
    "outbox": 0
  },
  "features": {
    "payments": { "provider": "stripe", "enabled": false },
    "ai": { "provider": "gemini", "enabled": false }
  },
  "time": "2026-10-27T10:00:00.000Z"
}
```

- Anonymous callers get the same shape **without** `collections`.
- `features.*.enabled` only reflects whether the corresponding key is configured.
- MongoDB unreachable: `503` with `{ "status": "error", "database": "disconnected", "db", "error", "time" }`.

### 5.4 `GET /api/bootstrap`

Session required. Returns the tenant snapshot and metadata. If every domain collection for the tenant is empty and `AUTO_SEED !== "false"`, the demo dataset is inserted first.

```json
{
  "database": {
    "version": 1,
    "clients": [],
    "agencies": [],
    "hotels": [],
    "bookings": [],
    "payments": [],
    "invoices": [],
    "outbox": []
  },
  "meta": {
    "source": "mongodb",
    "db": "voyapro",
    "tenantId": "default",
    "counts": { "clients": 0, "agencies": 0 },
    "autoSeed": true,
    "fetchedAt": "2026-10-27T10:00:00.000Z"
  }
}
```

Status codes: `200`, `401`, `503`.

### 5.5 `PUT /api/sync`

Admin only. Send the complete `Database` snapshot in the `database` property. The schema rejects unknown fields.

```json
{
  "database": {
    "version": 1,
    "clients": [],
    "agencies": [],
    "hotels": [],
    "bookings": [],
    "payments": [],
    "invoices": [],
    "expenses": [],
    "umrahRegistrations": [],
    "outbox": []
  }
}
```

Success:

```json
{
  "ok": true,
  "counts": { "clients": 12, "agencies": 5, "hotels": 7, "bookings": 18, "payments": 15, "invoices": 12, "outbox": 0 },
  "syncedAt": "2026-10-27T10:00:00.000Z"
}
```

Status codes: `200`, `400` invalid JSON/schema, `401` anonymous, `403` non-admin, `503`.

The regular browser sync path is `POST /api/sync/auto`. A signed-in caller sends
`{ "base": <last acknowledged snapshot>, "database": <local snapshot> }`.
The server merges that pair against the current workspace and returns the
acknowledged snapshot. HTTP 409 leaves local edits pending for recovery.

### 5.6 `POST /api/seed`

Admin session **or** a valid `SEED_TOKEN` header (also accepts `Authorization: Bearer <token>`). Replaces the domain collections with the demo dataset. **Users are preserved.** A token request always targets `DEFAULT_TENANT_ID`.

```json
{
  "ok": true,
  "counts": { "clients": 12, "agencies": 5, "hotels": 7, "bookings": 18, "payments": 15, "invoices": 12, "outbox": 0 },
  "seededAt": "2026-10-27T10:00:00.000Z"
}
```

Status codes: `200`, `401`, `403`, `503`.

### 5.7 Generic CRUD

#### `GET /api/{collection}`

```json
{
  "collection": "clients",
  "count": 12,
  "records": [{ "id": "c_...", "firstName": "…", "…": "…" }]
}
```

Status codes: `200`, `401`, `404` unknown collection, `503`.

#### `POST /api/{collection}`

Body is the entity. If `id` is omitted, the server generates one with the collection prefix (`c_`, `a_`, `h_`, `b_`, `p_`, `inv_`, `op_`). The full schema is validated.

```json
{ "record": { "id": "c_...", "firstName": "…", "…": "…" } }
```

Status codes: `201`, `400` invalid JSON/object/schema, `401`, `404`, `409` duplicate id or unique value, `503`.

#### `GET /api/{collection}/{id}`

```json
{ "record": { "id": "c_...", "…": "…" } }
```

Status codes: `200`, `401`, `404`, `503`.

#### `PATCH /api/{collection}/{id}`

Body is a partial entity; `id` is ignored. The server merges the patch into the existing record and re-validates the **whole** record.

```json
{ "record": { "id": "c_...", "…": "…" } }
```

Status codes: `200`, `400`, `401`, `404`, `409`, `503`.

#### `DELETE /api/{collection}/{id}`

```json
{ "ok": true, "id": "c_..." }
```

Status codes: `200`, `401`, `404`, `503`.

> **Important:** these routes validate **shape and field constraints only**. Business invariants (night-by-night availability, lifecycle transitions, refund policy, invoice numbering, delete guards) live in `src/lib/domain.ts` and `src/lib/store.ts` on the client. Calling the CRUD API directly can therefore create a state the UI would have refused.

### 5.8 Auth API

See [Accounts and access](#3-accounts-and-access) for the full status/credential rules. User shape:

```json
{
  "user": {
    "id": "u_...",
    "name": "Admin VoyaPro",
    "email": "admin@admin.com",
    "role": "admin",
    "tenantId": "default",
    "createdAt": "2026-10-27T10:00:00.000Z"
  }
}
```

`/api/auth/me` returns `{ "user": null }` with `200` when there is no valid session. `/api/auth/logout` is public and idempotent.

### 5.9 `POST /api/ai/ask`

Session required. Request:

```json
{ "question": "Quel est le chiffre d'affaires du mois ?" }
```

- `question` is required, trimmed, and limited to **500 characters**.
- Rate limit: **20 requests per 10 minutes per user**, in memory and per process.
- Gemini must be configured, otherwise `503` with `fallback: "local"`.

Success:

```json
{
  "source": "gemini",
  "model": "gemini-3.1-flash-lite",
  "tenantId": "default",
  "answer": {
    "text": "Le chiffre d'affaires du mois atteint …",
    "bullets": ["…", "…"],
    "chips": ["…", "…"]
  }
}
```

Errors:

| Status | Body |
| --- | --- |
| `400` | `{ "error": "question est requise." }` or length error |
| `401` | auth required |
| `429` | `{ "error": "…", "fallback": "local" }` + `Retry-After` |
| `502` | `{ "error": "…", "fallback": "local" }` (Gemini upstream failure, timeout, blocked prompt) |
| `503` | `{ "error": "…", "fallback": "local" }` (Gemini not configured) |

The local copilot always remains available when this route fails.

### 5.10 Payments API

Both methods are session-protected and require `STRIPE_SECRET_KEY`; otherwise `503`.

#### `POST /api/payments/checkout`

```json
{ "bookingId": "b_...", "amount": 450 }
```

- `bookingId` is required.
- `amount` is optional; it defaults to the booking balance `total - paid`.
- The booking must exist in the caller's tenant, must not be `cancelled` or `no_show`, and must have a positive balance.
- `amount` must be a finite positive number and cannot exceed the remaining balance.
- `amount` represents the TND ledger amount. Stripe charges the same numeric amount in `STRIPE_CURRENCY`, rounded to that currency's minor units. The original amount is saved in Checkout metadata for reconciliation.

Success:

```json
{
  "ok": true,
  "sessionId": "cs_test_...",
  "url": "https://checkout.stripe.com/...",
  "amount": 450,
  "currency": "eur"
}
```

Status codes: `200`, `400`, `401`, `404` booking not found, `409` cancelled/no-show/settled, `502` Stripe error, `503` not configured.

#### `GET /api/payments/checkout?sessionId=cs_test_...`

Retrieves the session and checks that its `metadata.tenantId` matches the caller's workspace. When the session is paid, the route also records it idempotently (same logic as the webhook), so the return flow works without a public webhook endpoint.

```json
{
  "sessionId": "cs_test_...",
  "status": "complete",
  "paymentStatus": "paid",
  "amount": 450,
  "currency": "eur",
  "bookingId": "b_...",
  "url": "https://checkout.stripe.com/..."
}
```

Status codes: `200`, `400` missing `sessionId`, `401`, `404` other tenant, `502`, `503`.

### 5.11 `POST /api/webhooks/stripe`

Stripe-only. Reads the **raw body**, verifies `Stripe-Signature` with HMAC-SHA256 and a 300 s tolerance, then processes paid Checkout events.

Handled events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

Ignored events return `200 { "received": true, "ignored": true, "type": "..." }`. A `completed` event with `payment_status !== "paid"` returns `{ "received": true, "pending": true }`.

On a paid session, the handler:

1. Validates `metadata.tenantId` and `metadata.bookingId`.
2. Loads the booking for that tenant.
3. Appends `p_stripe_<sessionId>` to the workspace payments if it does not already exist.
4. Adds the amount to `booking.paid`, capped at `booking.total`; a fully paid `pending` booking becomes `confirmed`.
5. Adds the amount to the linked non-cancelled invoice and updates its status.
6. Commits the payment and balance changes in one revisioned workspace update.

Responses:

```json
{ "received": true, "recorded": true, "duplicate": false, "paymentId": "p_stripe_..." }
```

```json
{ "received": true, "recorded": false, "reason": "booking_not_found" }
```

| Status | Meaning |
| --- | --- |
| `200` | Processed, ignored, pending or non-recordable (logged) |
| `400` | Missing `STRIPE_WEBHOOK_SECRET`, bad signature, invalid JSON or incomplete event |
| `500` | Unexpected processing error; Stripe retries with backoff |
| `503` | Webhook secret not configured |

There is no Stripe SDK: signature verification and REST calls use `node:crypto` and `fetch`.

### 5.12 What the frontend actually calls

`src/lib/api.ts` is the complete browser HTTP client. The UI calls:

| Route | Caller |
| --- | --- |
| `GET /api/health` | Backend panel |
| `GET /api/bootstrap` | **Restore** button |
| `PUT /api/sync` | **Push** button (admin) |
| `POST /api/sync/auto` | Browser outbox and reconnect handling |
| `POST /api/auth/register` | `/register` |
| `POST /api/auth/login` | `/login` |
| `POST /api/auth/logout` | Settings account panel |
| `GET /api/auth/me` | Auth provider on startup |
| `POST /api/ai/ask` | Copilot, when signed in and configured |

**Implemented but not called by the UI:** `/api/seed` and all `/api/{collection}` CRUD routes. They exist for automation, integrations and the next persistence phase. `/api/webhooks/stripe` is called by Stripe, not the browser, and is optional in development because the checkout return endpoint also records paid sessions.

### 5.13 Curl quickstart

```bash
# Public health
curl http://localhost:3000/api/health

# Sign in and keep the session cookie
curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@admin.com","password":"admin"}'

# Snapshot, list, create, update, delete
curl -b cookies.txt http://localhost:3000/api/bootstrap > snapshot.json
curl -b cookies.txt http://localhost:3000/api/clients
curl -b cookies.txt -X POST http://localhost:3000/api/clients \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Nadia","lastName":"Trabelsi","email":"nadia@example.tn","phone":"+216 20 000 000","city":"Tunis","country":"Tunisie","type":"individual","tier":"standard","agencyId":null,"notes":"","createdAt":"2026-10-27T10:00:00.000Z"}'
curl -b cookies.txt -X PATCH http://localhost:3000/api/clients/c_... \
  -H "Content-Type: application/json" -d '{"city":"Sousse"}'

# Admin-only operations
curl -b cookies.txt -X POST http://localhost:3000/api/seed
curl -b cookies.txt -X PUT http://localhost:3000/api/sync \
  -H "Content-Type: application/json" --data-binary @payload.json

# Optional automation token
curl -X POST http://localhost:3000/api/seed -H "x-seed-token: $SEED_TOKEN"

# Stripe Checkout (requires keys)
curl -b cookies.txt -X POST http://localhost:3000/api/payments/checkout \
  -H "Content-Type: application/json" -d '{"bookingId":"b_..."}'

# Copilot (requires a session; Gemini optional)
curl -b cookies.txt -X POST http://localhost:3000/api/ai/ask \
  -H "Content-Type: application/json" -d '{"question":"Taux d occupation ?"}'
```

PowerShell 5.1 note: send JSON files with `curl.exe --data-binary "@payload.json"`; inline single-quoted JSON with embedded quotes is unreliable there.

---

## 6. External services consumed

### 6.1 Runtime and build-time dependencies

| Service | Direction | Endpoint / protocol | Auth | Timeout | Used by |
| --- | --- | --- | --- | --- | --- |
| **MongoDB 7** | Outbound | Wire protocol via `mongodb` driver, `MONGODB_URI` | SCRAM username/password | 5 s selection/connect | Everything server-side |
| **Stripe API** | Outbound | `POST https://api.stripe.com/v1/checkout/sessions` | `Authorization: Bearer sk_...` | 10 s | `POST /api/payments/checkout` |
| **Stripe API** | Outbound | `GET https://api.stripe.com/v1/checkout/sessions/{id}` | Bearer secret | 10 s | `GET /api/payments/checkout` |
| **Stripe webhooks** | Inbound | `POST /api/webhooks/stripe` | `Stripe-Signature` HMAC-SHA256 | 300 s tolerance | Stripe → app |
| **Gemini API** | Outbound | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `x-goog-api-key` | 12 s | `POST /api/ai/ask` |
| **Aladhan** | Outbound | `GET https://api.aladhan.com/v1/timingsByCity` | None | 8 s | `GET /api/umrah/times` |
| **Google Fonts** | Build time | `next/font/google` fetch of Geist / Geist Mono | None | Next build | Typography; self-hosted after build |
| **npm registry** | Install/build | Package downloads | None | npm defaults | Dependencies |
| **Docker Hub** | Build/start | `node:24-alpine`, `mongo:7.0`, `mongo-express:1.0.2`, `docker/dockerfile:1` | None | Docker defaults | Images |

Beyond the services above there are **no other outbound calls at runtime**: no analytics, no telemetry, no CDN, no maps, no email provider. `NEXT_TELEMETRY_DISABLED=1` is set in the Docker image.

### 6.2 Stripe

- Hosted **Checkout Sessions** only; card data never reaches VoyaPro.
- **Where it lives:** Finance → **Encaisser** → choose a booking. The card method shows **Payer X en ligne** when `/api/health` reports `payments.enabled`; the amount defaults to the remaining balance.
- If Checkout returns `404` for a local-only booking, the sheet attempts automatic sync and retries.
- **Return flow:** `/finance?stripe=success&session_id=...` reads the session back, records `p_stripe_<sessionId>` locally (idempotent per session), and removes the return parameters. `stripe=cancel` only reports the cancellation.
- `mode=payment`, one line item named `Solde de réservation VoyaPro`.
- `success_url` → `${APP_URL}/finance?stripe=success&session_id={CHECKOUT_SESSION_ID}`; `cancel_url` → `${APP_URL}/finance?stripe=cancel`.
- Metadata: `tenantId`, `bookingId` on the session and the PaymentIntent; `client_reference_id` is the booking id.
- `customer_email` is set when the booking has a client with an email.
- The demo keeps Finance in TND and uses the configured Stripe presentment currency. A 100.125 TND payment produces an EUR 100.13 Checkout charge when configured for EUR, and the app records 100.125 TND. The numeric demo mapping has no exchange rate.
- Webhook signature: `t=<unix>,v1=<hex>`; the app rejects timestamps more than 300 s away and compares digests in constant time.
- Idempotency: the payment ID comes from the Checkout session ID. The return endpoint and webhook use the same atomic workspace update, so retries credit the booking once.
- Refunds, disputes, payment-method updates and the Stripe Customer Portal are **not** handled.

### 6.3 Gemini

- REST `generateContent`, no SDK.
- Default model: `gemini-3.1-flash-lite`, overridable with `GEMINI_MODEL`. Pick a *lite* id: Flash/Pro ids spend output tokens on thinking and can exceed the 12 s timeout or return `MAX_TOKENS` with `maxOutputTokens: 700`. Measured from the Docker container: `gemini-3.1-flash-lite` ~2–5 s, `gemini-3.5-flash-lite` ~24 s, `gemini-3.8-flash` `503` (overloaded), `gemini-2.5-flash-lite` retired.
- `system_instruction` fixes the role (French, concise, actionable, no invented numbers) and forbids client names, emails, phones and booking references.
- `generationConfig`: temperature `0.35`, `maxOutputTokens: 700`, `responseMimeType: "application/json"`, and a response schema requiring `text`, `bullets`, `chips`.
- The user prompt contains a JSON aggregate snapshot only: revenue, occupancy, pending balances, invoice counts, cancellation rate, average nightly rate, top hotels by active revenue (name, city, stars, rating, status, rooms, base price) and the forecast. No PII.
- Timeout: 12 s. Request question limit: 500 characters. Rate limit: 20 / 10 min / user, in memory.
- Failure handling: `503` not configured, `429` rate-limited, `502` upstream/blocked/empty; every error returns `fallback: "local"` and the UI keeps the heuristic answer.
- Nothing is persisted server-side; the conversation lives in the browser.

### 6.4 Briefing du jour

- `POST /api/reservations/briefing`, session required, 12 requests / 10 min / user.
- The five actions are always computed locally from the caller's workspace (`buildBriefingFacts` + `localBriefingLines`). The request body is ignored: a client cannot inject stays or amounts, and the tenant comes from the session.
- Optional rewrite by `GROQ_API_KEY` (default `openai/gpt-oss-20b`) or `OPENAI_API_KEY` (`gpt-4.1-mini`), 12 s timeout.
- Before the call, client names, booking references, dates and amounts are replaced by `[[C1]]` / `[[R1]]` / `[[D1]]` / `[[N1]]` tokens (`src/lib/briefing-tokens.ts`). Hotel and city names stay, like for the copilot.
- The answer is accepted only if every line carries back exactly the same tokens and digits, with no `transfert`/`virement` wording. Any drift, timeout or provider error returns the local lines with `source: "local"`.

### 6.5 Aladhan (Omra)

- `GET /api/umrah/times` is public and cached in memory for one hour.
- It calls `timingsByCity?city=Makkah|Madinah&country=Saudi Arabia&method=4` (Umm al-Qura) with an 8 s timeout; both cities are fetched in parallel.
- Prayer times are non-personal data. The client stores the last payload in `localStorage` (`voyapro.umrah.times.v1`), so the screen keeps showing times offline; the Hijri date and qibla are computed on the device, with no call.
- Nusuk permits, Rawdah booking and the Saudi eVisa have **no public API**. They remain checklist items and are never automated.

### 6.6 Not consumed yet

Planned integrations from `docs/USER_STORIES.md` — Open-Meteo, Nager.Date/`date-holidays`, Frankfurter, REST Countries, Nominatim/OSM, OSRM, Brevo/Resend, Upstash Redis, Sentry, `pdf-lib`, `qrcode`, `ical-generator`/`node-ical`, `Recharts`, `fuse.js`, `papaparse`, `tesseract.js` — are **not** installed or called. They are roadmap items, not current dependencies.

---

## 7. Configuration

Copy `.env.example` to `.env` for local development or Compose. `.env` is ignored by Git.

### 7.1 MongoDB and containers

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` | Host-side connection (`npm run dev`/`npm start`) |
| `MONGODB_DB` | `voyapro` | Database name |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | `voyapro` / `voyapro_dev` | MongoDB root credentials used by Compose |
| `MONGO_EXPRESS_USER` / `MONGO_EXPRESS_PASSWORD` | `admin` / `voyapro_admin` | Mongo Express basic auth |
| `APP_PORT` | `3000` | Published app port |
| `MONGO_PORT` | `27017` | Published MongoDB port |
| `MONGO_EXPRESS_PORT` | `8081` | Published Mongo Express port |

Docker Compose overrides `MONGODB_URI` with the internal `mongo` hostname. If you rotate `MONGO_ROOT_*`, update `MONGODB_URI` too.

### 7.2 Auth and seeding

| Variable | Default | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | dev fallback | JWT signing key — set a long random value (`openssl rand -base64 48`) |
| `AUTH_COOKIE_SECURE` | `false` | Send the cookie over HTTPS only; set `true` behind TLS |
| `DEFAULT_ADMIN_ENABLED` | `true` | Seed the default admin on an empty `users` collection |
| `DEFAULT_ADMIN_EMAIL` | `admin@admin.com` | Seeded administrator email |
| `DEFAULT_ADMIN_PASSWORD` | `admin` | Seeded administrator password — change before first launch |
| `DEFAULT_ADMIN_NAME` | `Admin VoyaPro` | Seeded administrator display name |
| `AUTO_SEED` | `true` | Seed an empty MongoDB at startup and on bootstrap |
| `SEED_TOKEN` | empty | Optional token accepted by `POST /api/seed` |

`AUTO_SEED=false` disables both the startup seed and the bootstrap auto-seed. `DEFAULT_ADMIN_*` only apply while `users` is empty.

### 7.3 Stripe

| Variable | Default | Purpose |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | empty | Enables Checkout; empty → `503` |
| `STRIPE_WEBHOOK_SECRET` | empty | Verifies `Stripe-Signature`; empty → webhook `503` |
| `STRIPE_CURRENCY` | `tnd` | Checkout presentment currency. Use the demo account's supported currency, such as `eur`. The workspace ledger uses TND. |
| `APP_URL` | request origin | Base URL for success/cancel redirects; must be `http(s)` |

### 7.4 Gemini

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | empty | Enables the server copilot |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Model id; Google retires ids regularly — prefer a `-lite` id so answers fit the 12 s timeout |

### 7.5 Briefing

| Variable | Default | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | empty | Enables the briefing rewrite through Groq |
| `OPENAI_API_KEY` | empty | Fallback rewrite provider when Groq is absent |

Without either key the briefing still works: it is computed locally.

### 7.6 Runtime

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | — | `production` in the Docker image |
| `PORT` | `3000` | Standalone server port |
| `HOSTNAME` | `0.0.0.0` | Docker bind address |
| `NEXT_TELEMETRY_DISABLED` | `1` in Docker | Disables Next.js telemetry |

---

## 8. PWA and offline mode

- Manifest generated by `src/app/manifest.ts`: name, short name, 192/512/maskable icons, standalone display, portrait orientation, theme color, French locale, shortcuts for new booking/hotels/copilot.
- The service worker is registered **only in production** (`npm run build && npm start` or Docker). Development keeps HMR clean.
- Strategy: network-first for navigations and RSC payloads, stale-while-revalidate for static assets, precache of the shell, offline page and the chunks needed to hydrate it.
- `/offline` is a full-screen experience: connection state, local data snapshot, quick links, available features, sync queue and privacy reminder. The offline banner links to it.
- The service worker **never intercepts `/api/*`**, so auth, sync, health, checkout and webhooks stay network-only.
- **Installer VoyaPro** (dashboard card and Settings) opens the browser’s native install dialog. `beforeinstallprompt` is captured by an inline script in the root layout and kept on `window`, so an event fired before login or before React mounts is not lost.
- When the browser has not offered the prompt (Firefox, unsupported platform, already-running dev server), the same button opens a French help sheet with step-by-step instructions per platform (Chrome/Edge/Safari desktop, Android, iOS Safari) and, in development, the command to run the production build.
- Firefox desktop does not implement `beforeinstallprompt`; recent Windows builds can pin the site as an experimental taskbar app (`about:preferences#experimental` → “Add sites to your taskbar”), otherwise use Chrome/Edge/Safari for a true standalone window. Firefox on Android uses its own “Installer / Ajouter à l’écran d’accueil”.
- Installing adds a home-screen/desktop shortcut and a standalone window; it does not download a store package or change data access.
- Updates are surfaced in Settings; **Vider le cache** clears PWA caches.

Testing offline mode:

```bash
npm run build
npm start
```

1. Open `http://localhost:3000` and browse a few pages.
2. DevTools → **Application → Service workers** → **Offline**.
3. Reload: the app stays usable and local writes are kept.
4. Open a previously unvisited workspace page. The service worker serves the precached workspace.
5. Go online with a valid session and confirm the queued edit reaches MongoDB before it is marked synced.

---

## 9. Business rules

All rules are implemented in `src/lib/domain.ts` and `src/lib/store.ts` and are enforced by the **local UI**, not by the generic CRUD API.

- **Currency and tax:** TND, `fr-FR`, 10 % VAT; the rate is frozen on the booking at creation time.
- **Quote:** `nights = checkOut - checkIn`, `subtotal = nights × nightlyRate × rooms`, `taxes = 10 %`, `total = subtotal + taxes`, suggested deposit = 30 %.
- **Availability:** the minimum free rooms across every night of the stay; active bookings are not `cancelled` or `no_show`; the booking being edited is excluded.
- **Booking validation:** known client, active hotel, checkOut after checkIn, at least 1 room and 1 guest, at most 4 guests per room, active agency if one is selected, sufficient availability.
- **Lifecycle:** `pending → confirmed → checked_in → checked_out`; `cancelled` and `no_show` are terminal. Invalid jumps are rejected.
- **Cancellation refund:** 100 % at least 48 h before arrival, 50 % between 24 h and 48 h, 0 % under 24 h. Refund is capped at the amount paid; linked invoices are cancelled.
- **Payments:** amount > 0 and ≤ `total - paid`; a full payment confirms a pending booking.
- **Invoices:** one active invoice per booking; numbering `VPY-YYYY-NNNN`; due date D+15; `paid` wins over `overdue`; `draft` and `cancelled` never auto-change.
- **Agencies:** commission 0–50 %; activation requires a contract start; a suspended agency cannot be used for a new booking; deletion blocked when clients or bookings are attached.
- **Hotels:** room count cannot shrink while active/upcoming stays exist; deletion blocked when any booking references the hotel; archiving keeps history.
- **Clients:** case-insensitive unique email; deletion blocked when bookings exist.

---

## 10. Demo data and seeding

### 10.1 What the demo contains

`createSeedDatabase()` in `src/lib/seed.ts` builds a dataset anchored around today's date:

| Collection | Count | Notes |
| --- | --- | --- |
| Hotels | 7 | Tunis, Sousse, Hammamet, Djerba… |
| Agencies | 5 | Active, pending, suspended |
| Clients | 12 | Individuals and companies |
| Bookings | 18 | Around today, all lifecycle states |
| Payments | 15 | Card, cash, transfer, refunds |
| Invoices | 12 | Paid, sent, overdue |
| Outbox | 0 | Empty on a fresh demo |
| **Total** | **69** | Domain records |

All names, addresses, phone numbers and companies are fictional.

### 10.2 Where it is seeded

- **Browser:** on first load, `createSeedDatabase()` is written to `localStorage` under `voyapro.db.v1`.
- **MongoDB:** at server startup when all domain collections are empty (instrumentation), and again on `GET /api/bootstrap` if still empty.
- **Manual reset:** **Settings → Reset demo** (confirmation) for the browser; `POST /api/seed` or **Push** for the server.

### 10.3 Reset and export

| Action | Scope | Effect |
| --- | --- | --- |
| Settings → Reset demo | Browser | Replaces local data with the demo |
| Settings → Export as JSON | Browser | Downloads the full local database |
| Settings → Push (admin) | MongoDB | Replaces the tenant snapshot with local data |
| Settings → Restore | Browser | Replaces local data with the MongoDB snapshot |
| `POST /api/seed` | MongoDB | Replaces tenant domain collections with the demo; users are kept |
| `docker compose down -v` | MongoDB volume | Deletes everything, including users |

Auto-seed **never overwrites** existing data. A populated database logs `seed skipped`.

---

## 11. Verification and troubleshooting

### 11.1 Checks that must pass

```bash
npm run lint
npm run typecheck
npm run build
```

The production build lists every route; confirm the API routes and pages are present.

### 11.2 Smoke tests

```bash
# Stack up
docker compose up --build -d
docker compose ps

# Health (retries until Mongo is ready)
curl http://localhost:3000/api/health

# Seed log
docker compose logs app | grep "\[seed\]"

# Login + snapshot
curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -c cookies.txt \
  -d '{"email":"admin@admin.com","password":"admin"}'
curl -b cookies.txt http://localhost:3000/api/bootstrap | head -c 400

# Anonymous calls must be rejected
curl -i http://localhost:3000/api/clients

# A non-admin account must get 403 on sync/seed
# (register a second account, keep its cookie, then:)
curl -i -b ops-cookies.txt -X PUT http://localhost:3000/api/sync \
  -H "Content-Type: application/json" -d '{"database":{}}'
```

### 11.3 Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `/api/health` returns `503` | MongoDB not ready or credentials mismatch | `docker compose ps`; check `MONGODB_URI` vs `MONGO_ROOT_*` |
| `401` on `/api/bootstrap` | No/expired session | Log in again; cookie is 7 days and httpOnly |
| Login says invalid credentials | Default admin was never seeded (database already had users) or wrong password | Inspect `users`; reset carefully or use an existing account |
| `403` on sync/seed | Account is not `admin` | Use the seeded admin or an admin account |
| No Stripe button in Finance | `/api/health` reports `payments.enabled: false` | Set `STRIPE_SECRET_KEY` and restart; manual payments remain available |
| Checkout returns `503` | `STRIPE_SECRET_KEY` missing | Set it and restart the app |
| Checkout returns `502` | Stripe rejected the request (currency, amount, key) | Read the app log; check `STRIPE_CURRENCY` and the booking balance |
| Webhook returns `400` | Wrong `STRIPE_WEBHOOK_SECRET` or raw body changed by a proxy | Use `stripe listen --forward-to localhost:3000/api/webhooks/stripe`; do not reformat the body |
| Webhook returns `503` | `STRIPE_WEBHOOK_SECRET` missing | Set it and restart |
| Gemini returns `503` | `GEMINI_API_KEY` missing | Set it; the local copilot still works |
| Gemini returns `429` | 20 questions / 10 min / user | Wait for `Retry-After`; restart clears the in-memory window |
| Gemini returns `502` | Upstream error, timeout, blocked prompt, empty answer | Check the log; the UI falls back locally |
| Cookie not sent over HTTPS | `AUTH_COOKIE_SECURE=false` behind TLS, or `true` on plain HTTP | Match the flag to the scheme |
| Service worker serves stale UI | Old cache after a deploy | Settings → **Vider le cache**, or hard reload |
| `npm start` fails after build | `.next/standalone` missing | Run `npm run build`; `postbuild` prepares the bundle |
| Compose cannot bind port 3000 | Another process uses it | Set `APP_PORT=3001` in `.env` |
| Docker scripts stop at “Checking Docker” | Docker Desktop/daemon not running | Start Docker Desktop or `dockerd`; rerun |

### 11.4 Fresh-database verification

Use a disposable database name so you never touch real data:

```bash
# Start a one-off app container against an empty DB
docker run -d --rm --name voyapro-seedcheck --network voyapro_default \
  -p 3011:3000 \
  -e MONGODB_URI="mongodb://voyapro:voyapro_dev@mongo:27017/?authSource=admin" \
  -e MONGODB_DB=voyapro_seedcheck \
  -e AUTO_SEED=true voyapro-app

sleep 5
curl http://localhost:3011/api/health
docker logs voyapro-seedcheck | grep "\[seed\]"

# Check that the demo clients, hotels, bookings, payments and invoices are present.

docker rm -f voyapro-seedcheck
```

Then drop the test database in `mongosh`. `AUTO_SEED=false` must leave it empty; a normal restart against a populated database must log `seed skipped`.

---

## 12. Known limitations and TODOs

### 12.1 Product and data

- [ ] Sync uses full workspace snapshots with record-level merge. Large workspaces are constrained by browser quota and MongoDB's document size limit.
- [ ] **Single workspace.** `DEFAULT_TENANT_ID = "default"`; no workspace creation, invitation, selector or per-workspace branding. `AUTH-07`.
- [ ] Finance remains a trusted staff snapshot role. Fine-grained restrictions within staff snapshots and assignment-scoped portal data are planned.
- [ ] **No team management.** Cannot invite, deactivate or re-role teammates. `AUTH-10`.
- [ ] **No password change/reset or email verification.** The only way to rotate the admin password is to set it before first launch or clear `users`. `AUTH-08`.
- [ ] **No login rate limiting or lockout.** `AUTH-09`.
- [ ] **No audit log.** Actor, before/after and timestamps are not recorded server-side. `PLT-06`.
- [ ] **No pagination or server-side search.** `GET /api/{collection}` returns the whole tenant collection.
- [ ] **Generic CRUD bypasses business rules.** Direct API calls can create states the UI refuses.
- [ ] Reconnection sync requires the app to be open. Automated regression scripts cover the store, charts, localization, Stripe demo and offline behavior.
- [ ] **In-app roadmap copy is stale.** `/settings` still lists the LLM assistant as "Prévu" and names OpenAI/Ollama; Gemini is implemented. README and `docs/` are authoritative.
- [ ] **`docs/USER_STORIES.md` has one stale sentence** claiming domain APIs are unprotected; they require a session.

### 12.2 Reservations, hotels, clients, agencies

- [ ] No calendar, drag-to-extend stays, holds/options with expiry, group bookings, waitlist, iCal, automatic no-show flag. `BKG-08`…`BKG-14`.
- [ ] No seasonal/date-range rates, room types, maintenance block-outs, min-stay/CTA/CTD, geocoding/maps, photo gallery, cost/margin per hotel. `HTL-06`…`HTL-14`.
- [ ] No agency contract expiry, credit limits, aging, statements, portal, allotments, KYC documents. `AGY-06`…`AGY-12`.
- [ ] No client merge/dedupe, consent/GDPR workflow, RFM/LTV segments, loyalty automation, portal, document uploads, CSV import. `CLI-06`…`CLI-13`.

### 12.3 Finance and payments

- [ ] No server-side PDF, QR code, email delivery, reminder ladder, automated collections, credit notes, daily cash close, multi-currency/FX, payment-to-invoice allocation, bank import. `PAY-09`…`PAY-17`.
- [ ] Stripe demo payments use a numeric mapping into TND. Real foreign currency settlement and exchange-rate accounting are outside the demo flow.
- [ ] Stripe refunds, disputes, PaymentIntent failures and the Customer Portal are not handled.
- [ ] No subscription billing or multi-tenant billing.

### 12.4 Copilot and AI

- [ ] Gemini needs an API key and is subject to free-tier quotas; the default model id can be retired.
- [ ] Rate limiting is in memory and per process; a multi-instance deployment needs Redis or a Mongo TTL window.
- [ ] No streaming, conversation persistence or tool calling.
- [ ] Questions are limited to 500 characters; answers are capped at 800 characters / 4 bullets / 3 chips.
- [ ] The local heuristics are deterministic rules, not a trained model.

### 12.5 Security and operations

- [ ] No CSRF token; protection relies on `SameSite=Lax` and same-origin JSON.
- [ ] No security headers beyond `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`; no CSP/HSTS in the app config.
- [ ] No TLS reverse proxy, backups, monitoring, alerting or log aggregation in the repository. `PLT-08`.
- [ ] MongoDB runs standalone in Compose (no replica set, no transactions).
- [ ] No request throttling on auth or CRUD routes beyond the AI limiter.
- [ ] `localStorage` is unencrypted and roughly 5 MB; unsuitable for large multi-user datasets.
- [ ] Service worker is production-only, so offline behavior cannot be tested in `npm run dev`.
- [ ] Google Fonts are fetched during `npm run build`; an offline build needs a font cache or local font files.
- [ ] `npm audit` currently reports no production vulnerabilities; dev-tool advisories must be rechecked after dependency updates.

---

## 13. Roadmap and expansion prospects

### 13.1 Delivery order

| Phase | Scope | Why it matters |
| --- | --- | --- |
| **P0 — Shipped** | Local MVP, auth, tenant scoping, snapshot sync, auto-seed, default admin, landing page, Stripe Checkout + webhooks, Gemini copilot, PWA, Umrah preparation (prayer times, qibla, checklist), one-command launch | A coherent, demoable product today |
| **P1 — Trust** | Workspace onboarding, invitations, per-action roles, audit log and CI | Build on revisioned workspace sync |
| **P2 — Money** | Server-side PDF + QR, email delivery (Brevo/Resend), reminder ladder, aging/dunning, credit notes, payment allocation | Collect cash without manual work |
| **P3 — Revenue** | Calendar + drag, holds with expiry, seasonal/date-range rates, room types, block-outs, min-stay/CTA/CTD, apply price advice everywhere | Sell the right room at the right price |
| **P4 — Partners** | Contract expiry, credit limits, agency statements, performance scorecard, agency portal, allotments | Make B2B partnerships profitable and enforceable |
| **P5 — Clients** | Merge/dedupe, consent + export/delete, client portal, document uploads, CSV import, RFM/LTV, NPS | Data quality, compliance and retention |
| **P6 — Integrations** | Open-Meteo, Nager.Date, Frankfurter, Nominatim/OSM, OSRM, iCal, local PSP (Konnect/Flouci/Paymee) | Market-aware operations and real TND collection |
| **P7 — Operations** | MongoDB replica set + transactions, Redis rate limits, backups, monitoring/Sentry, TLS, CSP/HSTS, CI/CD | Production readiness |

### 13.2 Expansion prospects

- **Per-entity API + offline replay:** replace the snapshot with idempotent entity endpoints, an outbox replay worker and background sync (`PLT-05`, `PLT-09`).
- **True multi-tenancy:** workspace creation, invitations, a selector, per-workspace settings and billing.
- **Channel manager lite:** iCal import/export first, then OTA APIs; imported blocks visually distinct from owned bookings.
- **Revenue management:** weather/holiday signals, competitor benchmarks, minimum-stay rules, automated rate plans.
- **Client and agency portals:** magic-link read-only access to bookings, invoices and statements using the existing `jose` dependency.
- **Document automation:** deterministic PDF invoices, statements, receipts, QR verification, email templates.
- **Payments:** Stripe for foreign entities, a Konnect/Flouci/Paymee adapter for Tunisia, deposits/balance links, refunds and reconciliation.
- **Data quality:** CSV import/export, deduplication, bank statement matching, receipt OCR with `tesseract.js`.
- **Analytics:** RFM/LTV, agency scorecards, aging buckets, occupancy and ADR dashboards with `Recharts`.
- **Mobile packaging:** wrap the PWA with Capacitor/Tauri for store distribution while keeping the same API.
- **AI expansion:** streaming answers, persisted conversations, tool calls over read-only aggregates, and an evaluation set for answer quality.
- **Commercial packaging:** subscription plans, usage limits per workspace, onboarding wizard.

### 13.3 Explicitly out of scope for now

- General ledger, payroll and tax filing.
- A consumer-facing booking engine and public card payments.
- Full Booking.com/Expedia channel-manager certification.
- Native mobile apps (the PWA is the mobile strategy).
- Automatic bank feeds (manual import only, once `PAY-16` lands).

---

## 14. Project layout

```text
src/
  app/
    api/
      [collection]/[id]/route.ts   generic CRUD
      ai/ask/route.ts              Gemini copilot
      auth/                        register, login, logout, me
      bootstrap/route.ts           snapshot + auto-seed
      health/route.ts              ping + feature flags
      payments/checkout/route.ts   Stripe Checkout (POST/GET)
      seed/route.ts                demo reset
      sync/route.ts                admin snapshot push
      umrah/times/route.ts         cached Aladhan proxy
      webhooks/stripe/route.ts     signed webhook
    agencies/                      list, new, detail
    assistant/                     copilot
    clients/                       list, new, detail
    finance/                       payments, invoices, printable invoice
    hotels/                        list, new, detail
    login/ register/               standalone auth pages
    offline/                       full-screen offline experience
    reservations/                  list, new, detail, edit
    settings/                      account, PWA, backend, data
    umrah/                         Omra preparation
    layout.tsx page.tsx manifest.ts
  components/                      shell, UI kit, icons, PWA, auth, backend panel
  features/                        domain views
  lib/
    types.ts                       domain model
    domain.ts                      pricing, availability, transitions, KPIs
    store.ts                       CRUD, business actions, persistence, outbox
    seed.ts                        demo data
    ai.ts                          forecasts, pricing, risks, local assistant
    api.ts                         browser HTTP client
    auth.ts                        roles and public user types
    config.ts                      product identity, storage key, guest profile
    format.ts                      dates, money, labels
    umrah.ts                       Hijri, qibla, prayer helpers, checklist
    server/
      auth/                        scrypt users, JWT session, guards, schemas
      ai/                          Gemini client, aggregates, rate limit
      payments/                    Stripe REST, signatures, reconciliation
      collections.ts               allowed collections and id prefixes
      http.ts                      no-store JSON responses
      mongo.ts                     cached MongoDB client
      repository.ts                tenant-scoped reads/writes, indexes, seed, sync
      schemas.ts                   Zod validation for entities and snapshots
      tenant.ts                    DEFAULT_TENANT_ID
  instrumentation.ts               Next.js startup hook (Edge-safe)
  instrumentation-node.ts          startup seed on the Node runtime
public/
  sw.js                            service worker
  icons/                           generated PWA icons
scripts/
  generate-icons.mjs               icon generation
  prepare-standalone.mjs           assets for `npm start`
  start.ps1 start.sh               one-command launch
  stop.ps1  stop.sh                stop / destructive reset
docs/
  BLUEPRINT.md                     French functional and technical reference
  USER_STORIES.md                  epics, stories, status, free APIs, backlog
  BACKEND_PLAN.md                  backend/auth/payments/AI decisions
Dockerfile                         Next.js standalone image
docker-compose.yml                 app + MongoDB + Mongo Express
.env.example                       development variables
```

---

## 15. License

Private demo project. All rights reserved.
