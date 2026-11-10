# Portal pipeline — client Umrah, hotel reservations and payments

This document is the handoff for the three phases that turn the client portal from a
read-only view into a self-service pipeline. It complements `docs/DEMO_SEED.md`,
`docs/VERCEL.md` and `docs/HANDOFF.md`.

## Status

- Phase 0 (done): role-aware navigation, portal redesign, chat, badges that survive trip
  completion, profile photo upload, and **multi-role users** (`AuthUser.roles`).
- Phase 1 (planned): client → Umrah registration request + approval + role promotion.
- Phase 2 (planned): client-initiated hotel reservation.
- Phase 3 (planned): payment pipeline on top of the existing Stripe checkout.

The multi-role change (commit `96edfa4`) is the prerequisite for Phase 1: a client who
is approved for an Omra keeps the `client` role and gains `pilgrim`, so both workspaces
stay reachable from one account.

## Shared concepts

### Roles

- `client` keeps `/client` (trips, payments, documents).
- `pilgrim` adds `/pilgrim` (checklist, badge, chat, guide contact).
- Approval adds `pilgrim` to `roles` and makes it the primary role (`role = "pilgrim"`),
  so the default landing page becomes the Omra space while the client space remains in
  the sidebar.
- `canAccessPage`, `roleHome` and `navSections` already accept `AuthRole | AuthRole[]`.

### Collections (Mongo, per tenant)

| Collection | Purpose |
| --- | --- |
| `umrah_registration_requests` | Client-submitted Omra applications. |
| `umrah_departures` | Existing departures (read-only for clients). |
| `umrah_registrations` | Dossiers created on approval. |
| `portal_assignments` | Links a user to a departure/dossier. |
| `bookings`, `clients`, `hotels`, `payments`, `invoices` | Existing hotel/payment data. |

### Offline behaviour

- Requests are queued in the existing outbox (`entity: "umrahRegistration"` /
  `"booking"`) when offline and replayed on reconnect, mirroring `updateChecklist`.
- The client portal keeps a cached copy of “my requests” and “my reservations” in
  `localStorage` via `writePortalCache`.

---

## Phase 1 — Client → Umrah registration

### Data model

```ts
interface UmrahRegistrationRequest {
  _id: string;            // request id
  tenantId: string;
  userId: string;         // client account id
  clientId?: string;      // linked client record (from portal assignment)
  departureId: string;
  traveller: {
    fullName: string;
    passportNumber: string;
    emergencyContact: string;
  };
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  dossierId?: string;     // set on approval
}
```

### API

- `POST /api/portals/umrah-request` (roles: `client`)
  - body: `{ departureId, fullName, passportNumber, emergencyContact }`
  - validates the departure exists and is `confirmed`/`travelling`, and that the client
    has no pending request for it.
  - creates a `pending` request.
- `GET /api/portals/umrah-request` (roles: `client`) → own requests.
- `GET /api/portals/umrah-requests` (roles: `admin`, `operations`) → all requests.
- `PATCH /api/portals/umrah-requests` (roles: `admin`, `operations`)
  - body: `{ id, action: "approve" | "reject", reason? }`
  - **approve**: create an `umrahRegistrations` dossier (status `confirmed`,
    `travellers: 1`, hotels copied from the departure), create a `portal_assignments`
    row (`kind: "pilgrim"`, `targetId = dossier.id`, `departureId`), promote the user
    (`roles` += `pilgrim`, primary `role = "pilgrim"`), and seed the checklist.
  - **reject**: set status `rejected` with `rejectionReason`.

### UI

- Client portal: new “Mon Omra” card on `/client` when no approved dossier, with a
  “Demander une Omra” button opening a modal/form (departure picker + traveller
  details).
- `/client/umrah` (new route) shows request status timeline and, once approved,
  redirects to `/pilgrim`.
- Admin `/settings/portals`: new “Demandes Omra” tab listing pending requests with
  approve/reject actions and the traveller details.

### Acceptance

- A client can submit a request for a confirmed departure.
- An admin approves it; the account gains the pilgrim role and lands on `/pilgrim`
  with checklist, badge and chat available.
- Rejection keeps the client role and shows the reason.

---

## Phase 2 — Client-initiated hotel reservation

### Strategy

Reuse the existing hotel catalogue and booking model instead of building a new
availability engine:

- Clients only see hotels already loaded in the workspace (same tenant).
- A reservation is a `booking` with `status: "draft"` created by the client, linked to
  their `clientId`.
- Staff confirm availability/price (`draft → confirmed`) in the existing reservations
  view; the client then pays (Phase 3).

### Data model

No new collection. A client-created booking uses the existing `BookingRecord` shape with:

- `status: "draft"`
- `clientId` = the client’s record id
- `createdBy: "client"` (new optional field)
- `hotelId`, `checkIn`, `checkOut`, `roomType`, `travellers`

### API

- `GET /api/portals/hotels` (roles: `client`) → hotels visible to the tenant, with
  nightly price and room types.
- `POST /api/portals/reservations` (roles: `client`)
  - body: `{ hotelId, checkIn, checkOut, roomType, travellers }`
  - validates dates and hotel existence, creates a `draft` booking.
- `GET /api/portals/reservations` (roles: `client`) → own draft/confirmed bookings.
- Staff reuses `/api/reservations` flows to confirm/cancel.

### UI

- Client portal: “Réserver un hôtel” card → `/client/reserve` with hotel cards,
  date pickers, room type selector, price estimate, “Envoyer la demande”.
- `/client` lists draft bookings with status badges (“En attente de confirmation”).
- Once confirmed, the booking moves to “Mes séjours” and becomes payable.

### Acceptance

- A client can submit a reservation request.
- Staff can confirm or reject it from the existing reservations screen.
- The client sees the status change.

---

## Phase 3 — Payment pipeline

### Flow

1. Client opens a `confirmed` (or `pending`) booking with a balance due.
2. “Payer” calls `POST /api/payments/checkout` with `{ bookingId, amount }`.
3. Browser redirects to Stripe Checkout.
4. On return, `GET /api/payments/checkout?sessionId=…` records the payment
   (idempotent, works even without the webhook).
5. If the webhook is configured (`STRIPE_WEBHOOK_SECRET`), it is the source of truth;
   the GET path is a fallback.
6. Booking `paid` increases and status moves to `paid` when fully settled; an invoice
   is generated/updated.

### Offline handling

- If offline, the checkout request is queued in the outbox and retried on reconnect.
- The client portal shows “Paiement en attente de connexion” and the local balance
  until the retry succeeds.

### Acceptance

- End-to-end: reserve → confirm → pay → booking marked paid → invoice visible.
- Works with and without `STRIPE_WEBHOOK_SECRET`.
- Offline retry does not double-charge (idempotent checkout session reuse).

---

## Implementation order

1. Phase 1 backend (collections + routes) and admin UI.
2. Phase 1 client UI + multi-role landing.
3. Phase 2 backend (draft bookings) + client UI.
4. Phase 2 staff confirmation (reuse existing view).
5. Phase 3 wiring (mostly already exists; add client entry points + offline queue).
6. Tests: extend `verify-portals.cjs` with registration approval and a payment smoke
   test; add `verify-pipeline.cjs` for end-to-end.

## Open decisions

- Should Omra approval **replace** the client role or **add** `pilgrim`? Decided: add,
  keep client as secondary (`roles` array, primary becomes `pilgrim`).
- Should clients see all departures or only `confirmed` ones? Recommended: only
  `confirmed`/`travelling`, never `draft`/`cancelled`.
- Hotel availability: recommended to start from the loaded catalogue (Phase 2) and add
  real availability search later if needed.
- Stripe webhook: still unset in production; Phase 3 relies on the GET fallback until
  it is configured.
