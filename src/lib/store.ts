"use client";

import { hasWorkspaceAccess } from "./access";

import { useSyncExternalStore } from "react";
import { addDays, toISODate, uid } from "./format";
import { DB_VERSION, STORAGE_KEY } from "./config";
import { createSeedDatabase } from "./seed";
import { mergeDatabases } from "./sync-merge";
import type { AuthUser } from "./auth";
import {
  invoiceTotals,
  roundMoney,
  nextInvoiceNumber,
  refundQuote,
  resolveInvoiceStatus,
  transitionBooking,
  quoteStay,
  validateBooking,
  type BookingDraft,
} from "./domain";
import { findRoomType } from "./hotel-inventory";
import { getWaitlist, offeredWaitlistIds } from "./hotel-waitlist";
import { previewPriceChange } from "./hotel-pricing";
import {
  validateBlockout,
  validateHotel,
  validateLocation,
  validateRateRule,
  type HotelInput,
} from "./hotel-validation";
import type {
  Agency,
  AgencyStatus,
  Booking,
  BookingStatus,
  Client,
  Database,
  Hotel,
  HotelBlockout,
  HotelLocation,
  HotelRateRule,
  Invoice,
  OutboxItem,
  WaitlistEntry,
  Payment,
  PaymentMethod,
  Result,
  Expense,
  UmrahRegistration,
} from "./types";

/* ------------------------------------------------------------------ */
/* Reactive local-first store                                          */
/* ------------------------------------------------------------------ */

const SERVER_SNAPSHOT = createSeedDatabase();
const GUEST_STORAGE_KEY = `${STORAGE_KEY}:guest`;

let state: Database = SERVER_SNAPSHOT;
let hydrated = false;
let activeStorageKey = STORAGE_KEY;
let syncUser: AuthUser | null = null;
let syncing = false;
let syncError = "";
let baseline: Database = SERVER_SNAPSHOT;

export function getSyncError() {
  return syncError;
}
export function subscribeStore(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function configureSync(user: AuthUser | null) {
  syncUser = user && hasWorkspaceAccess(user.role) ? user : null;
  if (typeof window === "undefined") return;
  if (!syncUser) {
    if (activeStorageKey !== STORAGE_KEY && activeStorageKey !== GUEST_STORAGE_KEY) {
      activeStorageKey = STORAGE_KEY;
      state = SERVER_SNAPSHOT;
      baseline = SERVER_SNAPSHOT;
      syncError = "";
      hydrated = false;
      hydrateStore();
      emit();
    }
    return;
  }
  user = syncUser;
  const key = `${STORAGE_KEY}:${user.tenantId}`;
  if (activeStorageKey !== key) {
    try {
      const owner = localStorage.getItem(`${STORAGE_KEY}:owner`);
      const existing = localStorage.getItem(key);
      const canMigrate = !owner || owner === user.tenantId;
      const nextState = existing
        ? (JSON.parse(existing) as Database)
        : canMigrate
          ? state
          : createSeedDatabase();
      if (
        nextState.version !== DB_VERSION ||
        !Array.isArray(nextState.bookings)
      )
        throw new Error("Snapshot invalide");
      localStorage.setItem(`${STORAGE_KEY}:owner`, user.tenantId);
      activeStorageKey = key;
      state = nextState;
      try {
        baseline =
          (JSON.parse(
            localStorage.getItem(`${key}:base`) ?? "null",
          ) as Database) ?? SERVER_SNAPSHOT;
      } catch {
        baseline = SERVER_SNAPSHOT;
      }
      persist(state);
      emit();
    } catch {
      syncUser = null;
      syncError =
        "Le stockage de cet espace est inaccessible. Exportez vos données et vérifiez le stockage du navigateur avant de synchroniser.";
      emit();
      return;
    }
  }
  void flushOutbox();
}

export function setUmrahValue(key: string, value: string) {
  const db = clone();
  db.umrah = { ...db.umrah, [key]: value };
  log(db, "booking", "update", "Préparation Omra enregistrée");
  commit(db);
}

export function saveExpense(
  input: Omit<Expense, "id" | "createdAt">,
  id?: string,
): Result<Expense> {
  const db = clone();
  if (
    !input.label.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.date)
  )
    return { ok: false, error: "Libellé, date et montant positif requis." };
  const previous = db.expenses?.find((row) => row.id === id);
  const expense: Expense = {
    ...input,
    label: input.label.trim(),
    amount: roundMoney(input.amount),
    id: id ?? uid("exp"),
    createdAt: previous?.createdAt ?? new Date().toISOString(),
  };
  db.expenses = [
    ...(db.expenses ?? []).filter((row) => row.id !== expense.id),
    expense,
  ];
  log(db, "expense", id ? "update" : "create", `Dépense · ${expense.label}`);
  commit(db);
  return { ok: true, data: expense };
}

export function deleteExpense(id: string) {
  const db = clone();
  db.expenses = (db.expenses ?? []).filter((row) => row.id !== id);
  log(db, "expense", "delete", "Dépense supprimée");
  commit(db);
}

export function saveUmrahRegistration(
  input: Omit<UmrahRegistration, "id" | "reference" | "createdAt">,
  id?: string,
): Result<UmrahRegistration> {
  const db = clone();
  if (!db.clients.some((client) => client.id === input.clientId))
    return { ok: false, error: "Sélectionnez un client existant." };
  if (
    !input.packageName.trim() ||
    !input.departureDate ||
    input.returnDate <= input.departureDate ||
    !Number.isInteger(input.travellers) ||
    input.travellers < 1 ||
    input.travellers > 100
  )
    return {
      ok: false,
      error: "Vérifiez la formule, les dates et le nombre de voyageurs.",
    };
  if (
    input.bookingId &&
    !db.bookings.some(
      (booking) =>
        booking.id === input.bookingId && booking.clientId === input.clientId,
    )
  )
    return {
      ok: false,
      error: "La réservation liée doit appartenir au même client.",
    };
  const previous = db.umrahRegistrations?.find((row) => row.id === id);
  const registrationId = id ?? uid("umr");
  const row: UmrahRegistration = {
    ...input,
    packageName: input.packageName.trim(),
    id: registrationId,
    reference:
      previous?.reference ?? `UMR-${registrationId.slice(-8).toUpperCase()}`,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
  };
  db.umrahRegistrations = [
    ...(db.umrahRegistrations ?? []).filter((item) => item.id !== row.id),
    row,
  ];
  log(
    db,
    "umrahRegistration",
    id ? "update" : "create",
    `Dossier Omra · ${row.reference}`,
  );
  commit(db);
  return { ok: true, data: row };
}

export function deleteUmrahRegistration(id: string): Result<true> {
  const db = clone();
  const row = db.umrahRegistrations?.find((item) => item.id === id);
  if (!row) return { ok: false, error: "Dossier introuvable." };
  if (row.bookingId || !["draft", "cancelled"].includes(row.status))
    return {
      ok: false,
      error:
        "Annulez le dossier et retirez son lien financier avant de le supprimer.",
    };
  db.umrahRegistrations = db.umrahRegistrations?.filter(
    (item) => item.id !== id,
  );
  log(
    db,
    "umrahRegistration",
    "delete",
    `Dossier Omra supprimé · ${row.reference}`,
  );
  commit(db);
  return { ok: true, data: true };
}
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function persist(next: Database) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(activeStorageKey, JSON.stringify(next));
  } catch {
    // Quota exceeded or storage disabled: the app keeps working in memory.
  }
}

export function hydrateStore() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    // Keep a migrated legacy workspace out of subsequent guest sessions.
    if (activeStorageKey === STORAGE_KEY && localStorage.getItem(`${STORAGE_KEY}:owner`)) {
      activeStorageKey = GUEST_STORAGE_KEY;
    }
    const raw = window.localStorage.getItem(activeStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Database;
      if (parsed.version === DB_VERSION && Array.isArray(parsed.bookings)) {
        state = { ...createSeedDatabase(), ...parsed };
        emit();
        return;
      }
    }
  } catch {
    // Corrupted payload: fall back to the demo dataset.
  }
  persist(state);
}

export function resetDemoData() {
  state = createSeedDatabase();
  hydrated = true;
  persist(state);
  emit();
}

/** Replace the local snapshot with data restored from the backend. */
export function replaceDatabase(next: Database) {
  state = {
    version: DB_VERSION,
    clients: next.clients ?? [],
    agencies: next.agencies ?? [],
    hotels: next.hotels ?? [],
    bookings: next.bookings ?? [],
    payments: next.payments ?? [],
    invoices: next.invoices ?? [],
    waitlist: next.waitlist ?? [],
    outbox: next.outbox ?? [],
    umrah: next.umrah ?? {},
    expenses: next.expenses ?? [],
    umrahRegistrations: next.umrahRegistrations ?? [],
  };
  hydrated = true;
  persist(state);
  emit();
}

export function useDatabase(): Database {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => SERVER_SNAPSHOT,
  );
}

export function useStoreReady(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => hydrated,
    () => false,
  );
}

function clone(): Database {
  hydrateStore();
  return {
    ...state,
    clients: [...state.clients],
    agencies: [...state.agencies],
    hotels: [...state.hotels],
    bookings: [...state.bookings],
    payments: [...state.payments],
    invoices: [...state.invoices],
    waitlist: [...(state.waitlist ?? [])],
    outbox: [...state.outbox],
  };
}

function commit(next: Database) {
  state = next;
  persist(next);
  emit();
}

function log(
  db: Database,
  entity: OutboxItem["entity"],
  action: OutboxItem["action"],
  label: string,
) {
  db.outbox = [
    {
      id: uid("op"),
      entity,
      action,
      label,
      at: new Date().toISOString(),
      synced: false,
    },
    ...db.outbox,
  ];
}

export function pendingSyncCount(db: Database): number {
  return db.outbox.filter((item) => !item.synced).length;
}

/** Acknowledgements are applied only after the server commits the snapshot.
 * A three-way merge preserves edits made while the request was in flight. */
export async function flushOutbox() {
  if (!isOnline() || !syncUser || syncing) return;
  syncing = true;
  const sent = clone();
  const storageKey = activeStorageKey;
  const userId = syncUser.id;
  try {
    const response = await fetch("/api/sync/auto", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base: baseline, database: sent }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error ?? "Synchronisation indisponible.");
    if (activeStorageKey !== storageKey || syncUser?.id !== userId) return;
    const remote = result.database as Database;
    const merged = mergeDatabases(sent, state, remote);
    if (merged.conflicts.length)
      throw new Error(
        "Une modification reçue pendant l’envoi entre en conflit avec votre travail. Exportez les données locales avant de restaurer dans Réglages.",
      );
    const next = merged.database;
    const acknowledged = new Set(sent.outbox.map((row) => row.id));
    next.outbox = state.outbox.map((row) =>
      acknowledged.has(row.id) ? { ...row, synced: true } : row,
    );
    // Keep the audit log bounded only after acknowledgement; pending edits are never dropped.
    next.outbox = [
      ...next.outbox.filter((row) => !row.synced),
      ...next.outbox.filter((row) => row.synced).slice(0, 100),
    ];
    baseline = remote;
    localStorage.setItem(`${storageKey}:base`, JSON.stringify(remote));
    syncError = "";
    commit(next);
  } catch (cause) {
    syncError =
      cause instanceof Error ? cause.message : "Synchronisation indisponible.";
    emit();
  } finally {
    syncing = false;
  }
}

export function subscribeToConnectivity() {
  if (typeof window === "undefined") return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const online = () => {
    timer = setTimeout(() => flushOutbox(), 900);
  };
  const reload = (event: StorageEvent) => {
    if (event.key !== activeStorageKey || !event.newValue) return;
    try {
      state = {
        ...createSeedDatabase(),
        ...(JSON.parse(event.newValue) as Database),
      };
      emit();
    } catch {
      // Ignore malformed cross-tab payloads.
    }
  };
  const interval = setInterval(() => {
    void flushOutbox();
  }, 30000);
  const unsubscribe = subscribeStore(() => {
    if (syncing || !pendingSyncCount(state)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void flushOutbox();
    }, 1200);
  });
  window.addEventListener("online", online);
  window.addEventListener("storage", reload);
  return () => {
    if (timer) clearTimeout(timer);
    clearInterval(interval);
    unsubscribe();
    window.removeEventListener("online", online);
    window.removeEventListener("storage", reload);
  };
}

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

function bookingReference(db: Database): string {
  const year = new Date().getFullYear();
  const prefix = `VPY-${year}-`;
  const highest = db.bookings
    .map((booking) => booking.reference)
    .filter((reference) => reference.startsWith(prefix))
    .map((reference) => Number(reference.slice(prefix.length)))
    .filter((value) => Number.isFinite(value))
    .reduce((max, value) => Math.max(max, value), 1000);
  return `${prefix}${highest + 1}`;
}

export function createBooking(
  draft: BookingDraft,
  confirm = false,
): Result<Booking> {
  const db = clone();
  const validation = validateBooking(db, draft);
  if (!validation.ok) return validation;
  const { hotel, quote, agency, roomType } = validation.data;

  const booking: Booking = {
    id: uid("b"),
    reference: bookingReference(db),
    clientId: draft.clientId,
    hotelId: hotel.id,
    agencyId: agency?.id ?? null,
    checkIn: draft.checkIn,
    checkOut: draft.checkOut,
    guests: draft.guests,
    rooms: draft.rooms,
    status: confirm ? "confirmed" : "pending",
    roomTypeId: roomType?.id ?? null,
    ...(roomType ? { roomTypeName: roomType.name } : {}),
    nightlyRate: quote.nightlyRate,
    nightlyRates: quote.breakdown.map((night) => night.rate),
    subtotal: quote.subtotal,
    taxes: quote.taxes,
    total: quote.total,
    paid: 0,
    channel: draft.channel,
    notes: draft.notes.trim(),
    createdAt: new Date().toISOString(),
    cancellation: null,
  };

  db.bookings = [booking, ...db.bookings];
  log(
    db,
    "booking",
    "create",
    `Réservation ${booking.reference} · ${hotel.name}`,
  );
  commit(db);
  return { ok: true, data: booking };
}

/** Keeps the quoted price. Used only when the room type is already full. */
export function joinWaitlist(draft: BookingDraft): Result<WaitlistEntry> {
  const db = clone();
  const validation = validateBooking(db, draft);
  if (validation.ok) {
    return { ok: false, error: "Des chambres sont libres : créez la réservation directement." };
  }
  const full = validation.error.startsWith("Complet") || validation.error.startsWith("Il ne reste que");
  if (!full) return validation;

  const hotel = db.hotels.find((item) => item.id === draft.hotelId);
  const client = db.clients.find((item) => item.id === draft.clientId);
  if (!hotel || !client) return validation;
  const roomType = findRoomType(hotel, draft.roomTypeId);
  const quote = quoteStay(hotel, draft.checkIn, draft.checkOut, draft.rooms, roomType?.id ?? null);
  const duplicate = getWaitlist(db).some(
    (entry) =>
      entry.status === "waiting" &&
      entry.clientId === client.id &&
      entry.hotelId === hotel.id &&
      (entry.roomTypeId ?? null) === (roomType?.id ?? null) &&
      entry.checkIn === draft.checkIn &&
      entry.checkOut === draft.checkOut,
  );
  if (duplicate) return { ok: false, error: "Ce client est déjà en liste d’attente pour ce séjour." };

  const entry: WaitlistEntry = {
    id: uid("wl"),
    hotelId: hotel.id,
    clientId: client.id,
    agencyId: draft.agencyId,
    roomTypeId: roomType?.id ?? null,
    ...(roomType ? { roomTypeName: roomType.name } : {}),
    checkIn: draft.checkIn,
    checkOut: draft.checkOut,
    guests: draft.guests,
    rooms: draft.rooms,
    channel: draft.channel,
    notes: draft.notes.trim(),
    nightlyRate: quote.nightlyRate,
    nightlyRates: quote.breakdown.map((night) => night.rate),
    subtotal: quote.subtotal,
    taxes: quote.taxes,
    total: quote.total,
    status: "waiting",
    createdAt: new Date().toISOString(),
    bookingId: null,
  };
  db.waitlist = [entry, ...getWaitlist(db)];
  log(db, "waitlist", "create", `Liste d’attente · ${client.firstName} ${client.lastName} · ${hotel.name}`);
  commit(db);
  return { ok: true, data: entry };
}

/** Turns an offered request into a booking and freezes the price captured at signup. */
export function convertWaitlist(id: string): Result<Booking> {
  const db = clone();
  const entry = getWaitlist(db).find((item) => item.id === id);
  if (!entry || entry.status !== "waiting") return { ok: false, error: "Demande introuvable." };
  const today = toISODate(new Date());
  if (entry.checkOut <= today) return { ok: false, error: "Ce séjour est déjà passé." };
  if (!offeredWaitlistIds(db, entry.hotelId, today).has(entry.id)) {
    return { ok: false, error: "Plus assez de chambres libres pour cette demande." };
  }
  const hotel = db.hotels.find((item) => item.id === entry.hotelId);
  if (!hotel) return { ok: false, error: "Hôtel introuvable." };

  const booking: Booking = {
    id: uid("b"),
    reference: bookingReference(db),
    clientId: entry.clientId,
    hotelId: entry.hotelId,
    agencyId: entry.agencyId,
    checkIn: entry.checkIn,
    checkOut: entry.checkOut,
    guests: entry.guests,
    rooms: entry.rooms,
    status: "pending",
    roomTypeId: entry.roomTypeId,
    ...(entry.roomTypeName ? { roomTypeName: entry.roomTypeName } : {}),
    nightlyRate: entry.nightlyRate,
    nightlyRates: entry.nightlyRates,
    subtotal: entry.subtotal,
    taxes: entry.taxes,
    total: entry.total,
    paid: 0,
    channel: entry.channel,
    notes: entry.notes,
    createdAt: new Date().toISOString(),
    cancellation: null,
  };
  db.bookings = [booking, ...db.bookings];
  db.waitlist = getWaitlist(db).map((item) =>
    item.id === id ? { ...item, status: "booked", bookingId: booking.id } : item,
  );
  log(db, "waitlist", "update", `Liste d’attente convertie · ${booking.reference} · ${hotel.name}`);
  commit(db);
  return { ok: true, data: booking };
}

export function cancelWaitlist(id: string): Result<null> {
  const db = clone();
  const entry = getWaitlist(db).find((item) => item.id === id);
  if (!entry || entry.status !== "waiting") return { ok: false, error: "Demande introuvable." };
  db.waitlist = getWaitlist(db).map((item) => (item.id === id ? { ...item, status: "cancelled" } : item));
  log(db, "waitlist", "delete", "Demande retirée de la liste d’attente");
  commit(db);
  return { ok: true, data: null };
}

export function updateBooking(
  id: string,
  draft: BookingDraft,
): Result<Booking> {
  const db = clone();
  const booking = db.bookings.find((item) => item.id === id);
  if (!booking) return { ok: false, error: "Réservation introuvable." };
  if (!["pending", "confirmed"].includes(booking.status)) {
    return {
      ok: false,
      error:
        "Seules les réservations en attente ou confirmées peuvent être modifiées.",
    };
  }

  const validation = validateBooking(db, draft, id);
  if (!validation.ok) return validation;
  const { hotel, quote, agency, roomType } = validation.data;
  // Same stay, same rooms: the price agreed at booking time is kept even if rates changed since.
  const samePricing =
    booking.hotelId === hotel.id &&
    booking.checkIn === draft.checkIn &&
    booking.checkOut === draft.checkOut &&
    booking.rooms === draft.rooms &&
    (booking.roomTypeId ?? null) === (roomType?.id ?? null);

  const updated: Booking = {
    ...booking,
    clientId: draft.clientId,
    hotelId: hotel.id,
    agencyId: agency?.id ?? null,
    checkIn: draft.checkIn,
    checkOut: draft.checkOut,
    guests: draft.guests,
    rooms: draft.rooms,
    roomTypeId: roomType?.id ?? null,
    roomTypeName: roomType?.name,
    ...(samePricing
      ? {}
      : {
          nightlyRate: quote.nightlyRate,
          nightlyRates: quote.breakdown.map((night) => night.rate),
          subtotal: quote.subtotal,
          taxes: quote.taxes,
          total: quote.total,
        }),
    channel: draft.channel,
    notes: draft.notes.trim(),
  };

  db.bookings = db.bookings.map((item) => (item.id === id ? updated : item));
  const invoice = db.invoices.find(
    (item) => item.bookingId === id && item.status !== "cancelled",
  );
  if (invoice && !samePricing) {
    const lines = invoice.lines.map((line, index) =>
      index === 0
        ? {
            ...line,
            quantity: quote.nights * draft.rooms,
            unitPrice: quote.nightlyRate,
          }
        : line,
    );
    const totals = invoiceTotals(lines);
    db.invoices = db.invoices.map((item) =>
      item.id === invoice.id
        ? { ...item, lines, ...totals, paid: Math.min(item.paid, totals.total) }
        : item,
    );
  }
  log(db, "booking", "update", `Réservation ${updated.reference} modifiée`);
  commit(db);
  return { ok: true, data: updated };
}

export function setBookingStatus(
  id: string,
  status: BookingStatus,
): Result<Booking> {
  const db = clone();
  const booking = db.bookings.find((item) => item.id === id);
  if (!booking) return { ok: false, error: "Réservation introuvable." };
  const transition = transitionBooking(booking, status);
  if (!transition.ok) return transition;
  const updated = transition.data;
  db.bookings = db.bookings.map((item) => (item.id === id ? updated : item));
  log(db, "booking", "update", `${updated.reference} → ${status}`);
  commit(db);
  return { ok: true, data: updated };
}

export function cancelBooking(
  id: string,
  reason: string,
): Result<{ booking: Booking; refund: number }> {
  const db = clone();
  const booking = db.bookings.find((item) => item.id === id);
  if (!booking) return { ok: false, error: "Réservation introuvable." };
  if (booking.status === "cancelled" || booking.status === "checked_out") {
    return { ok: false, error: "Cette réservation ne peut plus être annulée." };
  }

  const quote = refundQuote(booking);
  const refund = Math.min(booking.paid, quote.amount);
  const updated: Booking = {
    ...booking,
    status: "cancelled",
    paid: roundMoney(booking.paid - refund),
    cancellation: {
      at: new Date().toISOString(),
      reason: reason.trim() || "Annulation client",
      refund,
    },
  };

  if (refund > 0) {
    // Reverse the recorded tender balances; agency credit is not a cash refund.
    const available = new Map<PaymentMethod, number>();
    for (const payment of db.payments.filter(
      (row) => row.bookingId === id && row.status !== "pending",
    )) {
      available.set(
        payment.method,
        roundMoney(
          (available.get(payment.method) ?? 0) +
            (payment.status === "refunded" ? -payment.amount : payment.amount),
        ),
      );
    }
    let remainingRefund = refund;
    const reversals: Payment[] = [];
    for (const [method, balance] of available) {
      const amount = roundMoney(
        Math.min(Math.max(0, balance), remainingRefund),
      );
      if (!amount) continue;
      reversals.push({
        id: uid("p"),
        reference: `REF-${booking.reference.slice(-4)}-${reversals.length + 1}`,
        bookingId: booking.id,
        amount,
        method,
        status: "refunded",
        paidAt: new Date().toISOString(),
        note: "Remboursement automatique (politique d’annulation)",
      });
      remainingRefund = roundMoney(remainingRefund - amount);
    }
    if (remainingRefund > 0.001)
      return {
        ok: false,
        error: "Rapprochez le journal des paiements avant d’annuler ce séjour.",
      };
    db.payments = [...reversals, ...db.payments];
  }

  db.bookings = db.bookings.map((item) => (item.id === id ? updated : item));
  db.invoices = db.invoices.map((invoice) =>
    invoice.bookingId === id
      ? { ...invoice, status: "cancelled", paid: 0 }
      : invoice,
  );
  log(
    db,
    "booking",
    "update",
    `Annulation ${booking.reference} · remboursement ${refund}`,
  );
  commit(db);
  return { ok: true, data: { booking: updated, refund } };
}

/* ------------------------------------------------------------------ */
/* Payments & invoices                                                 */
/* ------------------------------------------------------------------ */

export function recordPayment(
  bookingId: string,
  amount: number,
  method: PaymentMethod,
  note = "",
): Result<Payment> {
  const db = clone();
  const booking = db.bookings.find((item) => item.id === bookingId);
  if (!booking) return { ok: false, error: "Réservation introuvable." };
  if (["cancelled", "no_show"].includes(booking.status))
    return {
      ok: false,
      error: "Impossible d’encaisser une réservation annulée.",
    };
  const remaining = booking.total - booking.paid;
  if (!Number.isFinite(amount) || amount <= 0)
    return { ok: false, error: "Saisissez un montant valide." };
  if (amount > remaining) {
    return {
      ok: false,
      error: "Le montant dépasse le solde restant de la réservation.",
    };
  }

  const payment: Payment = {
    id: uid("p"),
    reference: `PAY-${booking.reference.slice(-4)}-${db.payments.length + 1}`,
    bookingId,
    amount: roundMoney(amount),
    method,
    status: "paid",
    paidAt: new Date().toISOString(),
    note: note.trim(),
  };

  const paid = roundMoney(booking.paid + payment.amount);
  db.payments = [payment, ...db.payments];
  db.bookings = db.bookings.map((item) =>
    item.id === bookingId
      ? {
          ...item,
          paid,
          status:
            item.status === "pending" && paid >= item.total
              ? "confirmed"
              : item.status,
        }
      : item,
  );
  db.invoices = db.invoices.map((invoice) =>
    invoice.bookingId === bookingId && invoice.status !== "cancelled"
      ? {
          ...invoice,
          paid: invoice.paid + payment.amount,
          status: resolveInvoiceStatus({
            ...invoice,
            paid: invoice.paid + payment.amount,
          }),
        }
      : invoice,
  );
  log(
    db,
    "payment",
    "create",
    `Paiement ${payment.amount} TND · ${booking.reference}`,
  );
  commit(db);
  return { ok: true, data: payment };
}

export interface GatewayPaymentInput {
  currency?: string;
  id: string;
  reference: string;
  bookingId: string;
  amount: number;
  paidAt?: string;
  note?: string;
  gateway: "stripe";
  gatewaySessionId?: string;
  gatewayPaymentIntentId?: string;
}

export interface GatewayPaymentResult {
  payment: Payment;
  /** True when the same checkout session was already reconciled locally. */
  duplicate: boolean;
}

/**
 * Reconciles a payment collected by a payment provider into the local snapshot.
 *
 * Unlike `recordPayment`, the identifier and amount come from the provider, and
 * the operation is idempotent: reconciling the same Checkout Session twice (two
 * tabs, a reload after the redirect, a webhook plus a manual confirm) returns the
 * existing payment and does not touch any balance.
 */
export function recordGatewayPayment(
  input: GatewayPaymentInput,
): Result<GatewayPaymentResult> {
  const db = clone();
  const existing = db.payments.find(
    (item) =>
      item.id === input.id ||
      (input.gatewaySessionId !== undefined &&
        item.gatewaySessionId === input.gatewaySessionId),
  );
  if (existing)
    return { ok: true, data: { payment: existing, duplicate: true } };

  const booking = db.bookings.find((item) => item.id === input.bookingId);
  if (!booking)
    return { ok: false, error: "Réservation introuvable localement." };
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: "Montant Stripe invalide." };
  }

  const payment: Payment = {
    id: input.id,
    reference: input.reference,
    bookingId: input.bookingId,
    amount: input.amount,
    method: "card",
    status: "paid",
    paidAt: input.paidAt ?? new Date().toISOString(),
    note: input.note ?? "Paiement en ligne Stripe",
    gateway: "stripe",
    ...(input.gatewaySessionId
      ? { gatewaySessionId: input.gatewaySessionId }
      : {}),
    ...(input.gatewayPaymentIntentId
      ? { gatewayPaymentIntentId: input.gatewayPaymentIntentId }
      : {}),
  };

  const paid = Math.min(booking.total, booking.paid + payment.amount);
  db.payments = [payment, ...db.payments];
  db.bookings = db.bookings.map((item) =>
    item.id === booking.id
      ? {
          ...item,
          paid,
          status:
            item.status === "pending" && item.total > 0 && paid >= item.total
              ? "confirmed"
              : item.status,
        }
      : item,
  );
  db.invoices = db.invoices.map((invoice) => {
    if (invoice.bookingId !== booking.id || invoice.status === "cancelled")
      return invoice;
    const invoicePaid = Math.min(invoice.total, invoice.paid + payment.amount);
    return {
      ...invoice,
      paid: invoicePaid,
      status: resolveInvoiceStatus({ ...invoice, paid: invoicePaid }),
    };
  });
  log(
    db,
    "payment",
    "create",
    `Paiement Stripe ${payment.amount} TND · ${booking.reference}`,
  );
  commit(db);
  return { ok: true, data: { payment, duplicate: false } };
}

export function generateInvoice(bookingId: string): Result<Invoice> {
  const db = clone();
  const booking = db.bookings.find((item) => item.id === bookingId);
  if (!booking) return { ok: false, error: "Réservation introuvable." };
  if (booking.status === "cancelled")
    return {
      ok: false,
      error: "Impossible de facturer une réservation annulée.",
    };
  if (
    db.invoices.some(
      (invoice) =>
        invoice.bookingId === bookingId && invoice.status !== "cancelled",
    )
  ) {
    return {
      ok: false,
      error: "Une facture existe déjà pour cette réservation.",
    };
  }

  const hotel = db.hotels.find((item) => item.id === booking.hotelId);
  const nights = Math.max(
    1,
    Math.round(
      (new Date(booking.checkOut).getTime() -
        new Date(booking.checkIn).getTime()) /
        86_400_000,
    ),
  );
  const lines = [
    {
      label: `${hotel?.name ?? "Hôtel"} — ${nights} nuit${nights > 1 ? "s" : ""} × ${booking.rooms} chambre${booking.rooms > 1 ? "s" : ""}`,
      quantity: nights * booking.rooms,
      unitPrice: booking.nightlyRate,
    },
  ];
  const totals = invoiceTotals(lines);
  const issuedAt = toISODate(new Date());
  const invoice: Invoice = {
    id: uid("inv"),
    number: nextInvoiceNumber(db.invoices),
    bookingId,
    clientId: booking.clientId,
    issuedAt,
    dueAt: toISODate(addDays(new Date(), 15)),
    status: "sent",
    lines,
    ...totals,
    paid: booking.paid,
    notes: "",
  };

  db.invoices = [invoice, ...db.invoices];
  log(db, "invoice", "create", `Facture ${invoice.number}`);
  commit(db);
  return { ok: true, data: invoice };
}

export function markInvoicePaid(invoiceId: string): Result<Payment> {
  const db = clone();
  const invoice = db.invoices.find((item) => item.id === invoiceId);
  if (!invoice) return { ok: false, error: "Facture introuvable." };
  if (invoice.status === "cancelled")
    return { ok: false, error: "Facture annulée." };
  const remaining = invoice.total - invoice.paid;
  if (remaining <= 0)
    return { ok: false, error: "Cette facture est déjà soldée." };
  const result = recordPayment(
    invoice.bookingId,
    remaining,
    "transfer",
    `Solde facture ${invoice.number}`,
  );
  return result;
}

export function setInvoiceStatus(
  id: string,
  status: Invoice["status"],
): Result<Invoice> {
  const db = clone();
  const invoice = db.invoices.find((item) => item.id === id);
  if (!invoice) return { ok: false, error: "Facture introuvable." };
  if (invoice.status === "paid")
    return {
      ok: false,
      error: "Une facture payée ne peut plus être modifiée.",
    };
  const updated = { ...invoice, status };
  db.invoices = db.invoices.map((item) => (item.id === id ? updated : item));
  log(db, "invoice", "update", `Facture ${invoice.number} → ${status}`);
  commit(db);
  return { ok: true, data: updated };
}

/* ------------------------------------------------------------------ */
/* Clients                                                             */
/* ------------------------------------------------------------------ */

export type ClientInput = Omit<Client, "id" | "createdAt">;

export function saveClient(input: ClientInput, id?: string): Result<Client> {
  const db = clone();
  if (!input.firstName.trim() || !input.lastName.trim()) {
    return { ok: false, error: "Le prénom et le nom sont obligatoires." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    return { ok: false, error: "Adresse e-mail invalide." };
  }
  if (
    db.clients.some(
      (client) =>
        client.email.toLowerCase() === input.email.toLowerCase() &&
        client.id !== id,
    )
  ) {
    return { ok: false, error: "Un client utilise déjà cette adresse e-mail." };
  }

  const existing = id ? db.clients.find((item) => item.id === id) : undefined;
  if (id && !existing) return { ok: false, error: "Client introuvable." };

  const client: Client = existing
    ? { ...existing, ...input }
    : { ...input, id: uid("c"), createdAt: new Date().toISOString() };

  db.clients = id
    ? db.clients.map((item) => (item.id === id ? client : item))
    : [client, ...db.clients];
  log(
    db,
    "client",
    id ? "update" : "create",
    `${client.firstName} ${client.lastName}`,
  );
  commit(db);
  return { ok: true, data: client };
}

export function deleteClient(id: string): Result<null> {
  const db = clone();
  if (db.umrahRegistrations?.some((row) => row.clientId === id))
    return {
      ok: false,
      error:
        "Ce client possède un dossier Omra. Conservez sa fiche pour préserver l’historique.",
    };
  if (db.bookings.some((booking) => booking.clientId === id)) {
    return {
      ok: false,
      error:
        "Ce client a un historique de réservations : archivez-le plutôt que de le supprimer.",
    };
  }
  db.clients = db.clients.filter((client) => client.id !== id);
  log(db, "client", "delete", `Client supprimé (${id})`);
  commit(db);
  return { ok: true, data: null };
}

/* ------------------------------------------------------------------ */
/* Agencies                                                            */
/* ------------------------------------------------------------------ */

export type AgencyInput = Omit<Agency, "id" | "createdAt">;

export function saveAgency(input: AgencyInput, id?: string): Result<Agency> {
  const db = clone();
  if (!input.name.trim())
    return { ok: false, error: "Le nom de l’agence est obligatoire." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    return { ok: false, error: "Adresse e-mail invalide." };
  if (input.commissionRate < 0 || input.commissionRate > 0.5) {
    return {
      ok: false,
      error: "La commission doit être comprise entre 0 % et 50 %.",
    };
  }

  const agency: Agency = id
    ? { ...db.agencies.find((item) => item.id === id)!, ...input }
    : { ...input, id: uid("a"), createdAt: new Date().toISOString() };

  if (id && !db.agencies.some((item) => item.id === id))
    return { ok: false, error: "Agence introuvable." };
  db.agencies = id
    ? db.agencies.map((item) => (item.id === id ? agency : item))
    : [agency, ...db.agencies];
  log(db, "agency", id ? "update" : "create", agency.name);
  commit(db);
  return { ok: true, data: agency };
}

export function setAgencyStatus(
  id: string,
  status: AgencyStatus,
): Result<Agency> {
  const db = clone();
  const agency = db.agencies.find((item) => item.id === id);
  if (!agency) return { ok: false, error: "Agence introuvable." };
  if (status === "active" && !agency.contractStart) {
    return {
      ok: false,
      error: "Renseignez la date de début de contrat avant activation.",
    };
  }
  const updated = { ...agency, status };
  db.agencies = db.agencies.map((item) => (item.id === id ? updated : item));
  log(db, "agency", "update", `${agency.name} → ${status}`);
  commit(db);
  return { ok: true, data: updated };
}

export function deleteAgency(id: string): Result<null> {
  const db = clone();
  const hasBookings = db.bookings.some((booking) => booking.agencyId === id);
  const hasClients = db.clients.some((client) => client.agencyId === id);
  if (hasBookings || hasClients) {
    return {
      ok: false,
      error:
        "Des réservations ou clients sont rattachés à cette agence : suspendez-la plutôt.",
    };
  }
  db.agencies = db.agencies.filter((agency) => agency.id !== id);
  log(db, "agency", "delete", `Agence supprimée (${id})`);
  commit(db);
  return { ok: true, data: null };
}

/* ------------------------------------------------------------------ */
/* Hotels                                                              */
/* ------------------------------------------------------------------ */

export type { HotelInput };

/** Business rules live in `validateHotel`: inventory, room types, plans, costs. */
export function saveHotel(input: HotelInput, id?: string): Result<Hotel> {
  const db = clone();
  const validation = validateHotel(db, input, id);
  if (!validation.ok) return validation;
  const existing = id ? db.hotels.find((item) => item.id === id) : undefined;

  const hotel: Hotel = existing
    ? { ...existing, ...validation.data }
    : { ...validation.data, id: uid("h"), createdAt: new Date().toISOString() };

  db.hotels = id
    ? db.hotels.map((item) => (item.id === id ? hotel : item))
    : [hotel, ...db.hotels];
  log(db, "hotel", id ? "update" : "create", hotel.name);
  commit(db);
  return { ok: true, data: hotel };
}

function replaceHotel(db: Database, hotel: Hotel, label: string): void {
  db.hotels = db.hotels.map((item) => (item.id === hotel.id ? hotel : item));
  log(db, "hotel", "update", label);
  commit(db);
}

/**
 * Applies an advised reference rate. Room types move by the same ratio; only
 * future quotes change, since bookings, invoices and payments keep their
 * own amounts.
 */
export function applyHotelPrice(hotelId: string, price: number): Result<Hotel> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return { ok: false, error: "Hôtel introuvable." };
  if (!Number.isFinite(price) || price < 0)
    return { ok: false, error: "Le tarif conseillé est invalide." };
  const preview = previewPriceChange(hotel, price);
  const updated: Hotel = {
    ...hotel,
    basePrice: preview.next,
    ...(hotel.roomTypes?.length
      ? {
          roomTypes: hotel.roomTypes.map((type) => ({
            ...type,
            basePrice:
              preview.roomTypes.find((row) => row.id === type.id)?.to ??
              type.basePrice,
          })),
        }
      : {}),
  };
  replaceHotel(
    db,
    updated,
    `${hotel.name} · tarif ${hotel.basePrice} → ${preview.next} TND`,
  );
  return { ok: true, data: updated };
}

export function saveHotelLocation(
  hotelId: string,
  location: HotelLocation,
): Result<Hotel> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return { ok: false, error: "Hôtel introuvable." };
  const validation = validateLocation(location);
  if (!validation.ok) return validation;
  const updated: Hotel = { ...hotel, location: validation.data };
  replaceHotel(db, updated, `${hotel.name} · localisation mise à jour`);
  return { ok: true, data: updated };
}

export type RateRuleInput = Omit<HotelRateRule, "id">;

export function saveHotelRateRule(
  hotelId: string,
  input: RateRuleInput,
  ruleId?: string,
): Result<HotelRateRule> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return { ok: false, error: "Hôtel introuvable." };
  const rules = hotel.rateRules ?? [];
  if (ruleId && !rules.some((rule) => rule.id === ruleId))
    return { ok: false, error: "Plan tarifaire introuvable." };
  const validation = validateRateRule(hotel, {
    ...input,
    id: ruleId ?? uid("rr"),
  });
  if (!validation.ok) return validation;
  const rule = validation.data;
  replaceHotel(
    db,
    {
      ...hotel,
      rateRules: ruleId
        ? rules.map((item) => (item.id === ruleId ? rule : item))
        : [...rules, rule],
    },
    `${hotel.name} · plan tarifaire « ${rule.name} »`,
  );
  return { ok: true, data: rule };
}

export function deleteHotelRateRule(
  hotelId: string,
  ruleId: string,
): Result<null> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  const rule = hotel?.rateRules?.find((item) => item.id === ruleId);
  if (!hotel || !rule) return { ok: false, error: "Plan tarifaire introuvable." };
  const rateRules = (hotel.rateRules ?? []).filter((item) => item.id !== ruleId);
  replaceHotel(
    db,
    { ...hotel, rateRules: rateRules.length ? rateRules : undefined },
    `${hotel.name} · plan « ${rule.name} » supprimé`,
  );
  return { ok: true, data: null };
}

export type BlockoutInput = Omit<HotelBlockout, "id">;

export function saveHotelBlockout(
  hotelId: string,
  input: BlockoutInput,
  blockoutId?: string,
): Result<HotelBlockout> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  if (!hotel) return { ok: false, error: "Hôtel introuvable." };
  const blockouts = hotel.blockouts ?? [];
  if (blockoutId && !blockouts.some((item) => item.id === blockoutId))
    return { ok: false, error: "Blocage introuvable." };
  const validation = validateBlockout(db, hotel, {
    ...input,
    id: blockoutId ?? uid("blk"),
  });
  if (!validation.ok) return validation;
  const blockout = validation.data;
  replaceHotel(
    db,
    {
      ...hotel,
      blockouts: blockoutId
        ? blockouts.map((item) => (item.id === blockoutId ? blockout : item))
        : [...blockouts, blockout],
    },
    `${hotel.name} · ${blockout.rooms} chambre(s) bloquée(s) · ${blockout.reason}`,
  );
  return { ok: true, data: blockout };
}

export function deleteHotelBlockout(
  hotelId: string,
  blockoutId: string,
): Result<null> {
  const db = clone();
  const hotel = db.hotels.find((item) => item.id === hotelId);
  const blockout = hotel?.blockouts?.find((item) => item.id === blockoutId);
  if (!hotel || !blockout) return { ok: false, error: "Blocage introuvable." };
  const blockouts = (hotel.blockouts ?? []).filter((item) => item.id !== blockoutId);
  replaceHotel(
    db,
    { ...hotel, blockouts: blockouts.length ? blockouts : undefined },
    `${hotel.name} · blocage levé (${blockout.reason})`,
  );
  return { ok: true, data: null };
}

export function deleteHotel(id: string): Result<null> {
  const db = clone();
  if (db.bookings.some((booking) => booking.hotelId === id)) {
    return {
      ok: false,
      error:
        "Cet hôtel a des réservations : archivez-le pour préserver l’historique.",
    };
  }
  db.hotels = db.hotels.filter((hotel) => hotel.id !== id);
  log(db, "hotel", "delete", `Hôtel supprimé (${id})`);
  commit(db);
  return { ok: true, data: null };
}
