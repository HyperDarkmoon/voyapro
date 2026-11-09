# Umrah module — research and design

> **Current implementation, 9 November 2026.** Staff manage client dossiers alongside the virtual guide, preparation, itinerary and discovery. Dossiers track package, dates, travellers, hotels, visa and Nusuk permit statuses, with an optional linked financial booking. Departures, guide/pilgrim assignments, preparation checklists, printable ES256 badges with QR verification and group/direct chat are live. The assistant can answer dossier questions from the local workspace. The original proposal below covers future passport records and package pricing. [Role portals](ROLES_PORTALS_PLAN.md) · [Offline delivery notes](OFFLINE_AND_UMRAH.md) · [Finance and copilot audit](AUDIT_FINANCE_I18N.md)

**Status:** preparation screen shipped (`/umrah`). This document records the API research, the data
model and the decisions, so the next slices can grow without redoing the groundwork.

The admin manages accounts and roles from **Réglages → Comptes et rôles** and
departures/assignments from **Réglages → Départs et affectations**. Guides see
their departures, roster and chat; pilgrims see their departure, preparation,
profile, printable badge and chat; partners and clients have their own portals.
Portal data lives in dedicated MongoDB collections outside the staff workspace
snapshot: `umrah_departures`, `portal_assignments`, `umrah_checklists`,
`umrah_badges`, `umrah_badge_signing`, `umrah_messages`, `umrah_chat_reads`,
`umrah_chat_limits` and `agency_commission_payouts`. See the
[portal implementation reference](ROLES_PORTALS_PLAN.md).

---

## 1. Why Umrah

VoyaPro already runs the operational core of a Tunisian travel agency: stays, hotels, clients,
agencies, payments, invoices. Umrah is a natural extension for the same customers, but it is not
"just another booking":

- a **fixed religious calendar** (Hijri, Ramadan, school holidays) drives demand;
- the stay is split between **Makkah and Madinah**, often with a **transit** in Jeddah or a stopover;
- **group logistics** matter: room sharing (double/triple/quad), gender separation, mahram rules,
  baggage, buses, ziyarat;
- **documents and permits** are part of the product (passport validity, visa, Nusuk permit, vaccines);
- **time-sensitive worship logistics**: prayer times, Haram crowd levels, Tawaf/Sa'i planning.

The module should help an agency sell, organise and operate a group Umrah trip — not replace the
official Saudi systems.

---

## 2. Public APIs — what actually exists

Checked on 31 October 2026. "Public" means usable without a commercial contract; everything else is
called out.

| Need | API | Auth | Status | Notes |
| --- | --- | --- | --- | --- |
| Prayer times (Makkah, Madinah) | [Aladhan](https://aladhan.com/prayer-times-api) `GET /v1/timingsByCity` | none | ✅ Verified | Use `method=4` (Umm al-Qura) for Saudi. Returns Fajr…Isha, sunrise, sunset, midnight |
| Hijri ↔ Gregorian | Aladhan `GET /v1/gToH`, `/v1/hToG` | none | ✅ Verified | Also available offline through `Intl.DateTimeFormat` |
| Qibla bearing | Aladhan `GET /v1/qibla/{lat}/{lng}` | none | ✅ Verified (298.24° from Makkah) | Can also be computed locally (great-circle initial bearing) |
| Weather (Makkah, Madinah, Jeddah) | [Open-Meteo](https://open-meteo.com) | none | ✅ Free for non-commercial | Hourly temperature, apparent temperature, precipitation |
| SAR/TND FX | [Frankfurter](https://frankfurter.dev) | none | ✅ ECB reference rates | TND is not in ECB; use a fallback or manual rate |
| Geocoding / maps tiles | [Nominatim](https://nominatim.org) + OSM tiles | none (fair use) | ✅ | Attribution + User-Agent required |
| Quran / adhkar content | [Al Quran Cloud](https://alquran.cloud/api) | none | ✅ | Useful for a "du'a du voyage" card |
| Flights | Amadeus Self-Service / Duffel | key | ⚠️ Test quota | Commercial pricing; keep behind a key and a flag |
| Hotels | Amadeus Hotel Search / Booking.com affiliate | key + approval | ⚠️ Restricted | Not needed while hotels are internal records |
| Umrah permit ("Tasreeh") | Nusuk / Maqam | — | ❌ No public API | Only the official app/site; an agency cannot issue permits programmatically |
| Saudi visa (eVisat) | MOFA eVisa portal | — | ❌ No public API | Visa is handled by licensed agents / the official portal |
| Rawdah booking | Nusuk | — | ❌ No public API | Same: official channels only |
| Crowd levels at the Haram | — | — | ❌ | No reliable public feed; do not fake it |

**Decision:** the module uses only keyless public APIs (Aladhan, Open-Meteo, OSM) and treats
visa/Nusuk as **checklist items with status**, never as automated actions. Any paid flight/hotel API
stays optional and disabled by default.

---

## 3. What was verified

```bash
curl "https://api.aladhan.com/v1/timingsByCity?city=Makkah&country=Saudi%20Arabia&method=4"
# -> 200, Fajr 05:06, Hijri 20-05-1448

curl "https://api.aladhan.com/v1/gToH?date=31-10-2026"
# -> 200, Hijri 20-05-1448

curl "https://api.aladhan.com/v1/qibla/21.4225/39.8262"
# -> 200, direction 298.24
```

No key, no quota problem for a handful of calls a day. The app caches the answer for one hour and
keeps the last payload for offline display.

---

## 4. Domain model (proposal)

```
UmrahPackage        name, season (Ramadan / school holidays / custom), duration, Makkah nights,
                    Madinah nights, hotel categories, transport, price per pilgrim, margin
UmrahDeparture      packageId, departure/return dates, flight refs, capacity, seats sold,
                    status (draft / open / guaranteed / closed)
Pilgrim             clientId, departureId, roomType (double/triple/quad), mahram group,
                    passport (number, expiry, nationality), visa status, permit status, vaccines
ZiyaratStop         departureId, city, site, day, duration
RiteChecklist       departureId, step (ihram, tawaf, sa'i, ...), doneAt, notes
```

Reuse what exists: `Client`, `Booking` (the financial link), `Payment`, `Invoice`, `Agency`.
A departure should create **one booking per pilgrim** (or one group booking with a rooming list) so
payments, invoices and commissions keep working unchanged.

Rules worth encoding:

- passport valid **≥ 6 months** after return;
- room sharing respects gender and mahram rules;
- Makkah/Madinah hotel nights must fit between arrival and departure;
- Ramadan departures: last 10 nights premium, dates from the Hijri calendar;
- price = hotel nights + transport + visa + margin, per room type.

---

## 5. UX

New **Omra** entry in the sidebar (Business group):

1. **Tableau de bord Omra** — next departure, seats sold, documents missing, balance due.
2. **Départs** — list, filters (season, status), capacity and margin per departure.
3. **Dossier pèlerin** — identity, passport, visa, permit, room, payments, checklist.
4. **Préparation** — prayer times Makkah/Madinah, Hijri date, qibla, weather, rites checklist.
5. **Documents** — generated rooming list, programme, invoices.

The first slice ships the *Préparation* screen: Hijri date, prayer times, qibla and a persisted
rites/documents checklist. It is useful on its own and validates the API plumbing.

---

## 6. Privacy and offline

- Prayer times are not personal data: a server proxy with a one-hour cache is enough.
- Checklists stay in the browser like the rest of the domain; nothing leaves the device.
- Visa/permit status is personal data: it must never be sent to an LLM. If a copilot ever summarises
  a departure, only counts and dates leave the server.
- Offline: the last prayer-time payload is cached; checklists work with no network.

---

## 7. Roadmap

| Step | Scope |
| --- | --- |
| 1 | ✅ Préparation screen + cached Aladhan proxy (`/umrah`, `/api/umrah/times`) |
| 2 | `UmrahDeparture` domain + CRUD + capacity, in the local store |
| 3 | Pilgrim file (passport/visa/permit) + rooming list + document expiry alerts |
| 4 | Pricing by room type, link to bookings/invoices, agency commission |
| 5 | Ziyarat programme, printable dossier, WhatsApp/email export |
| 6 | Optional flight API behind a key, weather card, crowd guidance |
