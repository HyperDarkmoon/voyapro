# VoyaPro — backend plan (phase 1)

> Historical design snapshot. For the current persistence and sync model, see [Offline workspace and Umrah companion](OFFLINE_AND_UMRAH.md).

> Status: **24 October 2026**, `dev`. Phase 1 is implemented, built and smoke-tested
> against the Docker stack. Payments and Gemini stay optional: the app works
> without either key.

This document records what the backend does now, the decisions behind it, and
what is deliberately left for the next phase. The French UI and the local-first
store are unchanged.

---

## 1. Scope delivered

| Area | Before | Now |
| --- | --- | --- |
| Accounts | register / login / logout / me | unchanged, plus `tenantId` on every user |
| Domain APIs | public, global | session required, scoped to the caller's workspace |
| Roles | stored only | `admin` guard on destructive sync/seed |
| Payments | manual only | optional Stripe Checkout + signed webhooks |
| Copilot | local heuristics only | optional Gemini layer, aggregates only, local fallback |
| Health | counts for everyone | public status; counts only for signed-in callers |
| Config | Mongo + auth | Stripe + Gemini variables documented in `.env.example` |

Everything remains runnable with `docker compose up --build -d` and no external
account.

---

## 2. Architecture

```text
Browser (local-first)                    Next.js route handlers
┌──────────────────────────┐            ┌────────────────────────────────┐
│ localStorage + outbox    │  GET/PUT   │ /api/{collection}              │
│ domain rules             │ ─────────▶ │ /api/bootstrap  /api/sync      │
│ optional copilot UI      │            │ /api/seed       /api/health    │
└──────────────────────────┘            │ /api/ai/ask                    │
                                        │ /api/payments/checkout         │
        session cookie                  │ /api/webhooks/stripe           │
        voyapro_session                 └───────────────┬────────────────┘
                                                        │
                                        ┌───────────────▼────────────────┐
                                        │ MongoDB 7 (tenant-scoped docs) │
                                        │ users, clients … webhook_events│
                                        └────────────────────────────────┘
```

- No second server, no background worker: webhooks and AI calls are route
  handlers.
- MongoDB stays standalone in Compose (no multi-document transactions). Writes
  that must be idempotent are written so a retry is safe.
- The service worker never intercepts `/api/*`, so sessions, webhooks and
  health checks are always network calls.

---

## 3. Sessions, roles and workspaces

### Session

- Credentials stored in `users`: unique lowercase email, `scrypt` hash
  (`N=16384, r=8, p=1`), role, `tenantId`, `createdAt`.
- Stateless JWT (`HS256`, 7 days) in the httpOnly `voyapro_session` cookie,
  `SameSite=Lax`, `Secure` when `AUTH_COOKIE_SECURE=true`.
- `AUTH_SECRET` signs tokens. The development fallback must never be used on a
  public deployment.

### Roles

| Role | Current rights |
| --- | --- |
| `admin` | everything below + `PUT /api/sync` + `POST /api/seed` |
| `operations` | read/write domain collections, bootstrap, checkout, AI |
| `finance`, `partnerships` | reserved; currently behave like `operations` |

A default administrator is seeded from `DEFAULT_ADMIN_EMAIL` /
`DEFAULT_ADMIN_PASSWORD` (`admin@admin.com` / `admin`) only while the `users`
collection is empty. Later registrations become `operations`. Finer
per-collection roles are deferred until the UI has a team management screen.

### Workspace (tenant)

- `DEFAULT_TENANT_ID = "default"` in `src/lib/server/tenant.ts`.
- Every user, domain document, index and query carries `tenantId`.
- The UI has no workspace selector yet: one deployment serves one workspace.
- Compound unique indexes replace the old global ones:
  `uniq_client_tenant_email`, `uniq_booking_tenant_reference`,
  `uniq_invoice_tenant_number`.
- On first request, legacy documents without `tenantId` are migrated to
  `"default"` and the old global indexes are dropped.
- A cross-workspace read returns `404` (not `403`) so ids are not confirmed.

### Auth matrix

| Route | Anonymous | `operations` | `admin` |
| --- | --- | --- | --- |
| `GET /api/health` | 200, no counts | 200 + counts | 200 + counts |
| `GET /api/{collection}` | 401 | 200 | 200 |
| `POST /api/{collection}` | 401 | 201 | 201 |
| `GET/PATCH/DELETE /api/{collection}/{id}` | 401 | 200 | 200 |
| `GET /api/bootstrap` | 401 | 200 | 200 |
| `PUT /api/sync` | 401 | 403 | 200 |
| `POST /api/seed` | 401 | 403 | 200 (or valid `SEED_TOKEN`) |
| `POST /api/ai/ask` | 401 | 200/503/502 | 200/503/502 |
| `POST /api/payments/checkout` | 401 | 200/503 | 200/503 |
| `GET /api/payments/checkout?sessionId=` | 401 | 200/503 | 200/503 |
| `POST /api/webhooks/stripe` | signature | signature | signature |

`/api/auth/*` stays public by design. `users` is intentionally absent from the
generic collection allowlist.

---

## 4. Payments — Stripe Checkout

### Why Stripe

The product needs a card rail without card data touching the server. Stripe
Checkout is hosted, PCI-compliant, and the integration is a signed redirect plus
an idempotent webhook — no SDK dependency.

### Flow

```text
finance UI ──POST /api/payments/checkout {bookingId, amount?}──▶ Stripe
     ▲                                                             │
     │ 302 to session.url                                          │
     └─────────────────────────────────────────────────────────────┘
                              customer pays
Stripe ──POST /api/webhooks/stripe (Stripe-Signature)──▶ recordCheckoutSession
                                                         ├─ payment (idempotent)
                                                         ├─ booking.paid += amount
                                                         ├─ option → confirmed when fully paid
                                                         └─ invoice.paid / status
```

- `POST /api/payments/checkout` validates the booking belongs to the caller's
  workspace, is not cancelled/no-show, and that `0 < amount ≤ total − paid`.
  The default amount is the full remaining balance.
- `GET /api/payments/checkout?sessionId=...` lets the finance screen confirm the
  redirect without trusting the query string; the session metadata must match
  the caller's workspace.
- Card data never reaches VoyaPro.

### Money

- App amounts are whole major units (TND dinars, EUR…).
- `toMinorUnits` applies the currency exponent: **TND × 1000** (3 decimals),
  JPY-like currencies × 1, most others × 100.
- `fromMinorUnits` converts a webhook amount back before storing it.
- The presentment currency is `STRIPE_CURRENCY` (default `tnd`).

### Webhooks

- Raw body + `Stripe-Signature` HMAC-SHA256, 300 s tolerance.
- Handled: `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`.
- `checkout.session.completed` with `payment_status != "paid"` returns `200`
  `{ pending: true }`; the async success event records it later.
- Semantics: bad signature/malformed event → `400` (no retry), processing
  failure → `500` (Stripe retries), success/duplicate → `200`.
- Idempotency: payment id `p_stripe_{sessionId}` is checked before insert;
  `webhook_events` stores the last processed event id.

### Tunisia caveat

Stripe does **not** onboard businesses established in Tunisia. To collect real
TND cards you need either:

1. a foreign legal entity (e.g. EU/UK) with a Stripe account, or
2. a local PSP: Konnect, Flouci or Paymee (paid, sandbox available).

The code is PSP-agnostic at the boundary (`gateway`, `gatewaySessionId`,
`gatewayPaymentIntentId`) and can gain a second adapter without changing the
booking/payment rules. Until then, keep manual payments as the primary rail.

### Enabling it

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CURRENCY=tnd
APP_URL=http://localhost:3000
```

```bash
# Local webhook forwarding
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Without `STRIPE_SECRET_KEY`, checkout returns `503` and the UI keeps working.

---

## 5. Copilot — Gemini

### Flow

```text
assistant UI ──POST /api/ai/ask {question}──▶ session + rate limit
                                              ├─ read workspace aggregates
                                              ├─ Gemini generateContent
                                              └─ { text, bullets, chips }
        ◀── on 401/429/502/503/offline ── local assistantAnswer()
```

- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
  with `x-goog-api-key`; no SDK.
- Default model `gemini-3.1-flash-lite`, configurable with `GEMINI_MODEL`
  (Google retires ids regularly; `gemini-2.5-*` is restricted to existing
  users, so pin deliberately).
- Response is constrained to JSON (`responseMimeType` + schema). A plain-text
  answer is still accepted and shown without bullets.
- Rate limit: 20 questions / 10 min / user, in memory (per process). A
  multi-instance deployment needs Redis or a Mongo TTL counter.
- Privacy: only aggregates are sent — revenue, occupancy, unpaid invoice
  totals, hotel names/cities and booking counts. No client names, emails,
  phones, notes or booking references.
- Fallback: missing key, rate limit, network error or non-2xx all fall back to
  the deterministic `assistantAnswer` in `src/lib/ai.ts`; the message shows its
  source (`Gemini · agrégats` or `Local · hors ligne`).

### Enabling it

```bash
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.1-flash-lite
```

Free-tier quotas change; check the current Gemini pricing page before relying
on it in production.

---

## 6. Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | local Compose URI | Host / app connection |
| `MONGODB_DB` | `voyapro` | Database name |
| `AUTH_SECRET` | dev fallback | Session signing key |
| `AUTH_COOKIE_SECURE` | `false` | HTTPS-only cookie |
| `AUTO_SEED` | `true` | Seed an empty database at server startup and on bootstrap |
| `SEED_TOKEN` | empty | Automation token for `/api/seed` |
| `STRIPE_SECRET_KEY` | empty | Enables online checkout |
| `STRIPE_WEBHOOK_SECRET` | empty | Webhook signature secret |
| `STRIPE_CURRENCY` | `tnd` | Presentment currency |
| `APP_URL` | request origin | Checkout success/cancel base URL |
| `GEMINI_API_KEY` | empty | Enables the server copilot |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Model id |

`GET /api/health` exposes two non-secret flags:
`features.payments.enabled` and `features.ai.enabled`, shown in Settings.

---

## 7. Verification performed

Against the Docker stack (`voyapro-app`, MongoDB healthy):

- `npm run typecheck`, `npm run lint`, `npm run build` — pass.
- Anonymous: `/api/health` 200 without `collections`; collections, bootstrap,
  sync, AI and checkout all `401`; webhook `503` when unconfigured.
- Registration: the seeded `admin@admin.com` account logs in as `admin`; the
  next registration becomes `operations`; health returns counts and
  `authenticated: true` only after login.
- Tenant isolation: a probe document with another `tenantId` is absent from the
  list and returns `404` by id.
- Admin: seed `200`, malformed sync `400`; operations sync `403`.
- Payments: checkout and AI return `503` without keys; a signed
  `checkout.session.completed` webhook with a temporary secret recorded the
  payment, updated the booking balance, ignored a replay (`duplicate: true`),
  and rejected unsigned/tampered payloads with `400`.
- Demo data was reseeded and test accounts deleted afterwards; because the
  `users` collection is empty again, the next auth request recreates the
  default admin.

---

## 8. Deliberately deferred

1. Per-collection / per-action roles and a team management UI.
2. Workspace creation, invitations and a workspace selector.
3. Entity-level sync (the current push is still a last-write-wins snapshot).
4. Password reset, email verification, login rate limiting/lockout.
5. Persistent rate-limit store shared across instances.
6. Stripe customer portal, refunds and partial refunds.
7. A second PSP adapter (Konnect/Flouci/Paymee) for Tunisian entities.
8. Automated tests and CI for the API guards and webhook signing.

---

## 9. Rollback map

Each step is an independent commit on `dev`:

| Commit | Step |
| --- | --- |
| `b205aa3` | workspace scoping + protected APIs |
| `6db3685` | Stripe checkout sessions |
| `450b645` | Stripe webhooks |
| `79bcd0d` | Gemini copilot + local fallback |
| `ac476f2` | session-aware backend panel |
| `e22444b` | Stripe/Gemini configuration |

Reverting one commit leaves the previous behaviour intact: for example
reverting the Gemini commit only removes `/api/ai/ask` and the server layer; the
local copilot remains.
