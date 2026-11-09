# VoyaPro demo data

The compact dataset was added to local Docker MongoDB and hosted Atlas on 9 November 2026. It adds 8 clients, 3 agencies, 3 hotels, 12 bookings, 11 payments including two refunds, 8 invoices, 8 expenses, and 6 Umrah dossiers. Four departures cover completed, travelling and upcoming groups. There are 16 messages across group and direct conversations, four verifiable current badges and one recorded commission payout. Two completed groups retain their histories.

Existing records were preserved. The script uses stable IDs and only inserts missing demo rows. It gives 14 sample accounts the guide, pilgrim, client, operations, finance and partner roles. The existing administrator remains the admin. Four generated portraits are reused across the demo profiles.

## Sign in

Credentials are in the git-ignored `.env.demo-local` and `.env.demo-hosted` files. Each environment has its own generated password. Use the existing administrator account for account management and Finance.

- Guide: `guide.karim@demo.example.test`. Open the travelling group, roster, badge verifier and chat.
- Pilgrim: `pilgrim.omar@demo.example.test`. Open the checklist, signed badge and private guide thread.
- Client: `client.sami@demo.example.test`. Open a stay, view invoices and review payments.
- Partner: `partners@demo.example.test`. Open the agency statement and commission ledger.
- Staff: `ops@demo.example.test` and `finance@demo.example.test`. Review bookings, cash flow, expenses and invoices.

For the staff demo, open Settings and restore the server snapshot if the browser is still displaying an older local copy. Export any unsynced edits first.

## Repeat the injection

Run `node --env-file=.env.deploy scripts/seed-demo.cjs hosted` for the hosted database. Run `node --env-file=.env scripts/seed-demo.cjs local` when the local Mongo URI resolves to the Docker instance. On this Windows machine, a separate MongoDB service can answer on IPv4 port 27017. Use the Docker endpoint on IPv6 loopback if that happens. Keep the generated credential files for reruns.

The script validates workspace data and reconciles the generated payment totals. It verifies signed badges and the guide, client and partner data projections. Seeded payments are fictitious ledger entries.
