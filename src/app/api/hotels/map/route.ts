import { z } from "zod";
import { mapTile } from "@/lib/hotel-geo";
import { requireRole } from "@/lib/server/auth/guards";
import { WORKSPACE_ROLES } from "@/lib/access";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { jsonResponse } from "@/lib/server/http";

const TILE_URL = "https://tile.openstreetmap.org";
const TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 7 * 24 * 3600_000;
const CACHE_MAX = 200;
const MAX_BYTES = 500_000;

const decimal = z.string().regex(/^-?\d{1,3}(\.\d{1,8})?$/).transform(Number);
const querySchema = z.object({
  lat: decimal.pipe(z.number().min(-90).max(90)),
  lon: decimal.pipe(z.number().min(-180).max(180)),
});

interface MapSnapshot {
  image: string;
  markerX: number;
  markerY: number;
  attribution: string;
}

const cache = new Map<string, { at: number; snapshot: MapSnapshot }>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/**
 * One OpenStreetMap tile for a hotel, returned as a data URL so the browser
 * can keep it and show the same picture with no connection.
 */
export async function GET(request: Request) {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    lat: url.searchParams.get("lat") ?? undefined,
    lon: url.searchParams.get("lon") ?? undefined,
  });
  if (!parsed.success) return jsonResponse({ error: "Coordonnées GPS invalides." }, { status: 400 });

  const tile = mapTile(parsed.data.lat, parsed.data.lon);
  if (!tile) return jsonResponse({ error: "Coordonnées GPS invalides." }, { status: 400 });
  const key = `${tile.zoom}/${tile.x}/${tile.y}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return jsonResponse(hit.snapshot);

  const limit = checkRateLimit(`map:${clientKey(request)}`, 30, 600_000);
  if (!limit.ok) {
    return jsonResponse(
      { error: "Trop de demandes de carte. Réessayez plus tard." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let response: Response;
  try {
    response = await fetch(`${TILE_URL}/${key}.png`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
      headers: {
        "User-Agent": "VoyaPro/0.1 (hotel map snapshot)",
        Accept: "image/png",
      },
    });
  } catch (error) {
    const timeout = error instanceof DOMException && error.name === "TimeoutError";
    return jsonResponse({ error: "Carte temporairement indisponible." }, { status: timeout ? 504 : 502 });
  }
  if (!response.ok) return jsonResponse({ error: "Carte temporairement indisponible." }, { status: 502 });

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 8 || bytes.length > MAX_BYTES || bytes[0] !== 0x89 || bytes[1] !== 0x50) {
    return jsonResponse({ error: "Carte temporairement indisponible." }, { status: 502 });
  }

  const snapshot: MapSnapshot = {
    image: `data:image/png;base64,${bytes.toString("base64")}`,
    markerX: Math.round(tile.markerX * 10) / 10,
    markerY: Math.round(tile.markerY * 10) / 10,
    attribution: "© OpenStreetMap contributors",
  };
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), snapshot });
  return jsonResponse(snapshot);
}
