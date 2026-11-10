import "server-only";
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { AuthUser } from "@/lib/auth";
import type { Badge } from "@/lib/portals";
import { portalContext, PortalError, findAssignment, accountRoles, listDossiers } from "./portal-data";
import { getDb } from "./mongo";
import { getUserById } from "./auth/users";

const issuer = "voyapro-umrah";
/** Pilgrims keep their badge after the trip: it only ends through revocation. */
const BADGE_EXPIRY = "9999-12-31T23:59:59.000Z";
async function privateKey() {
  const pem = process.env.UMRAH_BADGE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (pem) return createPrivateKey(pem);
  const db = await getDb();
  const keys = db.collection<{ _id: string; pem: string }>("umrah_badge_signing");
  const current = await keys.findOne({ _id: "es256-v1" });
  if (current) return createPrivateKey(current.pem);
  const generated = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  try {
    const key = await keys.findOneAndUpdate(
      { _id: "es256-v1" }, { $setOnInsert: { pem: generated } },
      { upsert: true, returnDocument: "after" },
    );
    if (key) return createPrivateKey(key.pem);
  } catch (error) {
    if (typeof error !== "object" || !error || !("code" in error) || error.code !== 11000) throw error;
    const winner = await keys.findOne({ _id: "es256-v1" });
    if (winner) return createPrivateKey(winner.pem);
  }
  throw new PortalError("Clé de signature indisponible.", 503);
}

export async function badgePublicKey() {
  return createPublicKey(await privateKey()).export({ format: "jwk" });
}

async function records() {
  return (await getDb()).collection<Badge & {
    _id: string; tenantId: string; departureId: string; dossierId: string; revoked?: boolean;
  }>("umrah_badges");
}

export async function getBadge(user: AuthUser, pilgrimId: string, reissue = false) {
  const roles = accountRoles(user);
  const isPilgrim = roles.has("pilgrim") && !roles.has("admin") && !roles.has("guide");
  const ctx = await portalContext(user, isPilgrim ? "pilgrim" : user.role);
  const pilgrim = await getUserById(pilgrimId);
  const assignment = await findAssignment(pilgrimId, user.tenantId, "pilgrim");
  const departure = ctx.visibleDepartures.find(row => row.id === assignment?.departureId);
  if (!assignment || !departure || !pilgrim || pilgrim.tenantId !== user.tenantId ||
      !accountRoles(pilgrim).has("pilgrim") || (accountRoles(user).has("pilgrim") && user.id !== pilgrimId))
    throw new PortalError("Badge introuvable.", 404);
  const dossier = (await listDossiers(user.tenantId)).find(row => row.id === assignment.targetId);
  if (!dossier || !["confirmed", "travelling", "completed"].includes(dossier.status) ||
      departure.status === "cancelled")
    throw new PortalError("Le dossier doit être confirmé pour obtenir le badge.", 409);
  const expires = Math.floor(Date.parse(BADGE_EXPIRY) / 1000);
  const collection = await records();
  const filter = { _id: pilgrimId, tenantId: user.tenantId };
  const current = await collection.findOne(filter);
  if (current?.revoked && !reissue) throw new PortalError("Ce badge a été révoqué.", 409);
  if (current && !reissue && current.departureId === departure.id &&
      current.dossierId === assignment.targetId && current.reference === departure.reference && current.returnDate === departure.returnDate && Date.parse(current.expiresAt) > Date.now()) {
    const badge = { ...current, name: pilgrim.name, makkahHotel: departure.makkahHotel, madinahHotel: departure.madinahHotel, departureDate: departure.departureDate, emergencyContact: assignment.emergencyContact };
    return projectBadge(badge);
  }
  const badgeId = randomUUID();
  const token = await new SignJWT({ badgeId, dossierId: assignment.targetId, groupCode: departure.reference, departureId: departure.id, tenantId: user.tenantId })
    .setProtectedHeader({ alg: "ES256" }).setIssuer(issuer).setIssuedAt().setExpirationTime(expires).sign(await privateKey());
  const badge = {
    _id: pilgrimId, tenantId: user.tenantId, departureId: departure.id, dossierId: assignment.targetId,
    id: badgeId, token, name: pilgrim.name, reference: departure.reference, departureDate: departure.departureDate,
    returnDate: departure.returnDate, makkahHotel: departure.makkahHotel, madinahHotel: departure.madinahHotel,
    emergencyContact: assignment.emergencyContact, issuedAt: new Date().toISOString(), expiresAt: new Date(expires * 1000).toISOString(),
  };
  if (current) {
    const replaced = await collection.replaceOne({ ...filter, id: current.id }, badge);
    if (!replaced.matchedCount) throw new PortalError("Le badge a changé. Réessayez.", 409);
  } else {
    try { await collection.insertOne(badge); }
    catch (error) {
      if (typeof error !== "object" || !error || !("code" in error) || error.code !== 11000) throw error;
      return getBadge(user, pilgrimId, reissue);
    }
  }
  return projectBadge(badge);
}

function projectBadge(record: Badge) {
  const { id, name, reference, departureDate, returnDate, makkahHotel, madinahHotel, emergencyContact, token, issuedAt, expiresAt } = record;
  return { id, name, reference, departureDate, returnDate, makkahHotel, madinahHotel, emergencyContact, token, issuedAt, expiresAt };
}

export async function revokeBadge(user: AuthUser, pilgrimId: string) {
  await (await records()).updateOne({ _id: pilgrimId, tenantId: user.tenantId }, { $set: { revoked: true } });
}

export async function verifyBadge(user: AuthUser, token: string) {
  const { payload } = await jwtVerify(token, createPublicKey(await privateKey()), { algorithms: ["ES256"], issuer }).catch(() => {
    throw new PortalError("Signature invalide ou badge expiré.");
  });
  const roles = accountRoles(user);
  const isPilgrim = roles.has("pilgrim") && !roles.has("admin") && !roles.has("guide");
  const ctx = await portalContext(user, isPilgrim ? "pilgrim" : user.role);
  if (payload.tenantId !== user.tenantId || !ctx.visibleDepartures.some(row => row.id === payload.departureId && row.status !== "cancelled"))
    throw new PortalError("Badge hors de vos départs.", 403);
  const badge = await (await records()).findOne({ tenantId: user.tenantId, id: String(payload.badgeId), revoked: { $ne: true } });
  if (!badge) throw new PortalError("Badge révoqué ou remplacé.", 409);
  const assignment = await findAssignment(badge._id, user.tenantId, "pilgrim");
  const account = await getUserById(badge._id);
  const dossier = (await listDossiers(user.tenantId)).find(row => row.id === badge.dossierId);
  if (!account || !accountRoles(account).has("pilgrim") || assignment?.departureId !== badge.departureId || assignment?.targetId !== badge.dossierId ||
      !dossier || !["confirmed", "travelling", "completed"].includes(dossier.status))
    throw new PortalError("Le dossier associé n’est plus actif.", 409);
  return { valid: true, name: badge.name, reference: badge.reference };
}
