# Offline workspace and Umrah companion — 2 November 2026

This document supersedes the 31 October descriptions of simulated outbox replay,
explicit-only sync, per-collection persistence and the initial Umrah screen.

## What changed

- Photo-led public landing page, animated SVG aircraft over a locally bundled sky
  photograph, destination cards and an Umrah introduction. Motion respects the
  device's reduced-motion preference. Photos are served from `public/images`,
  not fetched from third-party hosts at runtime.
- All local business views are statically imported into `/offline-app`. The
  service worker precaches that document and its referenced JavaScript, CSS and
  fonts before activating. An unvisited navigation uses that document at the
  requested URL, including detail and edit URLs for records created offline.
  Standalone packaging stamps the Next build ID into the worker cache version,
  so a subsequent deployment refreshes the offline document and its chunks.
- Domain writes always enter a durable outbox as pending. Signed-in users sync
  after an edit, when the connection returns, and every 30 seconds while the app
  is open. A successful server acknowledgement is required before marking an
  edit synced. Reloads, failed requests and edits made during an upload retain
  their pending state.
- Hotel recommendations have a local destination/equipment/budget fallback when
  MiniLM weights are unavailable. Online checkout synchronizes new local bookings
  through the authenticated automatic endpoint instead of an admin-only push.
- A cached account display profile keeps the local workspace accessible when
  `/api/auth/me` cannot be reached. It contains no password or session token and
  grants no server access. The server still verifies its httpOnly session cookie
  on every sync. Expired sessions require signing in again before uploading.

## Persistence and conflicts

`POST /api/sync/auto` accepts a last-acknowledged base and the local snapshot.
It merges independent records against the current remote snapshot. Editing or
deleting the same record differently on two devices returns HTTP 409; neither
version is silently discarded. The local banner explains how to export the
device data and restore the server copy from Settings. Changes to independent
Umrah keys merge separately. Duplicate business identifiers and dangling core
references are rejected.

The canonical server data is now one document per tenant in
`workspace_snapshots`, keyed by tenant ID and carrying a revision. Updates use
MongoDB compare-and-swap, so they are atomic on standalone MongoDB. Existing
domain collections are imported once and retained unchanged as a migration
backup. CRUD, bootstrap, manual snapshot transfer, seeding, copilot reads and
Stripe reconciliation use the same canonical snapshot. Backups must include
`workspace_snapshots` and `users`; legacy collections are no longer live data.

Browser snapshots and their acknowledged bases are scoped by tenant. Existing
unscoped local data is associated with the first workspace used on that device.
Pending entries are never truncated; acknowledged audit history is capped at
100 entries. The original JSON export and explicit admin push / restore remain.

The snapshot design is suitable for this application's small workspaces. The
MongoDB 16 MiB document limit and browser storage quota still apply. A larger
deployment should move to transactional per-entity persistence. Local browser
data is not encrypted and is available to someone with access to that device.

## Offline boundaries

Use a production build over HTTPS or localhost. Open the app once online and
wait for Settings → Service worker → Actif before disconnecting. Development
mode intentionally does not register a service worker. Clearing browser storage
or application caches removes offline readiness. A fresh device cannot install
an application it has never downloaded.

Bookings, hotel/client/agency editing, manual payment recording, invoice creation
and printing, local analytics, the local assistant, Umrah guide/counters,
checklists and the itinerary work without the server. Online card authorization,
new account creation, live weather, provider AI and external map/permit sites
require a connection. Existing weather and Quran readings remain cached; prayer
times fall back to explicitly labelled on-device solar estimates when no current
Aladhan result exists. Nothing is falsely marked uploaded while offline.

Sync runs while the application is open; this release does not promise upload
after the browser has closed. Reopen the application online to resume.

## Umrah companion

The Umrah workspace has five tabs:

1. **Dossiers agence** — staff manage existing clients' registrations, dates, packages, travellers, visa and permit statuses, and an optional financial booking. Dossiers and expenses join the same offline sync as bookings. The assistant reads these dossiers locally.
2. **Guide virtuel** — four rite stages, saved completion and seven-step counters
   for Tawaf and Sa‘i. A local topic guide answers common practical questions.
   Optional Gemini explanations use the existing `GEMINI_API_KEY` and model.
   Only an allowlisted topic and curated guide content are sent; typed questions,
   itinerary data and client/pilgrim records are never included. The server
   authenticates and rate-limits this optional action, with local fallback.
3. **Préparation** — Hijri calendar, Aladhan times, offline prayer estimates,
   qibla, synced checklist, three-day weather and Quran reading.
4. **Mon carnet** — date, local time, city and programme entries, saved locally,
   synced and printable. Each itinerary entry has its own merge key.
5. **Découvrir** — saved place descriptions and coordinates, explicit online
   OpenStreetMap links, and access to Nusuk for official services.

Public server-side proxies use fixed upstream URLs and bounded timeouts:

| Source | Use | Cache / fallback |
| --- | --- | --- |
| [Aladhan](https://aladhan.com/prayer-times-api) | Makkah / Madinah prayer times | Existing one-hour cache; dated client cache; local estimates |
| [Open-Meteo](https://open-meteo.com/en/docs) | Current / apparent temperature and three-day min/max | One hour; dated browser copy; CC BY 4.0 attribution in UI |
| [Al Quran Cloud](https://alquran.cloud/api) | 2:201 Arabic, M. Hamidullah French translation and Sahih International English translation | Browser copy retained on partial API failure |
| [Nusuk](https://umrah.nusuk.sa/Journey) | Curated practical rite summaries and official services | Guide content is bundled locally |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | User-opened map links | Coordinates and place descriptions stay available offline |

Open-Meteo's free hosted API is intended for non-commercial use. Commercial
deployment requires an appropriate provider plan or a separately hosted source.
No Nusuk permit issuance, visa processing or live crowd feed is claimed.

## Verification

```powershell
npm run lint
npm run typecheck
npm run build
npm run test:offline
```

`scripts/verify-offline.cjs` covers independent changes, conflicts, deletion,
semantic equality, Umrah merges, offline prayer ordering, persistent pending
writes, failed uploads, edits during an upload, acknowledgement and tenant
isolation. It also executes the actual service worker in a VM and checks an
unseen detail URL receives the full workspace without a redirect.

`scripts/verify-sync-server.mjs` is a destructive **test-data-only** regression
runner. It refuses non-local targets and requires `VOYAPRO_TEST_URL`. Its header
documents the synthetic account and webhook secret to configure on a disposable
MongoDB/server. It covers real Mongo revision races, retry idempotency, conflicts,
CRUD visibility and duplicate signed Stripe webhook reconciliation.
The server regression also checks that merged bookings cannot exceed a hotel's
room capacity.

Verified with a production server and disposable local MongoDB on port 27028.
Browser verification stopped the server, opened the previously unvisited client
creation route, created a synthetic client, opened its new detail URL, reloaded
it and navigated to Umrah. After restarting the server and signing in, the
browser's offline client appeared in MongoDB through automatic sync.

Live public API checks returned Aladhan times, weather for both cities and the
Arabic/French verse. The optional Umrah guide returned HTTP 200 with
`source: "gemini"` for the public Tawaf topic. Lint, TypeScript and the production build passed. A failed
Turbopack worker run was resolved by stopping development and clearing only the
generated `.next` output before rebuilding.

## Image sources

Bundled Unsplash originals (resized JPEGs):

- Flight: `photo-1436491865332-7a61a109cc05`
- Makkah: `photo-1647177156544-0d51fb7c900c`
- Coast: `photo-1507525428034-b723cf961d3e` (generic coastal scenery)
- Desert: `photo-1509316785289-025f5b846b35` (generic desert scenery)

The animated aircraft is an original code-native SVG, separate from the sky
photograph. The photographs do not imply specific hotels or bookable offers.
