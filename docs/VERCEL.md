# Hosting VoyaPro on Vercel

This is the deployment run book for running VoyaPro on **Vercel** with **MongoDB Atlas**.

Vercel runs the Next.js app (pages, route handlers, instrumentation) as serverless
functions. It does **not** run MongoDB, Mongo Express or the Docker Compose stack, so the
database moves to a managed cluster. Everything else — auth, Stripe, Gemini/Groq,
Aladhan, the PWA — works unchanged.

> Local Docker stays the reference for development and self-hosting. The Docker
> instructions in [`README.md`](../README.md) and [`HANDOFF.md`](../HANDOFF.md) are
> unaffected.

## 0. Current deployment (9 November 2026)

| Piece | Value |
| --- | --- |
| Production URL | <https://voyapro.vercel.app> |
| Portal release | `master` `7e47f0d` — guide, pilgrim, client and business portals, ES256 badges and chat. Badge signing key generated on first use in `umrah_badge_signing`; no departures or assignments seeded yet. |
| Vercel project | `hyperdarkmoons-projects/voyapro` (`prj_JBEO5EGDTxqdJJw0kQoAHMYf3I8L`) |
| Vercel region | `iad1` (Washington, D.C.), Node.js 26.x |
| Git integration | `github.com/HyperDarkmoon/voyapro`, production branch `master` |
| Database | Atlas project `voyapro` (`6aedd38aa162e235b5b5bd4c`), cluster `voyapro`, AWS `eu-west-3`, tier **M0** |
| Database user | `voyapro-app`, role `readWriteAnyDatabase` |
| Atlas network access | `0.0.0.0/0` (Vercel function egress IPs are dynamic) |
| Seeding | `AUTO_SEED=false` — the demo dataset is already loaded (71 records) |

Environment variables live only in Vercel; the generated `AUTH_SECRET`, the admin
password and the Atlas URI are kept in the git-ignored `.env.deploy` file. Nothing
sensitive is committed.

Because the GitHub production branch is `master` while development happens on `dev`,
pushes to `dev` create **preview** deployments. Either switch the production branch in
**Settings → Git**, or publish with `vercel deploy --prod` from the `dev` checkout.

---

## 1. What Vercel needs

| Piece | Local Docker | Vercel |
| --- | --- | --- |
| App | `voyapro-app` container | Next.js build, serverless functions |
| Database | `mongo` container | **MongoDB Atlas** (or any managed MongoDB URI) |
| Mongo Express | `mongo-express` container | Not deployed (use Atlas Data Explorer) |
| Persistence | `mongo_data` volume | Atlas cluster |
| HTTPS | local HTTP | Automatic TLS on `*.vercel.app` and custom domains |
| Environment | `.env` | Vercel project environment variables |

`next.config.ts` sets `output: "standalone"` for the Docker image. Vercel ignores the
standalone server and builds its own output; leaving the option on is harmless. The
`postbuild` script is still useful on Vercel: it stamps the service worker with the build
id (see [§9](#9-service-worker-and-deploys)).

Runtime constraints that matter:

- All database access is Node.js only; the Stripe webhook already declares
  `runtime = "nodejs"`.
- The app reuses one `MongoClient` per function instance (`maxPoolSize: 10`,
  5 s selection timeout).
- AI calls have a 12 s timeout and a local fallback, so a function timeout never breaks
  the UI.

---

## 2. Prerequisites

- Repository pushed to GitHub/GitLab/Bitbucket (Vercel imports from Git).
- A Vercel account (Hobby is enough to start).
- A MongoDB Atlas account (free **M0** cluster is enough for a pilot).
- Optional: Stripe account, Gemini/Groq/OpenAI keys.
- A custom domain if you do not want `*.vercel.app` (Stripe and PWA both prefer a stable
  origin).

---

## 3. Create the database (MongoDB Atlas)

1. Create a project and an **M0** cluster in the region closest to your users and to the
   Vercel function region (for Tunisia/Europe, Paris `eu-west-3` or Frankfurt
   `eu-central-1` on both sides keeps latency low).
2. **Database Access** → add a user with `readWrite` on the app database
   (e.g. `voyapro-app`). Use a generated password and store it in a password manager.
3. **Network Access** → add an IP access list entry.
   - Simplest: `0.0.0.0/0` (Atlas still requires the database credentials; this is what
     most Vercel deployments use because function egress IPs are dynamic).
   - Stricter: Vercel Secure Compute / static egress IPs, or an Atlas Private Endpoint,
     on paid plans.
4. **Connect → Drivers** → copy the `mongodb+srv://…` URI. Add the database name and
   options:

   ```text
   mongodb+srv://voyapro-app:<password>@<cluster>.mongodb.net/voyapro?retryWrites=true&w=majority
   ```

   URL-encode special characters in the password (`@`, `#`, `%`, `/`…).

5. Create the database name you will use in `MONGODB_DB` (e.g. `voyapro`). Atlas creates
   it on first write.

> **Preview deployments write to the same database by default.** Either give the
> *Preview* environment a separate database (`MONGODB_DB=voyapro_preview`) or separate
> credentials, or disable preview deployments for the production branch. See
> [§11](#11-preview-deployments).

---

## 4. Import the project

### Dashboard

1. Vercel → **Add New… → Project** → import the repository.
2. Framework preset: **Next.js** (auto-detected).
3. Root directory: repository root (`./`).
4. Build command: `npm run build` (default). Install command: `npm ci`.
5. Node.js version: **22.x** (anything ≥ 20.9 works; the Docker image uses 24).
6. Add the environment variables from [§5](#5-environment-variables) before the first
   deploy, or add them afterwards and redeploy.
7. **Deploy**.

### CLI (equivalent)

```bash
npm i -g vercel                 # or: npx vercel@latest
vercel login                    # device flow: approve in the browser once
vercel link --yes --project voyapro
vercel env add MONGODB_URI production       # values are read from stdin
vercel env add AUTH_SECRET production
vercel deploy --prod --yes
```

`vercel env add` stores values as *secret* by default (visible in the dashboard as
`Hidden`, not readable back). To change one, remove it first, then add it again:

```bash
vercel env rm AUTH_SECRET production --yes
vercel env add AUTH_SECRET production < auth-secret.txt
```

`vercel env pull .env.vercel.local` is handy for inspecting non-secret values — never
commit the file (`.env*` is ignored).

`.vercelignore` keeps `.env*` and the Docker files out of the uploaded snapshot, and
`vercel.json` pins the build command to `npm run build` so the npm lifecycle hooks that
stamp the service worker actually run (see [§9](#9-service-worker-and-deploys)).

---

## 5. Environment variables

Set these in **Project → Settings → Environment Variables**. Apply them to
**Production**; add the same list to **Preview** only if previews should share the setup
(better: a separate preview database).

### Required

| Variable | Example | Notes |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb+srv://user:pass@cluster.mongodb.net/voyapro?retryWrites=true&w=majority` | Atlas SRV URI. Do not reuse the local `mongodb://voyapro:voyapro_dev@localhost…` value. |
| `MONGODB_DB` | `voyapro` | Database name. |
| `AUTH_SECRET` | output of `openssl rand -base64 48` | Signs the 7-day session JWT. Changing it logs every user out. |
| `AUTH_COOKIE_SECURE` | `true` | Required on Vercel: all URLs are HTTPS. Keep `false` only for local HTTP. |
| `APP_URL` | `https://voyapro.example.com` | Used for Stripe success/cancel redirects. Must be the public https origin, otherwise customers are sent to `localhost`. |

### Seeding and the first administrator

| Variable | Example | Notes |
| --- | --- | --- |
| `AUTO_SEED` | `true` first deploy, then `false` | At startup, seeds the demo dataset **only when the database is empty**. Existing data is never overwritten. |
| `DEFAULT_ADMIN_ENABLED` | `true` | Creates the default admin when the `users` collection is empty. |
| `DEFAULT_ADMIN_EMAIL` | `admin@your-domain.tn` | Use a real address, not `admin@admin.com`. |
| `DEFAULT_ADMIN_PASSWORD` | a long generated password | The app has no password-reset flow yet: set it **before** the first deploy and store it. |
| `DEFAULT_ADMIN_NAME` | `Admin VoyaPro` | Display name. |
| `SEED_TOKEN` | optional long random value | Enables `POST /api/seed` with `x-seed-token` for automation. Keep empty unless needed. |

After the first successful boot, set `AUTO_SEED=false` so cold starts do not run a seed
check on every instance. Keep `DEFAULT_ADMIN_ENABLED=true` only while the `users`
collection is empty; it is a no-op once an account exists.

> Cold starts can overlap on the very first traffic. If you see duplicated demo records,
> wipe the demo collections in Atlas and seed once through the admin UI/API instead.

### Role portals

| Variable | Default | Notes |
| --- | --- | --- |
| `UMRAH_BADGE_PRIVATE_KEY` | unset | Optional ES256 PKCS#8 PEM. Unset means the first badge request generates a key and stores it in `umrah_badge_signing`; the collection must persist across deploys. Escape newlines as `\n` in the dashboard. |
| `DEMO_PORTAL_ACCOUNTS` | `false` | Seeds guide, client and pilgrim demo accounts only when the default admin is created. Keep false in hosted environments. |
| `DEMO_PORTAL_PASSWORD` | unset | Required with `DEMO_PORTAL_ACCOUNTS=true`; at least 8 characters. |

Create accounts and assign roles in **Réglages → Comptes et rôles**, then create
departures and link guides, pilgrims, clients or partners in **Réglages → Départs
et affectations**. Public signup creates a restricted client. Portal data lives
outside `workspace_snapshots` in `umrah_departures`, `portal_assignments`,
`umrah_checklists`, `umrah_badges`, `umrah_badge_signing`, `umrah_messages`,
`umrah_chat_reads`, `umrah_chat_limits` and `agency_commission_payouts`; include
them in Atlas backups. Chat polls every 5 seconds, so no WebSocket or extra
service is required. [Role setup and boundaries](ROLES_PORTALS_PLAN.md)

### Payments (optional)

| Variable | Notes |
| --- | --- |
| `STRIPE_SECRET_KEY` | `sk_live_…` or `sk_test_…`. Empty disables hosted checkout (manual payments keep working). |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` from the endpoint created in [§8](#8-stripe-webhook). |
| `STRIPE_CURRENCY` | Checkout presentment currency. Keep the demo account's configured currency, such as `eur`. Finance uses TND, and Checkout metadata preserves the original ledger amount. The demo maps the numeric amount at the configured currency's precision. |

### AI (optional)

| Variable | Notes |
| --- | --- |
| `GEMINI_API_KEY` | Copilot enrichment. Without it the copilot stays local. |
| `GEMINI_MODEL` | Default `gemini-3.1-flash-lite`. |
| `GEMINI_FALLBACK_MODEL` | Default `gemini-3.5-flash-lite`. |
| `GROQ_API_KEY` | Daily briefing rewrite (wins over OpenAI). |
| `OPENAI_API_KEY` | Alternative briefing rewrite (`gpt-4.1-mini`). |

Nothing personal is sent: names, e-mails, phones and booking references are tokenised
before the provider call.

### Not used on Vercel

`MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD`, `MONGO_EXPRESS_USER`, `MONGO_EXPRESS_PASSWORD`,
`MONGO_PORT`, `MONGO_EXPRESS_PORT`, `APP_PORT` — these belong to Docker Compose only.
`NODE_ENV` is set by Vercel.

---

## 6. First deploy checklist

1. Deploy and open the deployment **Logs**. Look for
   `[seed] Empty MongoDB seeded with the demo dataset (…)` or
   `[seed] MongoDB already populated …`.
2. Open `https://<domain>/api/health`. Expect:

   ```json
   { "status": "ok", "database": "connected", "db": "voyapro", … }
   ```

   A `503` means the function cannot reach Atlas: check the URI, the database user and
   the IP access list.
3. Sign in at `/login` with the `DEFAULT_ADMIN_*` credentials.
4. Go to **Réglages → Données** and push a snapshot (or edit locally and push) to confirm
   writes reach Atlas. Data is still local-first: the browser keeps the working copy
   until **Push**.
5. Open `/umrah`: prayer times come from `/api/umrah/times` (Aladhan, cached an hour per
   instance), the Hijri date and qibla are computed in the browser.
6. Install the PWA and reload once offline.

Then set `AUTO_SEED=false` and redeploy.

---

## 7. Domain and HTTPS

1. Project → **Settings → Domains** → add the domain and follow the DNS instructions.
2. Update `APP_URL` to the final `https://` origin and redeploy (environment variable
   changes apply on the next deployment).
3. Keep `AUTH_COOKIE_SECURE=true`. On HTTPS the session cookie is `httpOnly`,
   `SameSite=Lax`, 7 days.
4. Vercel terminates TLS; no certificate work is needed.

The app already sends `X-Content-Type-Options`, `X-Frame-Options: DENY`,
`Referrer-Policy` and `Permissions-Policy` from `next.config.ts`. `geolocation=(self)` is
what allows the optional qibla "use my position" button — browsers require HTTPS for it,
which Vercel provides.

---

## 8. Stripe webhook

1. Stripe Dashboard → **Developers → Webhooks → Add endpoint**.
2. Endpoint URL: `https://<domain>/api/webhooks/stripe`.
3. Events: `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
   Other events are acknowledged and ignored.
4. Copy the signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET` in Vercel and
   redeploy.
5. Test with Stripe's "Send test webhook" or a real test-mode checkout. Expected:
   `200 {"received":true,"recorded":true}`; a bad signature is `400` and is not retried.

Without `STRIPE_WEBHOOK_SECRET` the route answers `503` — manual payments and the rest of
Finance still work. Set `APP_URL` correctly or the success redirect returns the customer
to the wrong host.

---

## 9. Service worker and deploys

`public/sw.js` contains a `__BUILD_ID__` placeholder inside its cache version. Each deploy
must stamp it, otherwise browsers keep the same cache name forever and can serve stale
shell assets after a release.

- **Docker/local build:** `postbuild` (`scripts/prepare-standalone.mjs`) stamps the copy
  inside `.next/standalone` with `.next/BUILD_ID`. The tracked `public/sw.js` keeps the
  placeholder, so a local build never dirties the working tree.
- **Vercel:** the case is different, and `postbuild` is too late. Vercel's Next.js builder
  snapshots `public/` while `next build` runs (`onBuildComplete`), *before* npm's
  `postbuild` hook executes — a `postbuild` rewrite of `public/sw.js` is never served. The
  `prebuild` script therefore stamps `public/sw.js` first, using the deployment identity
  from the environment (`VERCEL_DEPLOYMENT_ID`, falling back to the git commit SHA).
- `vercel.json` pins `"buildCommand": "npm run build"`. Without it Vercel runs `next build`
  directly and npm never fires `prebuild`/`postbuild` at all.

Verify after a deploy:

```bash
curl -s https://<domain>/sw.js | head -8
# const VERSION = "voyapro-v4-<deployment-id>";
```

If you see the literal `__BUILD_ID__`, the lifecycle hook did not run — check the build
logs for the `prebuild` line and confirm the build command is `npm run build`. Users who
cached an older worker can force a refresh with **DevTools → Application → Service Workers
→ Unregister** and **Clear site data**.

`/sw.js` is served with `Cache-Control: no-cache` and `Service-Worker-Allowed: /` from
`next.config.ts`, so the update check itself is never cached.

---

## 10. Serverless behaviour worth knowing

| Behaviour | On Vercel |
| --- | --- |
| Copilot rate limit (20 / 10 min) | In-memory per function instance, best-effort. It is a cost guard, not a security boundary. |
| Briefing rate limit (12 / 10 min) | Same. |
| Umrah prayer-times cache (1 h) | Per instance; a cold start refetches Aladhan. |
| AI timeout (12 s) | Hobby functions may cut earlier. On timeout/504 the client keeps the local heuristic, so the copilot stays usable. Raise the function duration in project settings on a paid plan if needed. |
| Hotel recommendation (MiniLM) | Runs in the **browser**: the ONNX model is downloaded from Hugging Face on first use and cached by the browser, then cached embedding vectors stay in memory. No hotel text is sent to Vercel. |
| Mongo connections | Pooled per instance (`maxPoolSize: 10`); Atlas M0 allows enough connections for a pilot. |
| File storage | None: exports are client-side, uploads do not exist. |
| Background jobs/cron | None required. |

---

## 11. Preview deployments

By default, a preview deployment receives the same environment variables as Production
and therefore writes to the **production database**. Before enabling previews for a team:

- add `MONGODB_DB=voyapro_preview` (and ideally separate credentials) to the **Preview**
  environment, or
- disable preview deployments for the production branch, or
- turn on **Deployment Protection** so preview URLs are not public.

Useful flow: open a PR → preview URL → test the UI with demo data → merge to the
production branch.

---

## 12. Rollback, logs and monitoring

- **Logs:** Project → Deployments → a deployment → **Functions/Logs**. `console.info`
  lines from instrumentation (`[seed] …`) and route errors (`[api/…]`) appear there.
- **Rollback:** Deployments → pick a previous successful deployment → **Promote to
  Production**. It is instant and requires no rebuild.
- **Health:** point an uptime monitor at `GET /api/health`; `200` means the app reached
  Atlas. The route is public but only returns collection counts to a signed-in caller.
- **Database backups:** enable Atlas backups (M10+) or schedule `mongodump`; the free M0
  tier has no automated backups.

---

## 13. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `/api/health` → `503`, logs show `ECONNREFUSED`/`Server selection timed out` | Wrong URI, wrong password, or Atlas IP allowlist | Re-copy the SRV URI, URL-encode the password, allow Vercel egress (or `0.0.0.0/0`). |
| Login succeeds then immediately logs out | `AUTH_COOKIE_SECURE=true` while testing over plain HTTP | Use the HTTPS deployment URL, or set the variable to `false` only for local runs. |
| Everyone logged out after a deploy | `AUTH_SECRET` changed | Expected: sessions are signed with it. Rotate deliberately. |
| Stripe redirects to `localhost:3000` | `APP_URL` not set or stale | Set it to the production https origin and redeploy. |
| Stripe webhook `400 Signature Stripe invalide` | Wrong `whsec_…` or a proxy altered the body | Copy the endpoint's signing secret again; the route reads the raw body, do not add body-parsing middleware. |
| Copilot answers are always local | `GEMINI_API_KEY` missing/invalid, rate limit, or function timeout | Check function logs; the local fallback is expected behaviour. |
| Stale UI/old chunks after a deploy | Service worker cache from an old build | Confirm `/sw.js` shows a build id ([§9](#9-service-worker-and-deploys)); unregister the worker in DevTools. |
| 404 on refresh of a deep link | Should not happen on Vercel (Next handles routes) | Check the deployment logs and that the route exists in the build output. |
| Demo data duplicated after first deploy | Two cold starts seeded concurrently on an empty DB | Wipe the demo collections in Atlas and seed once, then set `AUTO_SEED=false`. |
| Function `504` on the copilot | Model call exceeded the function duration | Fine for the UI (fallback), or raise the duration on a paid plan. |

---

## 14. Post-deploy smoke test

```bash
BASE=https://<domain>

curl -s $BASE/api/health
curl -s -o /dev/null -w "%{http_code}\n" $BASE/login
curl -s -o /dev/null -w "%{http_code}\n" $BASE/umrah
curl -s $BASE/api/umrah/times | head -c 200
curl -s $BASE/sw.js | head -8
```

Then in a browser:

1. Sign in, reload, confirm the session survives.
2. Create/edit a record, **Push** the snapshot, reload in another browser profile and
   **Restore** it.
3. Record a manual payment; if Stripe is configured, run a test checkout and confirm the
   return flow records the payment.
4. Open `/umrah` on a phone width, toggle a checklist item, go offline, reload: the cached
   times and checklist remain.
5. Install the PWA and launch it once from the installed icon.

---

## 15. Cost and limits (order of magnitude)

- Vercel Hobby: free for a pilot; function execution, bandwidth and build minutes are
  metered. Pro removes most hobby limits.
- MongoDB Atlas M0: free, shared CPU, 512 MB — fine for a demo/pilot, not for production
  traffic or large snapshots.
- Stripe: per-transaction fees; nothing is charged until a real payment.
- Gemini/Groq/OpenAI: pay per token only when keys are set.
- Aladhan and the MiniLM model download are free; the model runs in the visitor's browser.

---

## 16. Security checklist before going public

- [ ] `AUTH_SECRET` is a fresh 48-byte random value, stored only in Vercel.
- [ ] `DEFAULT_ADMIN_PASSWORD` is strong and personal; `admin@admin.com` / `admin` is not
      reachable.
- [ ] `AUTH_COOKIE_SECURE=true` and `APP_URL` is the final HTTPS origin.
- [ ] Atlas user is scoped to the app database; the IP list is as narrow as your plan allows.
- [ ] Stripe webhook secret is set in Production only; test and live keys are not mixed.
- [ ] Preview deployments are protected or use a separate database.
- [ ] `AUTO_SEED=false` after the first deploy.
- [ ] `.env*` never committed (only `.env.example` is tracked).
- [ ] Uptime monitor on `/api/health`; Atlas backup policy decided.
