# VoyaPro — Handoff

> **3 November 2026:** Finance/data-integrity audit, expenses, internal staff Umrah dossiers, FR/EN interface and verified Gemini fallback. See [audit notes](docs/AUDIT_FINANCE_I18N.md) for behaviour, validation and remaining limits.

> **2 November 2026 handoff:** see [Offline workspace and Umrah companion](docs/OFFLINE_AND_UMRAH.md). The new canonical Mongo collection is `workspace_snapshots`; include it in backups. Automatic sync replaces the simulated replay. The production offline client creation → reconnect → server persistence path was verified. The older snapshot below is retained for historical setup context.

**Last updated:** 31 October 2026
**Branch:** `dev` — four commits ahead of `origin/dev` (`4864523`): docs, logout, landing, Umrah
**Stack:** Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind 4 · MongoDB 7 · Docker Compose

This document is the short path for someone picking the project up. The long references are
[`README.md`](README.md) (how it works), [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md) (French functional
spec), [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md) (backend decisions) and
[`docs/USER_STORIES.md`](docs/USER_STORIES.md) (epics and backlog).

---

## 1. Where the product stands

| Area | State |
| --- | --- |
| Local-first domain (bookings, hotels, clients, agencies, finance) | ✅ Working, editable offline, persisted in `localStorage` |
| Accounts (register / login / JWT cookie / roles / logout) | ✅ Working — `/settings`, sidebar account row and mobile “Plus” sheet |
| Mongo persistence | ✅ Explicit snapshot push / restore from Settings |
| Stripe Checkout | ✅ Hosted session from Finance → Encaisser, return-flow confirmation, server-side reconciliation, optional webhook |
| Gemini copilot | ✅ `gemini-3.1-flash-lite`, anonymised aggregates, local fallback |
| Daily briefing | ✅ Local by default, optional rewrite by Groq/OpenAI with tokenised PII |
| MiniLM hotel recommendation | ✅ In-browser embeddings, filtered by real availability |
| PWA / offline | ✅ Installable, service worker, offline page |
| Umrah | ✅ Preparation screen: Hijri, prayer times Makkah/Madinah, qibla, persisted checklist, offline cache. Departures/pilgrim files are still roadmap — see `docs/UMRAH.md` |

Recent work (newest first):

```
feat(umrah): add the preparation screen with cached prayer times
b3a8e87 feat(landing): animate the landing page with local SVG destinations
475972f feat(shell): add logout to the sidebar and mobile sheet
d7b91c3 docs: add handoff run book and Umrah API research
4864523 fix(bookings): only recommend hotels with free rooms for the dates
a06ca5f fix(ai): authenticate and anonymise the daily briefing
f356077 fix(ai): default to gemini-3.1-flash-lite, the id that answers in time
```

---

## 2. Run it

```powershell
# Full stack (app :3000, Mongo :27017, Mongo Express :8081)
Copy-Item .env.example .env      # then fill the keys you need
docker compose up -d --build
```

Host-side development instead of Docker:

```powershell
npm ci
npm run dev            # http://localhost:3000
npm run typecheck
npm run lint
npm run build
```

Deploying to Vercel (app on serverless functions, database on MongoDB Atlas) is covered by
[`docs/VERCEL.md`](docs/VERCEL.md): Atlas setup, environment variables, Stripe webhook,
service-worker stamping per deploy and preview-database isolation.

### Accounts

| Account | Credentials |
| --- | --- |
| Default admin | `admin@admin.com` / `admin` |
| Demo user | `demo@voyapro.tn` / `demo1234` (if seeded) |
| Mongo Express | `admin` / `voyapro_admin` |

### Database

- Compose publishes Mongo on `MONGO_PORT` (default `27017`).
- **Known conflict:** a locally installed Windows *MongoDB 8.2* service also listens on
  `127.0.0.1:27017`. Compass and host-side tools then reach the wrong server and fail auth.
  Use `mongodb://voyapro:voyapro_dev@[::1]:27017/voyapro?authSource=admin`, or stop the Windows
  service (`Stop-Service MongoDB`), or change `MONGO_PORT` to `27018`.
- Root credentials: `voyapro` / `voyapro_dev` (from `.env`).

---

## 3. Environment

`.env` is git-ignored. Never commit real keys.

| Variable | Meaning |
| --- | --- |
| `AUTH_SECRET` | JWT signing key — replace the dev fallback |
| `MONGODB_URI`, `MONGODB_DB` | Mongo connection (Compose overrides the host) |
| `DEFAULT_ADMIN_*` | First-run admin |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CURRENCY` | Cards. Keys and webhook secret are empty in Git |
| `APP_URL` | Checkout success/cancel base URL |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Copilot. Model default: `gemini-3.1-flash-lite` |
| `GROQ_API_KEY`, `OPENAI_API_KEY` | Optional daily-briefing rewrite (Groq wins) |

Two practical notes:

1. `docker compose` forwards `GROQ_API_KEY` from the **Windows user environment** if it exists, even
   when it is not in `.env`. That is why the briefing may answer `source: "model"` on a machine where
   `.env` only lists Gemini.
2. Stripe is a French test account with `charges_enabled=false`: creating sessions in **EUR** works,
   **TND is rejected** (`Invalid currency: tnd`). A real card payment has not been completed.

---

## 4. What is verified

- `npm run typecheck`, `npm run lint`, `npm run build` clean on `dev`.
- Docker image builds and starts (`/api/health` 200), Mongo healthy, demo seed present.
- Gemini: `POST /api/ai/ask` → **200**, `source=gemini`, 2–3 s; UI badge “Gemini · agrégats”;
  `gemini-3.1-flash-lite` measured at 1.9–5.4 s from inside the container (the 12 s timeout holds).
- Briefing: anonymous `POST /api/reservations/briefing` → **401**; signed-in → 200, five lines;
  names/references/amounts tokenised before the provider call; token and digit drift rejected.
- MiniLM recommendation: browser download, three scored hotels, budget and availability respected.
- Stripe: session creation tested with test keys; success-return confirmation tested with a mocked
  API and with the real session id; replay is idempotent.
- Logout: sidebar icon and mobile “Plus” sheet both clear the session (`/api/auth/me` → `user: null`),
  show the toast and land on `/`.
- Landing: hero orbs, marquee, three SVG destination cards, scroll reveal opacity 0 → 1, reduced-motion
  respected, zero console errors.
- Umrah: `/api/umrah/times` → `source=aladhan` (Fajr 05:06, Hijri 20 Joumada al-oula 1448); checklist
  toggles persist in `localStorage` and survive reload; the container serves `/umrah` with no console
  errors, even with the service worker cache cleared first.

---

## 5. Architecture in one screen

```
src/app/                 routes (pages + route handlers)
  api/ai/ask             Gemini copilot
  api/reservations/briefing   daily briefing (session, rate-limited)
  api/payments/checkout  Stripe session create/retrieve
  api/webhooks/stripe    signed webhook
src/lib/store.ts         local-first domain store + sync
src/lib/domain.ts        business rules (availability, pricing, statuses)
src/lib/api.ts           client HTTP helpers (ApiError, Stripe, copilot)
src/lib/server/          server-only: auth, repository, Stripe, AI
src/features/            screens and feature components
src/components/          shell, UI kit, PWA, auth provider
```

Local-first rule: **domain writes happen in the browser**; the server is used for accounts, the
snapshot (`/api/sync`), Stripe and AI. Keep that boundary when adding features.

---

## 6. Conventions and guardrails

- French UI, TND, mobile-first, offline-first. Do not add a network round-trip to a domain write.
- Every AI call keeps the local fallback and never receives names, emails, phones or booking refs.
- Server routes: `requireUser()` + rate limit when they cost money or call a model.
- One topic per commit, conventional messages (`feat(area): …`, `fix(area): …`, `docs: …`).
- No secrets in Git; `.env` stays ignored.
- Verify with `typecheck`, `lint`, `build`, then the Docker stack and a browser pass.

---

## 7. Next tasks (in order)

1. **Umrah departures** — implement the `UmrahDeparture` / `Pilgrim` model from `docs/UMRAH.md`
   in the local store (capacity, room types, passport expiry), then link each departure to bookings.
2. **Pilgrim documents** — visa/Nusuk/permit status, expiry alerts, rooming list, printable dossier.
3. **Umrah programme** — ziyarat stops, transport, pricing per room type, agency commission.
4. **Backlog** — password reset/change, invoice PDF, per-user rate-limit store, Stripe webhook secret
   in production, E2E tests.

---

## 8. Gotchas that cost time

| Symptom | Cause / fix |
| --- | --- |
| Compass “Authentication failed” | Windows MongoDB on `127.0.0.1:27017`; use `[::1]` or stop the service |
| `POST /api/ai/ask` 502 + timeout | Wrong/overloaded model; use `gemini-3.1-flash-lite` |
| Copilot `503` | `GEMINI_API_KEY` not passed to the container |
| Stripe `Invalid currency: tnd` | French test account; set `STRIPE_CURRENCY=eur` |
| Webhook `503` | `STRIPE_WEBHOOK_SECRET` empty (expected locally) |
| Briefing answers `source: "local"` | No `GROQ_API_KEY`/`OPENAI_API_KEY`, or the model drifted from the tokens |
| MiniLM first run is slow | One-time model download from Hugging Face; cached afterwards |
| Umrah times unavailable | Aladhan unreachable and no cached payload yet; Hijri and qibla still work offline |
