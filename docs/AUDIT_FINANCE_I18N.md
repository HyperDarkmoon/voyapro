# Finance, staff Umrah and English audit - 3 November 2026

## Follow-up: operational copilot and Finance charts

Demo Stripe override (user-requested): the workspace continues to display and record TND while Checkout uses the existing `STRIPE_CURRENCY`. The TND-only blockers were removed from checkout creation, webhook recording and local reconciliation. This is a numeric demo mapping, not an exchange-rate conversion. Checkout metadata retains the original TND amount so Stripe currency precision cannot change the app's millimes; both webhook and return URL use that same amount. Legacy sessions retain the original numeric mapping. `node scripts/verify-stripe-demo.cjs` checks this with mock Stripe/repository fixtures and makes no real payment.

After restarting the PC and starting Docker Desktop, run `.\scripts\rebuild.ps1` from PowerShell. It builds the images, updates the complete Compose stack and waits for healthy services while preserving MongoDB volumes and `.env`. Optional flags: `-NoCache` and `-WaitTimeout 300`. It exits with a failure code if a Docker step fails.

Docker builds limit Node's heap and Rust build threads and use two Next build workers. Generated route types, TypeScript, lint and regression checks run sequentially before compilation; the Docker-only `VOYAPRO_TYPES_CHECKED=1` flag then avoids repeating the same type check while the compiler graph is resident. A normal `npm run build` still checks types. The basic Dockerfile uses the built-in frontend rather than downloading an external frontend.

- The assistant now looks up Umrah dossiers and linked clients directly in the current browser workspace before calling Gemini. It returns client identity, dossier/package, status, visa/permit tracking, travel dates, and optional linked payment balances. It handles named clients, multiple matches, active/pending filters and follow-up questions such as “What about his visa?”. No matching records are invented. Links open the agency dossiers and client profiles.
- These identity lookups work offline and do not send client names to Gemini. Gemini receives only additional anonymous Umrah counts for general analytics. Visa and permit values remain staff-recorded statuses, not government verification.
- Finance replaces the small unlabeled trend bars with a date-filtered cash-flow chart: receipts, stacked refunds/expenses, and net cash flow with a zero baseline. Hover, tap and keyboard focus show exact TND values. An expandable data table provides the same values. Empty periods are explicit; a six-month shortcut makes older activity easy to inspect.
- Expense categories and current invoice-aging charts show amounts and proportions, with clear separation between period flows and current receivables. No chart invents a bank balance or treats agency credit as cash.
- Regression commands: `node scripts/verify-umrah-copilot.cjs`, `node scripts/verify-finance-charts.cjs`, and `node scripts/verify-localization.cjs` (including Finance chart server rendering). Chart buckets reconcile exactly with Finance totals across daily, weekly and monthly ranges, including negative amounts and Tunis calendar dates.

## Delivered behaviour

- Amounts keep TND millimes (three decimals), including quotes, invoices and manual payments.
- Dashboard receipts deduct refunds and exclude non-monetary agency credit. ADR uses a matching trailing 30-day stay cohort and room nights. Zero occupancy renders as zero. Cancellation reversals preserve recorded payment methods; reversing agency credit does not invent a cash refund.
- Finance adds date-filtered receipts, refunds, expenses and cash flow, separate agency credit, invoiced taxes, current receivables aging, recorded six-month trends, collection actions, unbilled bookings and CSV exports. Cash flow is not accounting profit. Taxes come from stored invoices; the quote default remains the existing application configuration, not a verified legal rate.
- Expense CRUD and staff-only Umrah registration CRUD are offline-first and join atomic workspace snapshots and three-way automatic sync. Older snapshots without either array remain valid.
- Umrah dossiers link an existing client to a group/package, dates, traveller count, room, hotels, manually maintained visa/permit statuses and an optional same-client financial booking. Dossiers do not invent receipts. Client deletion is blocked while referenced; deleting a confirmed or financially linked dossier is guarded. No public customer signup was added.
- FR/EN switching covers the landing page, navigation, forms, operational modules, finance, guide and copilot. The static catalog and language preference work offline. User-entered names and notes are retained. Arabic devotional text is retained. English Quran text uses Sahih International attribution.
- Copilot uses the current browser snapshot, including unsynced edits. Only aggregates and a question with known client identifiers masked go to Gemini. The interface identifies local fallback; arbitrary personal information in free text cannot be guaranteed absent, so users are told not to include it.
- Gemini retries one configured fallback model on transient/unavailable/retired-model responses. The primary model returned 503 during this audit; `gemini-3.5-flash-lite` answered successfully. Both models remain configurable.
- The earlier non-TND reconciliation guard is superseded by the user-requested demo mapping described above. No exchange-rate conversion is implemented.

## Read-only live data audit

The existing Docker MongoDB workspace contained 12 clients, 18 bookings, 15 payments and 12 invoices. Current invoice receivables were 4,194 TND; this month's recorded cash receipts and refunds were both zero. Two historical cancelled demo bookings have inconsistent stored paid balances and refund-only payment ledgers. These are flagged in Finance. Existing records were not rewritten; newly generated demo data includes original receipts and separate refunds consistently.

## Verification

- `node scripts/verify-business.cjs`: refunds, cash versus agency credit, matching ADR cohorts, room nights, TND precision, invoice status, expense validation, CSV formula escaping, internal Umrah CRUD, client-reference protection, demo currency reconciliation and identifier masking.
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
