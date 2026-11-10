import "server-only";

import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { AuthRole, AuthUser } from "@/lib/auth";
import { getDb } from "../mongo";
import { DEFAULT_TENANT_ID } from "../tenant";

export interface UserDocument {
  _id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatar?: number | string;
  role: AuthRole;
  roles?: AuthRole[];
  tenantId: string;
  createdAt: string;
}

const DEFAULT_ADMIN_EMAIL = "admin@admin.com";
const DEFAULT_ADMIN_PASSWORD = "admin";
const DEFAULT_ADMIN_NAME = "Admin VoyaPro";

export function defaultAdminEmail(): string {
  return normalizeEmail(process.env.DEFAULT_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL);
}

function defaultAdminPassword(): string {
  return process.env.DEFAULT_ADMIN_PASSWORD ?? DEFAULT_ADMIN_PASSWORD;
}

function defaultAdminName(): string {
  return process.env.DEFAULT_ADMIN_NAME?.trim() || DEFAULT_ADMIN_NAME;
}

function defaultAdminEnabled(): boolean {
  return process.env.DEFAULT_ADMIN_ENABLED?.trim().toLowerCase() !== "false";
}

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

const SCRYPT_PARAMS: ScryptParams = { N: 16_384, r: 8, p: 1 };
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024;

let indexPromise: Promise<void> | undefined;

export async function ensureUserIndexes(): Promise<void> {
  if (!indexPromise) {
    indexPromise = (async () => {
      const db = await getDb();
      const users = db.collection<UserDocument & { tenantId?: string }>("users");
      await users.updateMany(
        { tenantId: { $exists: false } },
        { $set: { tenantId: DEFAULT_TENANT_ID } },
      );
      await users.createIndex({ email: 1 }, { unique: true, name: "uniq_user_email" });

      // Seed the default administrator only on a fresh deployment so an existing
      // installation can never receive a well-known password.
      if (!defaultAdminEnabled()) return;

      const total = await users.countDocuments();
      if (total > 0) return;

      const email = defaultAdminEmail();
      const document: UserDocument = {
        _id: `u_${randomUUID()}`,
        name: defaultAdminName(),
        email,
        passwordHash: await hashPassword(defaultAdminPassword()),
        role: "admin",
        tenantId: DEFAULT_TENANT_ID,
        createdAt: new Date().toISOString(),
      };

      try {
        await users.insertOne(document);
        const demoPassword = process.env.DEMO_PORTAL_PASSWORD;
        if (process.env.DEMO_PORTAL_ACCOUNTS === "true" && demoPassword && demoPassword.length >= 8) {
          const demos = [
            { role: "guide", name: "Accompagnateur démo", email: "guide@example.test" },
            { role: "client", name: "Client démo", email: "client@example.test" },
            { role: "pilgrim", name: "Pèlerin démo", email: "pilgrim@example.test" },
          ] as const;
          await users.insertMany(await Promise.all(demos.map(async demo => ({
            ...demo,
            _id: `u_${randomUUID()}`,
            passwordHash: await hashPassword(demoPassword),
            tenantId: DEFAULT_TENANT_ID,
            createdAt: document.createdAt,
          }))));
        }
        console.warn(
          `[auth] Default admin created: ${email}. Change DEFAULT_ADMIN_PASSWORD in production.`,
        );
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    })().catch((error: unknown) => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function deriveKey(password: string, salt: Buffer, keyLength: number, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { ...params, maxmem: SCRYPT_MAX_MEMORY },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS);
  return [
    "scrypt",
    SCRYPT_PARAMS.N,
    SCRYPT_PARAMS.r,
    SCRYPT_PARAMS.p,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, nRaw, rRaw, pRaw, saltRaw, hashRaw] = stored.split("$");
  if (scheme !== "scrypt" || !saltRaw || !hashRaw) return false;

  const N = Number.parseInt(nRaw, 10);
  const r = Number.parseInt(rRaw, 10);
  const p = Number.parseInt(pRaw, 10);
  if (
    !Number.isSafeInteger(N) ||
    !Number.isSafeInteger(r) ||
    !Number.isSafeInteger(p) ||
    N < 1_024 ||
    N > 1_048_576 ||
    r < 1 ||
    r > 32 ||
    p < 1 ||
    p > 16
  ) {
    return false;
  }

  const salt = Buffer.from(saltRaw, "base64url");
  const expected = Buffer.from(hashRaw, "base64url");
  if (salt.length === 0 || expected.length === 0) return false;

  try {
    const actual = await deriveKey(password, salt, expected.length, { N, r, p });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function updateUserAvatar(
  userId: string,
  tenantId: string,
  image: string | null,
): Promise<AuthUser | null> {
  await ensureUserIndexes();
  const db = await getDb();
  const users = db.collection<UserDocument>("users");
  const update = (image ? { $set: { avatar: image } } : { $unset: { avatar: 1 } }) as unknown as Parameters<typeof users.findOneAndUpdate>[1];
  const result = await users.findOneAndUpdate(
    { _id: userId, tenantId },
    update,
    { returnDocument: "after" },
  );
  return result ? toPublicUser(result) : null;
}

function toPublicUser(user: UserDocument): AuthUser {
  return {
    id: user._id,
    name: user.name,
    avatar:
      typeof user.avatar === "string"
        ? (user.avatar.startsWith("data:image/") && user.avatar.length <= 500000
            ? user.avatar
            : undefined)
        : user.avatar && [1, 2, 3, 4].includes(user.avatar)
          ? user.avatar
          : undefined,
    email: user.email,
    role: user.role,
    roles: Array.from(new Set([user.role, ...(user.roles ?? [])])),
    tenantId: user.tenantId ?? DEFAULT_TENANT_ID,
    createdAt: user.createdAt,
  };
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

export type CreateUserResult =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: "email_taken" };

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
}, assignment?: { role: Exclude<AuthRole, "admin">; tenantId: string }): Promise<CreateUserResult> {
  await ensureUserIndexes();
  const db = await getDb();
  const users = db.collection<UserDocument>("users");

  const role: AuthRole = assignment?.role ?? "client";
  const document: UserDocument = {
    _id: `u_${randomUUID()}`,
    name: input.name.trim(),
    email: normalizeEmail(input.email),
    passwordHash: await hashPassword(input.password),
    role,
    tenantId: assignment?.tenantId ?? DEFAULT_TENANT_ID,
    createdAt: new Date().toISOString(),
  };

  try {
    await users.insertOne(document);
    return { ok: true, user: toPublicUser(document) };
  } catch (error) {
    if (isDuplicateKey(error)) return { ok: false, reason: "email_taken" };
    throw error;
  }
}

export async function findUserForLogin(email: string): Promise<UserDocument | null> {
  await ensureUserIndexes();
  const db = await getDb();
  return db.collection<UserDocument>("users").findOne({ email: normalizeEmail(email) });
}

export async function getUserById(id: string): Promise<AuthUser | null> {
  await ensureUserIndexes();
  const db = await getDb();
  const user = await db.collection<UserDocument>("users").findOne({ _id: id });
  return user ? toPublicUser(user) : null;
}

export { toPublicUser };

export async function listWorkspaceUsers(tenantId: string): Promise<AuthUser[]> {
  const db = await getDb();
  const users = await db.collection<UserDocument>("users").find({ tenantId }).sort({ name: 1 }).toArray();
  return users.map(toPublicUser);
}

export async function assignWorkspaceRole(tenantId: string, userId: string, role: Exclude<AuthRole, "admin">) {
  const db = await getDb();
  const updated = await db.collection<UserDocument>("users").findOneAndUpdate(
    { _id: userId, tenantId, role: { $ne: "admin" } },
    { $set: { role } },
    { returnDocument: "after" },
  );
  return updated ? toPublicUser(updated) : null;
}
