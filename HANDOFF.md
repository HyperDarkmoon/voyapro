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
| Persistence | `src/lib/server/repository.ts` uses revisioned `workspace_snapshots`. Back up that collection, `users` and the portal collections (`umrah_departures`, `portal_assignments`, `umrah_checklists`, `umrah_badges`, `umrah_badge_signing`, `umrah_messages`, `umrah_chat_reads`, `umrah_chat_limits`, `agency_commission_payouts`). |
| Finance | `src/features/finance` contains expenses, date-filtered charts and CSVs, receivables aging, payment entry and invoices. `src/lib/finance.ts` calculates ledger totals. |
| Stripe | `src/app/api/payments/checkout` creates and retrieves Checkout sessions. `src/lib/server/payments/stripe.ts` shares reconciliation between the return route and signed webhook. |
| Umrah | `src/features/umrah` contains staff dossiers, guide, preparation, itinerary and discovery. `src/lib/umrah-copilot.ts` answers client/status questions locally. |
| Language | `src/lib/locale.ts` and `src/lib/locales/en.json` provide French/English switching. |
| Offline PWA | `/offline-app` bundles local business views. `public/sw.js` serves it for offline navigation. Local standalone and Vercel builds stamp the worker cache version. |
| Portals | `src/app/{guide,pilgrim,client,business}` and `src/features/portals` render role-scoped homes. `src/lib/server/portal-*.ts` handle assignments, ES256 badges and chat. Admin setup lives in `/settings/accounts` and `/settings/portals`. See `docs/ROLES_PORTALS_PLAN.md`. |

## Role portals

All portals are live. Open **Réglages → Comptes et rôles** as an admin to create
accounts and assign roles, then **Réglages → Départs et affectations** to create
departures and link guides, pilgrims, clients and partners. Public signup starts
with restricted client access. Guides see their departures, roster and chat;
pilgrims see their departure, checklist, badge, guide contact and chat; clients
see their trips; partners see their agency and commissions. Portal data is
server-authoritative and outside the staff snapshot, so it requires connectivity
(reads fall back to a per-user local cache). Badges are ES256-signed; guides can
verify the signature offline with the cached public key, while revocation needs
the server. [Role boundaries and implementation](docs/ROLES_PORTALS_PLAN.md)

## Operational details

- **Sync.** Signed-in workspaces upload pending edits after changes, on reconnect and while the app stays open. HTTP 409 means a conflict or invalid merged snapshot. Export local data before restoring a conflicting server copy. Admin Push replaces the remote workspace.
- **Demo card payments.** Keep `STRIPE_CURRENCY` set to the demo account's presentment currency, such as EUR. Finance displays and records TND. Checkout uses the same numeric amount at Stripe's currency precision and saves the original TND amount in metadata. The return route and webhook reconcile by Checkout session ID. The demo mapping has no exchange rate.
- **Copilot.** Umrah client identity, recorded dossier/visa/permit status and linked balances come from the browser workspace. Gemini handles aggregate questions with known identifiers masked and can retry the configured fallback model. `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` control model selection.
- **Umrah.** Staff create dossiers for existing clients. The dossier tracks package, dates, travellers, hotels and staff-entered visa/permit status. An optional booking link connects Finance. Official permit applications happen through Nusuk.
- **Configuration.** Use `.env` locally and Vercel environment variables for hosted builds. Keep secrets in those environments. Compose uses the Docker service hostname for MongoDB. If a Windows Mongo service occupies port 27017, choose a different `MONGO_PORT` for host tools. [Vercel and Atlas run book](docs/VERCEL.md)

## Hosting (live)

- **Production URL:** <https://voyapro.vercel.app> — Vercel project `hyperdarkmoons-projects/voyapro`, region `iad1`, Node 26.x. The GitHub production branch is `master`; pushes to `dev` create preview deployments.
- **Database:** MongoDB Atlas project `voyapro`, cluster `voyapro` (AWS `eu-west-3`, M0 free tier), DB user `voyapro-app`, network allowlist `0.0.0.0/0`.
- **Environment:** `AUTH_SECRET`, `AUTH_COOKIE_SECURE=true`, `APP_URL=https://voyapro.vercel.app`, `MONGODB_URI` (Atlas), `MONGODB_DB=voyapro`, `AUTO_SEED=false`, `DEFAULT_ADMIN_*` (admin `admin@voyapro.tn`), `STRIPE_SECRET_KEY`, `STRIPE_CURRENCY=eur`, `GEMINI_API_KEY`, `GROQ_API_KEY`. `UMRAH_BADGE_PRIVATE_KEY` is unset, so badge signing uses a generated key stored in the `umrah_badge_signing` collection; set the variable to pin the key outside MongoDB. `DEMO_PORTAL_ACCOUNTS` stays false. `STRIPE_WEBHOOK_SECRET` is intentionally unset — the webhook route answers `503` until the endpoint is configured in the Stripe dashboard.
- **Service worker:** `public/sw.js` is stamped in `prebuild` with the deployment id (`vercel.json` pins the build command to `npm run build`); the served version is `voyapro-v4-dpl_…`.
- **Seeded data:** 12 clients, 5 agencies, 7 hotels, 18 bookings, 17 payments, 12 invoices (71 records).
- **Portals:** deployed 9 November 2026 from `master` `7e47f0d`. Admin login verified; `/api/portals` returns the portal payload, and the badge verification endpoint generated and persisted an ES256 key in `umrah_badge_signing`. No departures or assignments are seeded yet; create them in **Réglages → Départs et affectations**.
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
node scripts/verify-portals.cjs
```

`verify-portals.cjs` requires a disposable MongoDB on `127.0.0.1:27119` and a
`MONGODB_DB` named `voyapro_portals_test_*`; see the script header.

Docker runs type generation, TypeScript, lint and regressions before compilation. The Stripe regression uses fixtures for the configured-currency Checkout, exact TND reconciliation and duplicate delivery. A fresh Docker rebuild and browser checkout test remain pending after the local Docker interruptions.

The earlier audit flagged two historical cancelled demo bookings with inconsistent balances. Review them before changing ledger records. Invoice issuer details are still demo values in `src/lib/config.ts`. The hotel-module PR was reviewed separately and remains outside this handoff's shipped feature list. [Audit and remaining limits](docs/AUDIT_FINANCE_I18N.md)
