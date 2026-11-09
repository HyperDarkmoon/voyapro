import { z } from "zod";
import type { HotelGeocodeResult } from "@/lib/hotel-geo";
import { requireRole } from "@/lib/server/auth/guards";
import { WORKSPACE_ROLES } from "@/lib/access";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { jsonResponse } from "@/lib/server/http";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const ATTRIBUTION = "© OpenStreetMap contributors (ODbL), géocodage Nominatim";
const TIMEOUT_MS = 6000;
/** Nominatim usage policy: at most one request per second for the whole app. */
const MIN_SPACING_MS = 1100;
const MAX_QUEUE = 5;
const CACHE_TTL_MS = 24 * 3600_000;
const CACHE_MAX = 200;

const inputSchema = z
  .object({
    address: z.string().trim().max(200).default(""),
    city: z.string().trim().min(1, "Renseignez la ville de l’hôtel.").max(100),
    country: z.string().trim().max(100).default(""),
  })
  .strict();

const nominatimSchema = z.array(
  z.object({
    lat: z.string(),
    lon: z.string(),
    display_name: z.string(),
    address: z.object({ country_code: z.string().optional() }).optional(),
  }),
);

const cache = new Map<string, { at: number; result: HotelGeocodeResult | null }>();
let gate: Promise<void> = Promise.resolve();
let lastCallAt = 0;
let queued = 0;

class UpstreamError extends Error {
  constructor(readonly status: 502 | 504) {
    super("Nominatim indisponible");
  }
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

function throttle(): Promise<void> {
  const turn = gate.then(async () => {
    const wait = lastCallAt + MIN_SPACING_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCallAt = Date.now();
  });
  gate = turn.catch(() => undefined);
  return turn;
}

async function search(query: string, approximate: boolean): Promise<HotelGeocodeResult | null> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "1", addressdetails: "1" });
  const email = process.env.NOMINATIM_EMAIL?.trim();
  if (email) params.set("email", email);

  queued += 1;
  try {
    await throttle();
  } finally {
    queued -= 1;
  }

  let response: Response;
  try {
    response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
      headers: {
        "User-Agent": `VoyaPro/0.1 (hotel back-office geocoding${email ? `; ${email}` : ""})`,
        "Accept-Language": "fr",
        Accept: "application/json",
      },
    });
  } catch (error) {
    throw new UpstreamError(error instanceof DOMException && error.name === "TimeoutError" ? 504 : 502);
  }
  if (!response.ok) throw new UpstreamError(502);

  const parsed = nominatimSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new UpstreamError(502);
  const first = parsed.data[0];
  if (!first) return null;
  const latitude = Number(first.lat);
  const longitude = Number(first.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    latitude: Math.round(latitude * 1e6) / 1e6,
    longitude: Math.round(longitude * 1e6) / 1e6,
    displayName: first.display_name,
    countryCode: first.address?.country_code?.toUpperCase() ?? null,
    approximate,
    attribution: ATTRIBUTION,
  };
}

function remember(key: string, result: HotelGeocodeResult | null): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), result });
}

/**
 * Address lookup, triggered by an explicit user action only. The result is a
 * suggestion: the hotel stays usable and editable without coordinates.
 */
export async function POST(request: Request) {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;
  const body: unknown = await request.json().catch(() => null);
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Adresse invalide." }, { status: 400 });
  }
  const { address, city, country } = parsed.data;
  const key = [address, city, country].map((part) => part.toLowerCase()).join("|");

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.result
      ? jsonResponse(hit.result)
      : jsonResponse({ error: "Adresse introuvable. Saisissez les coordonnées manuellement." }, { status: 404 });
  }

  const limit = checkRateLimit(`geocode:${clientKey(request)}`, 10, 600_000);
  if (!limit.ok || queued >= MAX_QUEUE) {
    return jsonResponse(
      { error: "Trop de recherches d’adresse. Réessayez dans quelques instants." },
      { status: 429, headers: { "Retry-After": String(limit.ok ? 2 : limit.retryAfterSeconds) } },
    );
  }

  try {
    const result =
      (address ? await search([address, city, country].filter(Boolean).join(", "), false) : null) ??
      (await search([city, country].filter(Boolean).join(", "), true));
    remember(key, result);
    if (!result) {
      return jsonResponse({ error: "Adresse introuvable. Saisissez les coordonnées manuellement." }, { status: 404 });
    }
    return jsonResponse(result);
  } catch (error) {
    const status = error instanceof UpstreamError ? error.status : 502;
    return jsonResponse(
      {
        error:
          status === 504
            ? "Le service de géocodage ne répond pas. Réessayez ou saisissez les coordonnées."
            : "Service de géocodage indisponible. Saisissez les coordonnées manuellement.",
      },
      { status },
    );
  }
}
