import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { AuthRole, AuthUser } from "@/lib/auth";
import { CHECKLIST, type Departure, type PortalAssignment } from "@/lib/portals";
import { getDb } from "./mongo";
import { readDatabase } from "./repository";
import { listWorkspaceUsers } from "./auth/users";
import { notify } from "./notifications";

type Stored<T> = T & { tenantId: string };

/** Drops Mongo-only fields before a record is sent to the browser. */
export function withoutInternal<T extends Record<string, unknown>, K extends keyof T>(row: T, ...fields: K[]): Omit<T, K> {
  const copy = { ...row };
  for (const field of fields) delete (copy as Record<string, unknown>)[field as string];
  return copy;
}

const short = z.string().trim().max(200);
const id = z.string().min(1).max(100);
const date = z.iso.date();

export const departureInput = z.object({
  id: id.optional(),
  reference: short.min(1),
  packageName: short.min(1),
  departureDate: date,
  returnDate: date,
  guideId: id,
  makkahHotel: short,
  madinahHotel: short,
  transport: short,
  /** Amount required to open an Omra request. */
  depositAmount: z.number().min(0).max(1_000_000).optional(),
  schedule: z.array(z.object({ date, time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/), title: short.min(1) })).max(60),
  status: z.enum(["draft", "confirmed", "travelling", "completed", "cancelled"]),
}).strict().refine(row => row.returnDate >= row.departureDate && row.schedule.every(item => item.date >= row.departureDate && item.date <= row.returnDate), "Dates de départ ou de programme invalides.");

export const assignmentInput = z.object({
  userId: id,
  kind: z.enum(["pilgrim", "client", "partnerships"]),
  targetId: id,
  departureId: id.optional(),
  emergencyContact: short.optional(),
  passport: short.optional(),
  visa: short.optional(),
}).strict();

export class PortalError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** One assignment per account and role; pilgrim + client can coexist. */
export function assignmentKey(userId: string, kind: PortalAssignment["kind"]) {
  return `${userId}:${kind}`;
}

export async function findAssignment(userId: string, tenantId: string, kind: PortalAssignment["kind"]) {
  const { assignments } = await portalCollections();
  return assignments.findOne({
    tenantId,
    kind,
    $or: [{ _id: assignmentKey(userId, kind) }, { _id: userId, kind }],
  });
}

/** Legacy documents used `_id = userId`, so every write migrates its kind. */
export async function removeAssignment(userId: string, tenantId: string, kind?: PortalAssignment["kind"]) {
  const { assignments } = await portalCollections();
  await assignments.deleteMany({
    tenantId,
    ...(kind ? { kind } : {}),
    $or: kind
      ? [{ _id: userId }, { _id: assignmentKey(userId, kind) }]
      : [{ _id: userId }, { _id: { $regex: `^${userId}:` } }],
  });
}

export function accountRoles(account: { role: string; roles?: string[] }) {
  return new Set([account.role, ...(account.roles ?? [])]);
}

export async function portalCollections() {
  const db = await getDb();
  return {
    departures: db.collection<Stored<Departure> & { _id: string }>("umrah_departures"),
    assignments: db.collection<Stored<PortalAssignment> & { _id: string }>("portal_assignments"),
    commissions: db.collection<{ _id: string; tenantId: string; agencyId: string; bookingId: string; amount: number; paidAt: string }>("agency_commission_payouts"),
    checklists: db.collection<{ _id: string; tenantId: string; departureId: string; items: Record<string, boolean> }>("umrah_checklists"),
  };
}

export interface DossierRecord {
  id: string;
  reference: string;
  packageName: string;
  status: string;
  clientId?: string;
  departureId?: string;
  visaStatus?: string;
  permitStatus?: string;
  travellers?: number;
}

type StoredDossier = DossierRecord & { _id?: string; tenantId?: string; [key: string]: unknown };

function normalizeDossier(row: StoredDossier): DossierRecord | null {
  const id = row.id ?? row._id;
  if (!id) return null;
  const copy = { ...row };
  delete copy._id;
  delete copy.tenantId;
  return {
    ...copy,
    id,
    reference: String(row.reference ?? ""),
    packageName: String(row.packageName ?? ""),
    status: String(row.status ?? "pending"),
  };
}

/**
 * Dossiers live in two places: the legacy workspace snapshot (demo/seed data)
 * and the `umrah_registrations` collection (requests approved after the Omra
 * pipeline shipped). Read both so newly approved pilgrims are immediately
 * visible in the admin, guide and chat workspaces.
 */
export async function listDossiers(tenantId: string): Promise<DossierRecord[]> {
  const database = await readDatabase(tenantId);
  const db = await getDb();
  const stored = await db.collection<StoredDossier>("umrah_registrations").find({ tenantId }).toArray();
  const merged = new Map<string, DossierRecord>();
  for (const row of database.umrahRegistrations ?? []) {
    const dossier = normalizeDossier(row as unknown as StoredDossier);
    if (dossier) merged.set(dossier.id, dossier);
  }
  for (const row of stored) {
    const dossier = normalizeDossier(row);
    if (dossier) merged.set(dossier.id, dossier);
  }
  return [...merged.values()];
}

export function isDossierActive(dossier: DossierRecord | undefined) {
  return !dossier || dossier.status !== "cancelled";
}

export async function portalContext(user: AuthUser, role: AuthRole = user.role) {
  const collections = await portalCollections();
  const tenantId = user.tenantId;
  const assignmentKind = (["pilgrim", "client", "partnerships"] as const).find(kind => kind === role);
  const assignment = assignmentKind ? await findAssignment(user.id, tenantId, assignmentKind) : null;
  const filter = role === "admin" ? { tenantId } :
    role === "guide" ? { tenantId, guideId: user.id } :
    { tenantId, _id: assignment?.departureId ?? "" };
  const departures = await collections.departures.find(filter).sort({ departureDate: 1 }).toArray();
  return { ...collections, assignment, visibleDepartures: departures };
}

export async function saveDeparture(user: AuthUser, input: z.infer<typeof departureInput>) {
  const users = await listWorkspaceUsers(user.tenantId);
  const account = users.find(row => row.id === input.guideId);
  if (!account || !accountRoles(account).has("guide"))
    throw new PortalError("Sélectionnez un accompagnateur de cet espace.");
  const { departures } = await portalCollections();
  const departureId = input.id ?? randomUUID();
  const record = { ...input, id: departureId, tenantId: user.tenantId };
  const previous = input.id ? await departures.findOne({ _id: departureId, tenantId: user.tenantId }) : null;
  if (input.id) {
    const result = await departures.updateOne({ _id: departureId, tenantId: user.tenantId }, { $set: record });
    if (!result.matchedCount) throw new PortalError("Départ introuvable.", 404);
  } else await departures.insertOne({ ...record, _id: departureId });
  if (previous?.guideId !== input.guideId) {
    await notify({
      tenantId: user.tenantId,
      userId: input.guideId,
      type: "departure_assigned",
      title: previous ? "Départ réaffecté" : "Nouveau départ assigné",
      body: `${input.reference} · ${input.packageName}`,
      link: "/guide",
    });
  }
  return record;
}

export async function saveAssignment(user: AuthUser, input: PortalAssignment) {
  const users = await listWorkspaceUsers(user.tenantId);
  const account = users.find(row => row.id === input.userId);
  if (!account || !accountRoles(account).has(input.kind))
    throw new PortalError("Le compte et le rôle sélectionnés ne correspondent pas.");
  const database = await readDatabase(user.tenantId);
  const registrations = await listDossiers(user.tenantId);
  const { assignments, departures } = await portalCollections();
  if (input.kind === "pilgrim") {
    if (!registrations.some(row => row.id === input.targetId) ||
      !input.departureId || !await departures.findOne({ _id: input.departureId, tenantId: user.tenantId }))
      throw new PortalError("Sélectionnez un dossier et un départ de cet espace.");
  } else {
    if (input.departureId || input.emergencyContact || input.passport || input.visa)
      throw new PortalError("Ces informations sont réservées aux pèlerins.");
    const targets = input.kind === "client" ? database.clients : database.agencies;
    if (!targets.some(row => row.id === input.targetId))
      throw new PortalError("La fiche sélectionnée est introuvable.");
  }
  // Remove the legacy single-document assignment for this role only, keeping
  // the account's other assignments (e.g. client) reachable.
  await removeAssignment(input.userId, user.tenantId, input.kind);
  await assignments.replaceOne(
    { _id: assignmentKey(input.userId, input.kind), tenantId: user.tenantId },
    { ...input, tenantId: user.tenantId },
    { upsert: true },
  );
  const departure = input.departureId
    ? await departures.findOne({ _id: input.departureId, tenantId: user.tenantId })
    : null;
  await notify({
    tenantId: user.tenantId,
    userId: input.userId,
    type: "assignment_updated",
    title: "Affectation mise à jour",
    body: departure ? `${departure.reference} · ${departure.packageName}` : "",
    link: input.kind === "pilgrim" ? "/pilgrim" : input.kind === "client" ? "/client" : "/business",
  });
}

export async function portalData(user: AuthUser, role: AuthRole = user.role) {
  const ctx = await portalContext(user, role);
  const database = await readDatabase(user.tenantId);
  const registrations = await listDossiers(user.tenantId);
  const dossier = ctx.assignment ? registrations.find(row => row.id === ctx.assignment?.targetId) : undefined;
  const hasDossier = role !== "pilgrim" || (!!ctx.assignment && isDossierActive(dossier));
  const departures = (hasDossier ? ctx.visibleDepartures : []).map(row => withoutInternal(row, "_id", "tenantId"));
  if (role === "admin") {
    return { departures, users: await listWorkspaceUsers(user.tenantId),
      assignments: (await ctx.assignments.find({ tenantId: user.tenantId }).toArray()).map(row => withoutInternal(row, "_id", "tenantId")),
      dossiers: registrations.map(row => ({ id: row.id, reference: row.reference, packageName: row.packageName, departureId: row.departureId })),
      clients: database.clients.map(row => ({ id: row.id, name: row.firstName + " " + row.lastName })),
      agencies: database.agencies.map(row => ({ id: row.id, name: row.name })),
      commissionBookings: database.bookings.filter(row => row.agencyId && !["cancelled", "no_show"].includes(row.status)).map(row => ({ id: row.id, reference: row.reference })),
      payouts: (await ctx.commissions.find({ tenantId: user.tenantId }).toArray()).map(row => withoutInternal(row, "_id", "tenantId")),
    };
  }
  if (role === "guide" || role === "pilgrim") {
    const ids = departures.map(row => row.id);
    const members = role === "guide"
      ? await ctx.assignments.find({ tenantId: user.tenantId, kind: "pilgrim", departureId: { $in: ids } }).toArray()
      : ctx.assignment ? [ctx.assignment] : [];
    const users = await listWorkspaceUsers(user.tenantId);
    const roster = await Promise.all(members.filter(member => users.some(row => row.id === member.userId && accountRoles(row).has("pilgrim"))).flatMap(member => {
      const dossier = registrations.find(row => row.id === member.targetId);
      if (!dossier || !isDossierActive(dossier) || !ids.includes(member.departureId ?? "")) return [];
      const traveller = users.find(row => row.id === member.userId);
      return [ctx.checklists.findOne({ _id: member.userId, tenantId: user.tenantId, departureId: member.departureId }).then(progress => ({
        userId: member.userId, departureId: member.departureId, reference: dossier.reference, name: traveller?.name ?? "Pèlerin",
        status: dossier.status, visaStatus: dossier.visaStatus, permitStatus: dossier.permitStatus,
        travellers: dossier.travellers, items: progress?.items ?? {},
      }))];
    }));
    const guide = users.find(row => row.id === departures[0]?.guideId && accountRoles(row).has("guide"));
    return { departures, roster, guide: guide ? { name: guide.name, email: guide.email } : null,
      profile: role === "pilgrim" && hasDossier && ctx.assignment ? { emergencyContact: ctx.assignment.emergencyContact ?? "", passport: ctx.assignment.passport ?? "", visa: ctx.assignment.visa ?? "" } : undefined };
  }
  const agency = role === "partnerships" ? database.agencies.find(row => row.id === ctx.assignment?.targetId) : undefined;
  const client = role === "client" ? database.clients.find(row => row.id === ctx.assignment?.targetId) : undefined;
  const bookings = database.bookings.filter(row => agency ? row.agencyId === agency.id : client ? row.clientId === client.id : false);
  const umrahDepartures = role === "client"
    ? (await (await portalCollections()).departures.find({ tenantId: user.tenantId, status: { $in: ["confirmed", "travelling"] } }).sort({ departureDate: 1 }).toArray()).map(row => withoutInternal(row, "_id", "tenantId"))
    : undefined;
  const bookingIds = new Set(bookings.map(row => row.id));
  return {
    agency: agency ? { id: agency.id, name: agency.name, commissionRate: agency.commissionRate } : undefined,
    client: client ? { name: client.firstName + " " + client.lastName, email: client.email } : undefined,
    clients: agency ? database.clients.filter(row => row.agencyId === agency.id).map(row => ({ id: row.id, name: row.firstName + " " + row.lastName })) : undefined,
    payouts: agency ? (await ctx.commissions.find({ tenantId: user.tenantId, agencyId: agency.id }).toArray()).map(row => withoutInternal(row, "_id", "tenantId")) : undefined,
    trips: bookings.map(row => ({ id: row.id, reference: row.reference, checkIn: row.checkIn, checkOut: row.checkOut, status: row.status, total: row.total, paid: row.paid,
      hotel: database.hotels.find(hotel => hotel.id === row.hotelId)?.name ?? "",
      invoice: database.invoices.filter(invoice => invoice.bookingId === row.id && invoice.status !== "cancelled" && invoice.status !== "draft").map(invoice => ({ number: invoice.number, total: invoice.total, paid: invoice.paid, dueAt: invoice.dueAt, status: invoice.status })),
    })),
    payments: database.payments.filter(row => bookingIds.has(row.bookingId)).map(row => ({ bookingId: row.bookingId, reference: row.reference, amount: row.amount, status: row.status, paidAt: row.paidAt })),
    umrahDepartures,
    clientId: client?.id,
    hotels: database.hotels.map((row) => ({ id: row.id, name: row.name, city: row.city, basePrice: row.basePrice })),
  };
}

export async function updateChecklist(user: AuthUser, departureId: string, item: string, done: boolean) {
  if (!Object.hasOwn(CHECKLIST, item)) throw new PortalError("Étape inconnue.");
  const ctx = await portalContext(user);
  const departure = ctx.visibleDepartures[0];
  const dossiers = await listDossiers(user.tenantId);
  const dossier = ctx.assignment ? dossiers.find(row => row.id === ctx.assignment?.targetId) : undefined;
  if (!departure || departure.id !== departureId || !ctx.assignment || departure.status === "cancelled" || !isDossierActive(dossier))
    throw new PortalError("Aucun départ actif attribué.", 403);
  // Pipeline keeps concurrent item edits independent and resets progress when
  // the administrator moves this account to another departure.
  await ctx.checklists.updateOne({ _id: user.id, tenantId: user.tenantId }, [
    { $set: { tenantId: user.tenantId, departureId: departure.id, items: {
      $mergeObjects: [{ $cond: [{ $eq: ["$departureId", departure.id] }, "$items", {}] }, { [item]: done }],
    } } },
  ], { upsert: true });
}

/** Record one completed payout per reservation without changing its cash ledger. */
export async function recordCommissionPayout(user: AuthUser, bookingId: string) {
  const database = await readDatabase(user.tenantId);
  const booking = database.bookings.find(row => row.id === bookingId);
  const agency = database.agencies.find(row => row.id === booking?.agencyId);
  if (!booking || !agency || ["cancelled", "no_show"].includes(booking.status))
    throw new PortalError("Réservation d’agence introuvable.", 404);
  const { commissions } = await portalCollections();
  const key = user.tenantId + ":" + bookingId;
  await commissions.updateOne({ _id: key, tenantId: user.tenantId }, { $setOnInsert: {
    _id: key, tenantId: user.tenantId, agencyId: agency.id, bookingId,
    amount: Math.round(booking.total * agency.commissionRate * 1000) / 1000,
    paidAt: new Date().toISOString(),
  } }, { upsert: true });
}
