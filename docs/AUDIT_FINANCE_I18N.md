# Finance, staff Umrah and English audit - 3 November 2026

## Delivered behaviour

- Amounts keep TND millimes (three decimals), including quotes, invoices and manual payments.
- Dashboard receipts deduct refunds and exclude non-monetary agency credit. ADR uses a matching trailing 30-day stay cohort and room nights. Zero occupancy renders as zero. Cancellation reversals preserve recorded payment methods; reversing agency credit does not invent a cash refund.
- Finance adds date-filtered receipts, refunds, expenses and cash flow, separate agency credit, invoiced taxes, current receivables aging, recorded six-month trends, collection actions, unbilled bookings and CSV exports. Cash flow is not accounting profit. Taxes come from stored invoices; the quote default remains the existing application configuration, not a verified legal rate.
- Expense CRUD and staff-only Umrah registration CRUD are offline-first and join atomic workspace snapshots and three-way automatic sync. Older snapshots without either array remain valid.
- Umrah dossiers link an existing client to a group/package, dates, traveller count, room, hotels, manually maintained visa/permit statuses and an optional same-client financial booking. Dossiers do not invent receipts. Client deletion is blocked while referenced; deleting a confirmed or financially linked dossier is guarded. No public customer signup was added.
- FR/EN switching covers the landing page, navigation, forms, operational modules, finance, guide and copilot. The static catalog and language preference work offline. User-entered names and notes are retained. Arabic devotional text is retained. English Quran text uses Sahih International attribution.
- Copilot uses the current browser snapshot, including unsynced edits. Only aggregates and a question with known client identifiers masked go to Gemini. The interface identifies local fallback; arbitrary personal information in free text cannot be guaranteed absent, so users are told not to include it.
- Gemini retries one configured fallback model on transient/unavailable/retired-model responses. The primary model returned 503 during this audit; `gemini-3.5-flash-lite` answered successfully. Both models remain configurable.
- Stripe reconciliation refuses non-TND sessions rather than silently treating EUR as TND. No exchange-rate conversion is implemented.

## Read-only live data audit

The existing Docker MongoDB workspace contained 12 clients, 18 bookings, 15 payments and 12 invoices. Current invoice receivables were 4,194 TND; this month's recorded cash receipts and refunds were both zero. Two historical cancelled demo bookings have inconsistent stored paid balances and refund-only payment ledgers. These are flagged in Finance. Existing records were not rewritten; newly generated demo data includes original receipts and separate refunds consistently.

## Verification

- `node scripts/verify-business.cjs`: refunds, cash versus agency credit, matching ADR cohorts, room nights, TND precision, invoice status, expense validation, CSV formula escaping, internal Umrah CRUD, client-reference protection, currency guard and identifier masking.
- `node scripts/verify-localization.cjs`: catalog coverage, parameter preservation, literal user text, English landing server render and locale switching.
- `npm run test:offline`: durable outbox, failed upload/retry, in-flight edits/conflicts, tenant isolation, local prayer estimates, hotel recommendations and deep-link offline workspace shell.
- `VOYAPRO_TEST_URL=http://localhost:3001 node scripts/verify-sync-server.mjs`: real MongoDB CAS, concurrent merge, conflict preservation, idempotent retry, CRUD visibility and exactly-once synthetic Stripe webhook reconciliation.
- `VOYAPRO_TEST_URL=http://localhost:3001 node scripts/verify-audit-server.mjs`: expense and staff Umrah snapshot persistence, orphan-client rejection, deletion sync, live English/French Gemini answers from a browser-only 100 TND receipt minus 25 TND refund, correctly reporting 75 TND.
- Integration writes use a separate disposable database, `voyapro_audit_verification_20261102`. The live workspace audit is read-only.

## Boundaries

Invoice issuer contact, tax ID and banking details are still the static demonstration values in `src/lib/config.ts`; these are not verified against MongoDB and must be configured with the agency’s real details before issuing business invoices. The audit did not invent replacement legal or banking information.

Remote AI, fresh weather/Quran data, hosted checkout and online authentication require a connection. Cached guide content and local operational CRUD remain available offline after installation. Umrah visa/permit statuses are internal tracking, not a Nusuk or Saudi government registration API. No Saudi Tourism subscription/API credentials were supplied, so no authenticated KSA integration is claimed.

Browser automation could not connect during this pass; desktop/mobile visual verification is therefore pending, even when automated calculation and server checks pass.

Production verification: lint and TypeScript passed; the Next production build and Docker image build passed; main-route HTTP smoke tests returned 200. The local Docker app was rebuilt without changing MongoDB volumes. Browser visual checks remain pending as described above.
