# VoyaPro handoff

Updated 9 November 2026. Day-to-day development is on `dev`. The Vercel run book records `master` as the production branch, with `dev` pushes creating previews. [Deployment details](docs/VERCEL.md)

## Run the app

On Windows, open Docker Desktop and run this from the repository:

```powershell
.\scripts\rebuild.ps1
```

The rebuild script expects an existing `.env`, builds images before updating containers, and waits for the stack to become healthy. It preserves the MongoDB volume and configuration. For a fresh checkout, copy `.env.example` to `.env` first and configure the values you need. The default ports are app 3000, MongoDB 27017 and Mongo Express 8081.

For host development, run `npm ci` and `npm run dev`. To test the service worker, use `npm run build` and `npm start`, or the Docker build. Open the production build online and wait for the service worker to activate before testing a disconnect. [Offline setup and recovery](docs/OFFLINE_AND_UMRAH.md)

## Where the important pieces live

| Area | Implementation |
| --- | --- |
| Workspace | `src/lib/store.ts` writes locally, queues edits and syncs through `POST /api/sync/auto`. `src/lib/sync-merge.ts` handles the three-way merge. |
| Persistence | `src/lib/server/repository.ts` uses revisioned `workspace_snapshots`. Back up that collection and `users`. |
| Finance | `src/features/finance` contains expenses, date-filtered charts and CSVs, receivables aging, payment entry and invoices. `src/lib/finance.ts` calculates ledger totals. |
| Stripe | `src/app/api/payments/checkout` creates and retrieves Checkout sessions. `src/lib/server/payments/stripe.ts` shares reconciliation between the return route and signed webhook. |
| Umrah | `src/features/umrah` contains staff dossiers, guide, preparation, itinerary and discovery. `src/lib/umrah-copilot.ts` answers client/status questions locally. |
| Language | `src/lib/locale.ts` and `src/lib/locales/en.json` provide French/English switching. |
| Offline PWA | `/offline-app` bundles local business views. `public/sw.js` serves it for offline navigation. Local standalone and Vercel builds stamp the worker cache version. |
| Portals (planned) | Multi-role portals, Umrah badge with QR and pilgrim/guide chat rooms — plan only, no code yet. See `docs/ROLES_PORTALS_PLAN.md`. |

## Role portals

Phase 1 adds admin-managed accounts and French portal homes. Open **Réglages →
Comptes et rôles** as an admin to create accounts and assign roles. Public signup
starts with client access. The guide, pilgrim, client and partner homes are shells
until their data and assignments ship. [Role boundaries and phases](docs/ROLES_PORTALS_PLAN.md)

## Operational details

- **Sync.** Signed-in workspaces upload pending edits after changes, on reconnect and while the app stays open. HTTP 409 means a conflict or invalid merged snapshot. Export local data before restoring a conflicting server copy. Admin Push replaces the remote workspace.
- **Demo card payments.** Keep `STRIPE_CURRENCY` set to the demo account's presentment currency, such as EUR. Finance displays and records TND. Checkout uses the same numeric amount at Stripe's currency precision and saves the original TND amount in metadata. The return route and webhook reconcile by Checkout session ID. The demo mapping has no exchange rate.
- **Copilot.** Umrah client identity, recorded dossier/visa/permit status and linked balances come from the browser workspace. Gemini handles aggregate questions with known identifiers masked and can retry the configured fallback model. `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` control model selection.
- **Umrah.** Staff create dossiers for existing clients. The dossier tracks package, dates, travellers, hotels and staff-entered visa/permit status. An optional booking link connects Finance. Official permit applications happen through Nusuk.
- **Configuration.** Use `.env` locally and Vercel environment variables for hosted builds. Keep secrets in those environments. Compose uses the Docker service hostname for MongoDB. If a Windows Mongo service occupies port 27017, choose a different `MONGO_PORT` for host tools. [Vercel and Atlas run book](docs/VERCEL.md)

## Hosting (live)

- **Production URL:** <https://voyapro.vercel.app> — Vercel project `hyperdarkmoons-projects/voyapro`, region `iad1`, Node 26.x. The GitHub production branch is `master`; pushes to `dev` create preview deployments.
- **Database:** MongoDB Atlas project `voyapro`, cluster `voyapro` (AWS `eu-west-3`, M0 free tier), DB user `voyapro-app`, network allowlist `0.0.0.0/0`.
- **Environment:** `AUTH_SECRET`, `AUTH_COOKIE_SECURE=true`, `APP_URL=https://voyapro.vercel.app`, `MONGODB_URI` (Atlas), `MONGODB_DB=voyapro`, `AUTO_SEED=false`, `DEFAULT_ADMIN_*` (admin `admin@voyapro.tn`), `STRIPE_SECRET_KEY`, `STRIPE_CURRENCY=eur`, `GEMINI_API_KEY`, `GROQ_API_KEY`. `STRIPE_WEBHOOK_SECRET` is intentionally unset — the webhook route answers `503` until the endpoint is configured in the Stripe dashboard.
- **Service worker:** `public/sw.js` is stamped in `prebuild` with the deployment id (`vercel.json` pins the build command to `npm run build`); the served version is `voyapro-v4-dpl_…`.
- **Seeded data:** 12 clients, 5 agencies, 7 hotels, 18 bookings, 17 payments, 12 invoices (71 records).
- **Secrets** live only in Vercel and in the git-ignored `.env.deploy` file on the developer machine; nothing sensitive is committed.

## Verification and open items

```powershell
npm run typecheck
npm run lint
npm run test:offline
node scripts/verify-business.cjs
node scripts/verify-umrah-copilot.cjs
node scripts/verify-finance-charts.cjs
node scripts/verify-stripe-demo.cjs
node scripts/verify-localization.cjs
```

Docker runs type generation, TypeScript, lint and regressions before compilation. The Stripe regression uses fixtures for the configured-currency Checkout, exact TND reconciliation and duplicate delivery. A fresh Docker rebuild and browser checkout test remain pending after the local Docker interruptions.

The earlier audit flagged two historical cancelled demo bookings with inconsistent balances. Review them before changing ledger records. Invoice issuer details are still demo values in `src/lib/config.ts`. The hotel-module PR was reviewed separately and remains outside this handoff's shipped feature list. [Audit and remaining limits](docs/AUDIT_FINANCE_I18N.md)
