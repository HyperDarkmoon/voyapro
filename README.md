# VoyaPro

**Travel operations, under control** — a mobile-first PWA for managing bookings, hotels, clients, B2B agencies, payments and invoices, with a local analytics copilot and full offline mode.

> **Local-first** demo: data lives in the browser and the app stays usable offline. A Next.js + MongoDB backend is included for persistence and explicit sync, with no mandatory server dependency.
>
> Full blueprint (French): [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md)
> User stories, status and backlog: [`docs/USER_STORIES.md`](docs/USER_STORIES.md)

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
| **Copilot** | Local chat, 7/30-day forecasts, actionable pricing advice, cancellation risk |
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
- **AI**: local heuristics (no API key, no data sent anywhere)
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

The production image uses `output: "standalone"` and a multi-stage build. The `app` service waits for MongoDB to become `healthy`. The first `GET /api/bootstrap` (the **Restore** button or `curl`) seeds the demo dataset when the database is empty.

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

Reset: **Settings → Reset demo** (confirmation required). Export: **Export as JSON**. On the server, `GET /api/bootstrap` seeds MongoDB with the same dataset when the database is empty; **Settings → Backend & synchronization** then lets you push or restore the snapshot.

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
    api/               backend: health, bootstrap, sync, seed, CRUD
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
      mongo.ts         cached MongoDB connection
      schemas.ts       Zod validation for entities and snapshots
      repository.ts    reads/writes, indexes, seed, sync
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

The backend is embedded in Next.js as **route handlers**: there is no second server to deploy. The official `mongodb` driver manages the collections, Zod validates entities and snapshots, and indexes enforce integrity (client emails, booking references, invoice numbers, foreign keys).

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

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | MongoDB ping + per-collection counts (503 when unavailable) |
| `GET` | `/api/bootstrap` | Full snapshot; auto-seed when all collections are empty |
| `PUT` | `/api/sync` | Replace the server snapshot — body `{ "database": { ... } }` |
| `POST` | `/api/seed` | Reset the demo dataset (optional token) |
| `GET` / `POST` | `/api/{collection}` | List / create |
| `GET` / `PATCH` / `DELETE` | `/api/{collection}/{id}` | Read / partial update / delete |
| `POST` | `/api/auth/register` | Create an account and start a session |
| `POST` | `/api/auth/login` | Verify credentials and start a session |
| `POST` | `/api/auth/logout` | Clear the session cookie |
| `GET` | `/api/auth/me` | Current user, or `{ "user": null }` |

Examples:

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/bootstrap > snapshot.json
curl -X POST http://localhost:3000/api/seed \
  -H "x-seed-token: $SEED_TOKEN"
```

`AUTO_SEED=false` disables automatic seeding. If `SEED_TOKEN` is set, `POST /api/seed` requires `x-seed-token` or an `Authorization: Bearer` header.

### Accounts & authentication

Accounts live in the `users` collection: unique lowercase email, Node `scrypt` password hash (no plaintext, no external auth provider), role and creation date. The first account created becomes `admin`; every following account gets the `operations` role.

Sessions are stateless signed JWTs (`HS256`, 7 days) stored in an httpOnly `voyapro_session` cookie with `SameSite=Lax`. `AUTH_COOKIE_SECURE=true` is required when the app is served over HTTPS. `AUTH_SECRET` signs the tokens and must be replaced with a long random value outside local development.

```bash
# Register (email must be unique, password >= 8 chars with a letter and a digit)
curl -i -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"name":"Chedly Badri","email":"chedly@example.tn","password":"voyapro2026"}'

# Log in and reuse the session cookie
curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"chedly@example.tn","password":"voyapro2026"}'

curl http://localhost:3000/api/auth/me -b cookies.txt
curl -X POST http://localhost:3000/api/auth/logout -b cookies.txt
```

Status codes: `201` on registration, `200` on login, `400` for invalid payloads, `409` for an already used email, `401` for wrong credentials, `503` when MongoDB is unreachable.

The UI exposes `/register`, `/login`, the account panel in **Settings**, and login/logout shortcuts in the sidebar and mobile menu. The local-first app remains fully usable without an account.

> 🔒 **The domain APIs (`/api/{collection}`, `/api/sync`, `/api/bootstrap`, `/api/seed`) are not protected yet.** Accounts and sessions are in place, but authorization, per-user/per-tenant data isolation, rate limiting and email verification are intentionally left for the next phase.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://voyapro:voyapro_dev@localhost:27017/?authSource=admin` | Host / app connection |
| `MONGODB_DB` | `voyapro` | Database name |
| `AUTH_SECRET` | dev fallback | Session JWT signing key — set a real random value |
| `AUTH_COOKIE_SECURE` | `false` | Send the session cookie over HTTPS only |
| `AUTO_SEED` | `true` | Automatically seed an empty database |
| `SEED_TOKEN` | empty | Optional protection for `POST /api/seed` |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | `voyapro` / `voyapro_dev` | Container root credentials |
| `MONGO_EXPRESS_USER` / `MONGO_EXPRESS_PASSWORD` | `admin` / `voyapro_admin` | Mongo Express access |
| `APP_PORT` / `MONGO_PORT` / `MONGO_EXPRESS_PORT` | `3000` / `27017` / `8081` | Published ports |

> ⚠️ The backend now supports accounts and sessions, but it still has no authorization or multi-tenancy and the domain APIs are open. It is intended for local development and private demos; do not expose it publicly without a reverse proxy, TLS, API protection and backups. For real production use: per-tenant scoping, MongoDB replica set, transactions and granular roles.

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
- Accounts and sessions exist, but the domain APIs are still unprotected: no authorization, tenant isolation, rate limiting, password reset or email verification.
- AI is heuristic and intentionally simple; the contracts are ready for a server-side LLM or statistical engine.
- `localStorage` (~5 MB) is fine for the demo, not for multi-user production.
- MongoDB runs standalone in Compose (no multi-document transactions); plan for a replica set in production.

---

## Next steps

1. Protect the domain APIs: session checks, role-based authorization, per-tenant scoping and rate limiting.
2. Wire store actions to business endpoints (server-side `domain.ts` validation, optimistic cache, per-entity sync).
3. MongoDB replica set + transactions and a conflict-resolution strategy.
4. Server-side PDF and transactional numbering.
5. IndexedDB + Background Sync for robust offline support.
6. Server-side LLM with guardrails and citations.
7. Vitest + Playwright tests, API smoke tests, GitHub Actions CI.
8. TLS reverse proxy, MongoDB backups, password reset and email verification.

---

## License

Private demo project. All rights reserved.
