/* eslint-disable */
/**
 * Acceptance checks for the hotel inventory, pricing and KPI engine.
 * Runs the real TypeScript modules (no browser, no network).
 */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith(".") && parent?.filename) {
    const base = path.resolve(path.dirname(parent.filename), request);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
  }
  return origResolve.call(this, request, parent, isMain, options);
};
Module._extensions[".ts"] = function (module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const { createSeedDatabase } = require(path.join(root, "src/lib/seed.ts"));
const { quoteStay, validateBooking, availableRooms } = require(path.join(root, "src/lib/domain.ts"));
const {
  getHotelRoomTypes,
  dayInventory,
  availableRoomsForRoomType,
} = require(path.join(root, "src/lib/hotel-inventory.ts"));
const { resolveNightlyRate, stayRestrictions } = require(path.join(root, "src/lib/hotel-pricing.ts"));
const { hotelPerformanceMetrics, metricsPeriod } = require(path.join(root, "src/lib/hotel-metrics.ts"));
const { recommendPrice } = require(path.join(root, "src/lib/ai.ts"));
const { validateRoomTypes, validateHotel } = require(path.join(root, "src/lib/hotel-validation.ts"));
const { offeredWaitlistIds } = require(path.join(root, "src/lib/hotel-waitlist.ts"));
const { joinWaitlist, convertWaitlist, createBooking, cancelBooking } = require(path.join(root, "src/lib/store.ts"));

const failures = [];
function check(name, condition) {
  if (!condition) failures.push(name);
  else console.log(`ok  ${name}`);
}

const db = createSeedDatabase();
const azur = db.hotels.find((hotel) => hotel.id === "h_azur");
const medina = db.hotels.find((hotel) => hotel.id === "h_medina");
const yasmine = db.hotels.find((hotel) => hotel.id === "h_yasmine");
const client = db.clients[0];

check("legacy hotel exposes a virtual Standard category", (() => {
  const types = getHotelRoomTypes(medina);
  return types.length === 1 && types[0].name === "Standard" && types[0].inventory === medina.roomsTotal && types[0].basePrice === medina.basePrice;
})());

check("typed hotel keeps Standard, Deluxe and Suite", (() => {
  const names = getHotelRoomTypes(azur).map((type) => type.name);
  return names.includes("Chambre Standard") && names.includes("Chambre Deluxe") && names.includes("Suite Exécutive");
})());

check("a typed booking consumes only its category", (() => {
  const night = "2099-03-10";
  const before = dayInventory(db, azur, night).byType.find((row) => row.roomTypeId === "rt_azur_std");
  const next = {
    ...db,
    bookings: [
      ...db.bookings,
      {
        id: "b_test_std",
        hotelId: azur.id,
        roomTypeId: "rt_azur_std",
        checkIn: night,
        checkOut: "2099-03-12",
        rooms: 3,
        status: "confirmed",
      },
    ],
  };
  const after = dayInventory(next, azur, night);
  const standard = after.byType.find((row) => row.roomTypeId === "rt_azur_std");
  const deluxe = after.byType.find((row) => row.roomTypeId === "rt_azur_dlx");
  const deluxeBefore = dayInventory(db, azur, night).byType.find((row) => row.roomTypeId === "rt_azur_dlx");
  return standard.sold === before.sold + 3 && deluxe.sold === deluxeBefore.sold;
})());

check("cannot book more rooms than the category inventory", (() => {
  const result = validateBooking(db, {
    clientId: client.id,
    hotelId: azur.id,
    agencyId: null,
    checkIn: "2099-04-01",
    checkOut: "2099-04-03",
    guests: 2,
    rooms: 99,
    channel: "direct",
    notes: "",
    roomTypeId: "rt_azur_std",
  });
  return !result.ok && /chambre/.test(result.error);
})());

check("a 2-room block-out removes 2 rooms", (() => {
  const night = azur.blockouts[0].startDate;
  const withBlock = availableRoomsForRoomType(db, azur, "rt_azur_dlx", night, azur.blockouts[0].endDate);
  const open = { ...azur, blockouts: [] };
  const without = availableRoomsForRoomType(db, open, "rt_azur_dlx", night, azur.blockouts[0].endDate);
  return without - withBlock === 2;
})());

check("a cancelled booking frees inventory", (() => {
  const night = "2099-05-01";
  const base = { ...db, bookings: db.bookings.filter((booking) => booking.hotelId !== azur.id) };
  const active = dayInventory(
    {
      ...base,
      bookings: [{ id: "b_on", hotelId: azur.id, roomTypeId: "rt_azur_std", checkIn: night, checkOut: "2099-05-02", rooms: 4, status: "confirmed" }],
    },
    azur,
    night,
  );
  const cancelled = dayInventory(
    {
      ...base,
      bookings: [{ id: "b_off", hotelId: azur.id, roomTypeId: "rt_azur_std", checkIn: night, checkOut: "2099-05-02", rooms: 4, status: "cancelled" }],
    },
    azur,
    night,
  );
  return active.byType.find((row) => row.roomTypeId === "rt_azur_std").free === cancelled.byType.find((row) => row.roomTypeId === "rt_azur_std").free - 4;
})());

check("August +25% changes the quote", (() => {
  const quote = quoteStay(yasmine, `${yasmine.rateRules[0].startDate.slice(0, 4)}-08-10`, `${yasmine.rateRules[0].startDate.slice(0, 4)}-08-13`, 1, "rt_yas_dbl");
  return quote.nights === 3 && quote.breakdown.every((night) => night.rate === 350) && quote.subtotal === 1050;
})());

check("min stay of 3 refuses 2 nights", (() => {
  const year = yasmine.rateRules[0].startDate.slice(0, 4);
  const result = validateBooking(db, {
    clientId: client.id,
    hotelId: yasmine.id,
    agencyId: null,
    checkIn: `${year}-08-10`,
    checkOut: `${year}-08-12`,
    guests: 2,
    rooms: 1,
    channel: "direct",
    notes: "",
    roomTypeId: "rt_yas_dbl",
  });
  return !result.ok && result.error === "Cette période impose un séjour minimum de 3 nuits.";
})());

check("closed to arrival refuses the arrival date", (() => {
  const day = yasmine.rateRules.find((rule) => rule.closedToArrival).startDate;
  const next = new Date(`${day}T12:00:00`);
  next.setDate(next.getDate() + 2);
  const checkOut = next.toISOString().slice(0, 10);
  const result = validateBooking(db, {
    clientId: client.id,
    hotelId: yasmine.id,
    agencyId: null,
    checkIn: day,
    checkOut,
    guests: 2,
    rooms: 1,
    channel: "direct",
    notes: "",
    roomTypeId: "rt_yas_dbl",
  });
  return !result.ok && /Arrivées fermées/.test(result.error);
})());

check("closed to departure refuses the departure date", (() => {
  const hotel = {
    ...medina,
    rateRules: [
      {
        id: "rr_ctd",
        name: "Fermeture départs",
        startDate: "2099-06-01",
        endDate: "2099-06-30",
        active: true,
        priority: 1,
        daysOfWeek: [],
        mode: "percentage",
        value: 0,
        minStay: null,
        closedToArrival: false,
        closedToDeparture: true,
      },
    ],
  };
  const hit = stayRestrictions(hotel, "2099-06-10", "2099-06-12", null);
  const miss = stayRestrictions(hotel, "2099-06-10", "2099-07-02", null);
  return hit.some((item) => item.kind === "closed_to_departure") && miss.every((item) => item.kind !== "closed_to_departure");
})());

check("a later hotel price does not rewrite a stored quote", (() => {
  const first = quoteStay(medina, "2099-09-01", "2099-09-03", 1, null);
  const changed = quoteStay({ ...medina, basePrice: medina.basePrice + 80 }, "2099-09-01", "2099-09-03", 1, null);
  return first.total !== changed.total && first.subtotal === medina.basePrice * 2;
})());

check("KPIs stay finite, including an empty hotel", (() => {
  const empty = { ...db, bookings: [] };
  const metrics = hotelPerformanceMetrics(empty, medina, metricsPeriod("past30", new Date("2099-01-15T12:00:00")));
  const values = [metrics.adr, metrics.revpar, metrics.occupancy, metrics.alos, metrics.cancellationRate, metrics.costs.grossMargin, metrics.costs.marginRate];
  return values.every((value) => Number.isFinite(value)) && metrics.roomRevenue === 0 && metrics.adr === 0 && metrics.revpar === 0;
})());

check("duplicate room codes are rejected", (() => {
  const result = validateRoomTypes([
    { id: "a", name: "A", code: "std", inventory: 1, maxGuests: 1, basePrice: 10, description: "", amenities: [], active: true },
    { id: "b", name: "B", code: "STD", inventory: 1, maxGuests: 1, basePrice: 10, description: "", amenities: [], active: true },
  ]);
  return !result.ok && /code STD/.test(result.error);
})());

check("an inactive category cannot be booked", (() => {
  const hotel = {
    ...azur,
    roomTypes: azur.roomTypes.map((type) => (type.id === "rt_azur_ste" ? { ...type, active: false } : type)),
  };
  const next = { ...db, hotels: db.hotels.map((item) => (item.id === hotel.id ? hotel : item)) };
  const result = validateBooking(next, {
    clientId: client.id,
    hotelId: hotel.id,
    agencyId: null,
    checkIn: "2099-10-01",
    checkOut: "2099-10-03",
    guests: 2,
    rooms: 1,
    channel: "direct",
    notes: "",
    roomTypeId: "rt_azur_ste",
  });
  return !result.ok && /fermée à la vente/.test(result.error);
})());

check("local price advice works without weather", (() => {
  const advice = recommendPrice(db, azur.id, new Date("2099-03-04T12:00:00"));
  return advice && Number.isFinite(advice.recommendedPrice) && advice.factors.some((factor) => /Météo non disponible/.test(factor.label) && factor.impact === 0) && advice.factors.some((factor) => /Jours fériés non disponibles/.test(factor.label) && factor.impact === 0);
})());

check("a public holiday nudges the advised price by at most 2 %", (() => {
  const advice = recommendPrice(db, azur.id, new Date("2099-03-04T12:00:00"), {
    holidays: { impact: 0.5, label: "Jour férié sur 7 jours : Nouvel An" },
  });
  const factor = advice && advice.factors.find((item) => /Nouvel An/.test(item.label));
  return Boolean(factor && factor.impact === 2);
})());

check("historical booking without a room type still validates", (() => {
  const historical = db.bookings.find((booking) => !booking.roomTypeId && booking.status === "confirmed");
  if (!historical) return false;
  const result = validateBooking(
    db,
    {
      clientId: historical.clientId,
      hotelId: historical.hotelId,
      agencyId: historical.agencyId,
      checkIn: historical.checkIn,
      checkOut: historical.checkOut,
      guests: historical.guests,
      rooms: historical.rooms,
      channel: historical.channel,
      notes: historical.notes,
      roomTypeId: null,
    },
    historical.id,
  );
  return result.ok;
})());

check("nightly rate falls back to the base price outside a plan", (() => {
  const night = resolveNightlyRate(medina, "2099-01-12", null);
  return night.rate === medina.basePrice && night.ruleId === null;
})());

check("legacy hotel input without new fields stays valid", (() => {
  const input = {
    name: medina.name,
    city: medina.city,
    country: medina.country,
    address: medina.address,
    stars: medina.stars,
    description: medina.description,
    amenities: medina.amenities,
    basePrice: medina.basePrice,
    roomsTotal: medina.roomsTotal,
    rating: medina.rating,
    status: medina.status,
    tone: medina.tone,
  };
  const result = validateHotel(db, input, medina.id);
  return result.ok && result.data.roomsTotal === medina.roomsTotal;
})());

check("availableRooms agrees with the category engine", (() => {
  const free = availableRooms(db, azur.id, "2099-11-01", "2099-11-04", undefined, "rt_azur_std");
  return free === availableRoomsForRoomType(db, azur, "rt_azur_std", "2099-11-01", "2099-11-04");
})());

check("seed waitlist is offered while the suite is free", offeredWaitlistIds(db, "h_azur").has("wl_azur_1"));

check("an older request holds the last room", (() => {
  const suite = getHotelRoomTypes(azur).find((type) => type.id === "rt_azur_ste");
  const held = {
    id: "b_fill_ste",
    reference: "VPY-TEST",
    clientId: client.id,
    hotelId: azur.id,
    agencyId: null,
    checkIn: "2099-06-01",
    checkOut: "2099-06-04",
    guests: 2,
    rooms: suite.inventory - 1,
    status: "confirmed",
    roomTypeId: "rt_azur_ste",
    nightlyRate: 560,
    nightlyRates: [560, 560, 560],
    subtotal: 1680,
    taxes: 168,
    total: 1848,
    paid: 0,
    channel: "direct",
    notes: "",
    createdAt: "2099-01-01T00:00:00.000Z",
    cancellation: null,
  };
  const first = {
    id: "wl_first",
    hotelId: azur.id,
    clientId: client.id,
    agencyId: null,
    roomTypeId: "rt_azur_ste",
    checkIn: "2099-06-01",
    checkOut: "2099-06-04",
    guests: 2,
    rooms: 1,
    channel: "direct",
    notes: "",
    nightlyRate: 500,
    nightlyRates: [500, 500, 500],
    subtotal: 1500,
    taxes: 150,
    total: 1650,
    status: "waiting",
    createdAt: "2099-01-02T00:00:00.000Z",
    bookingId: null,
  };
  const second = { ...first, id: "wl_second", createdAt: "2099-01-03T00:00:00.000Z", total: 1800 };
  const view = { ...db, bookings: [...db.bookings, held], waitlist: [second, first] };
  const offered = offeredWaitlistIds(view, azur.id, "2099-05-01");
  return offered.has("wl_first") && !offered.has("wl_second");
})());

check("join is refused while rooms are free, and conversion freezes the captured price", (() => {
  const stay = {
    clientId: client.id,
    hotelId: azur.id,
    agencyId: null,
    checkIn: "2099-11-10",
    checkOut: "2099-11-12",
    guests: 1,
    channel: "direct",
    notes: "vue mer",
    roomTypeId: "rt_azur_ste",
  };
  const open = joinWaitlist({ ...stay, rooms: 1 });
  if (open.ok) return false;
  const suite = getHotelRoomTypes(azur).find((type) => type.id === "rt_azur_ste");
  const sold = createBooking({ ...stay, rooms: suite.inventory, notes: "" }, true);
  if (!sold.ok) return false;
  const waiting = joinWaitlist({ ...stay, rooms: 1 });
  if (!waiting.ok) return false;
  const freed = cancelBooking(sold.data.id, "Libère une chambre pour la liste.");
  if (!freed.ok) return false;
  const converted = convertWaitlist(waiting.data.id);
  return converted.ok && converted.data.total === waiting.data.total && converted.data.nightlyRate === waiting.data.nightlyRate && converted.data.notes === "vue mer";
})());

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const name of failures) console.error(`  - ${name}`);
  process.exit(1);
}
console.log("\nAll hotel rule checks passed.");
