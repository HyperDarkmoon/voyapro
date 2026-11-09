import type { AuthRole, AuthUser, LoginInput, RegisterInput } from "./auth";
import type { HotelGeocodeResult } from "./hotel-geo";
import type { Database } from "./types";
import type { UmrahTimesPayload } from "./umrah";
import type { PublicHolidayYear } from "./holidays";
import type { HotelWeather } from "./weather";

export interface BackendFeatures {
  payments: { provider: "stripe"; enabled: boolean };
  ai: { provider: "gemini"; enabled: boolean };
}

export interface BackendHealth {
  status: "ok";
  database: "connected";
  db: string;
  authenticated: boolean;
  /** Only present for a signed-in caller. */
  collections?: Record<string, number>;
  features?: BackendFeatures;
  time: string;
}

interface SyncResult {
  ok: true;
  counts: Record<string, number>;
  syncedAt: string;
}

interface BootstrapResult {
  database: Database;
  meta: {
    source: string;
    db: string;
    counts: Record<string, number>;
    autoSeed: boolean;
    fetchedAt: string;
  };
}

/** Backend error carrying the HTTP status so callers can branch on it. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");

  const response = await fetch(path, {
    signal: AbortSignal.timeout(15000),
    ...init,
    cache: "no-store",
    headers,
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;

  if (!response.ok) {
    throw new ApiError(
      payload?.error ?? `Le backend a répondu ${response.status}.`,
      response.status,
    );
  }
  if (!payload) {
    throw new Error("Réponse backend vide.");
  }
  return payload;
}

export function fetchBackendHealth(): Promise<BackendHealth> {
  return request<BackendHealth>("/api/health");
}

export async function pullDatabase(): Promise<Database> {
  const result = await request<BootstrapResult>("/api/bootstrap");
  return result.database;
}

export function pushDatabase(database: Database): Promise<SyncResult> {
  return request<SyncResult>("/api/sync", {
    method: "PUT",
    body: JSON.stringify({ database }),
  });
}

/* ------------------------------------------------------------------ */
/* Stripe Checkout                                                     */
/* ------------------------------------------------------------------ */

export interface StripeCheckoutSession {
  sessionId: string;
  /** Hosted Stripe Checkout URL the browser must be sent to. */
  url: string | null;
  /** TND workspace amount; Stripe's configured currency is unchanged for demos. */
  amount: number;
  currency: string;
}

export interface StripeCheckoutStatus extends StripeCheckoutSession {
  /** Stripe session status: `open`, `complete` or `expired`. */
  status: string;
  /** Stripe payment status: `paid`, `unpaid` or `no_payment_required`. */
  paymentStatus: string;
  bookingId: string | null;
}

/**
 * Opens a hosted Checkout Session for a booking.
 *
 * The amount is optional: Stripe charges the server-side remaining balance when
 * it is omitted. Throws `ApiError` with `404` when the booking is unknown to the
 * server (a local-only booking must be synced first) and `503` when Stripe is
 * not configured.
 */
export async function createStripeCheckout(
  bookingId: string,
  amount?: number,
): Promise<StripeCheckoutSession> {
  const result = await request<{ ok: true } & StripeCheckoutSession>(
    "/api/payments/checkout",
    {
      method: "POST",
      body: JSON.stringify({
        bookingId,
        ...(amount === undefined ? {} : { amount }),
      }),
    },
  );
  return {
    sessionId: result.sessionId,
    url: result.url,
    amount: result.amount,
    currency: result.currency,
  };
}

/** Reads a Checkout Session back from Stripe (used on the return URL). */
export function fetchStripeCheckout(
  sessionId: string,
): Promise<StripeCheckoutStatus> {
  return request<StripeCheckoutStatus>(
    `/api/payments/checkout?sessionId=${encodeURIComponent(sessionId)}`,
  );
}

export interface CopilotAnswer {
  text: string;
  bullets: string[];
  chips: string[];
}

interface CopilotResponse {
  source: "gemini";
  model: string;
  answer: CopilotAnswer;
}

/** Server-side copilot. Throws when Gemini is unavailable; callers fall back locally. */
export async function askCopilot(
  question: string,
  database?: Database,
  language: "fr" | "en" = "fr",
): Promise<CopilotAnswer> {
  const result = await request<CopilotResponse>("/api/ai/ask", {
    method: "POST",
    body: JSON.stringify({ question, database, language }),
    signal: AbortSignal.timeout(30_000),
  });
  return result.answer;
}

export async function registerAccount(input: RegisterInput): Promise<AuthUser> {
  const result = await request<{ user: AuthUser }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.user;
}

export async function loginAccount(input: LoginInput): Promise<AuthUser> {
  const result = await request<{ user: AuthUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.user;
}

export async function logoutAccount(): Promise<void> {
  await request<{ ok: true }>("/api/auth/logout", { method: "POST" });
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const result = await request<{ user: AuthUser | null }>("/api/auth/me");
  return result.user;
}

/** Prayer times for Makkah and Madinah, served by the cached Umrah proxy. */
export function fetchUmrahTimes(): Promise<UmrahTimesPayload> {
  return request<UmrahTimesPayload>("/api/umrah/times");
}


type AssignableRole = Exclude<AuthRole, "admin">;

export function fetchWorkspaceAccounts() {
  return request<{ users: AuthUser[] }>("/api/admin/accounts");
}

export function createWorkspaceAccount(input: RegisterInput & { role: AssignableRole }) {
  return request<{ user: AuthUser }>("/api/admin/accounts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWorkspaceRole(userId: string, role: AssignableRole) {
  return request<{ user: AuthUser }>("/api/admin/accounts", {
    method: "PATCH",
    body: JSON.stringify({ userId, role }),
  });
}

/** Nominatim lookup through the server proxy. Throws `ApiError` (404 when not found). */
export function geocodeHotelAddress(input: {
  address: string;
  city: string;
  country: string;
}): Promise<HotelGeocodeResult> {
  return request<HotelGeocodeResult>("/api/hotels/geocode", {
    method: "POST",
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(12_000),
  });
}

export interface HotelMapSnapshot {
  image: string;
  markerX: number;
  markerY: number;
  attribution: string;
}

/** One map tile, kept by the browser so the hotel stays visible offline. */
export function fetchHotelMap(latitude: number, longitude: number): Promise<HotelMapSnapshot> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(4),
    lon: longitude.toFixed(4),
  });
  return request<HotelMapSnapshot>(`/api/hotels/map?${params.toString()}`, {
    signal: AbortSignal.timeout(8_000),
  });
}

/** Public holidays for one country and year. Throws `ApiError` when the service is down. */
export function fetchHotelHolidays(countryCode: string, year: number): Promise<PublicHolidayYear> {
  const params = new URLSearchParams({ country: countryCode, year: String(year) });
  return request<PublicHolidayYear>(`/api/hotels/holidays?${params.toString()}`, {
    signal: AbortSignal.timeout(8_000),
  });
}

export function fetchHotelWeather(latitude: number, longitude: number): Promise<HotelWeather> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(4),
    lon: longitude.toFixed(4),
  });
  return request<HotelWeather>(`/api/hotels/weather?${params.toString()}`, {
    signal: AbortSignal.timeout(8_000),
  });
}
