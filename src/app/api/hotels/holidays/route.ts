import { z } from "zod";
import { requireRole } from "@/lib/server/auth/guards";
import { WORKSPACE_ROLES } from "@/lib/access";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { jsonResponse } from "@/lib/server/http";
import { holidayLocalLabel, type PublicHolidayYear } from "@/lib/holidays";

const TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 7 * 24 * 3600_000;
const CACHE_MAX = 80;

const querySchema = z.object({
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
  year: z.coerce.number().int().min(2000).max(2100),
});

const nagerSchema = z.array(
  z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    localName: z.string().min(1),
    name: z.string().min(1),
    types: z.array(z.string()).optional(),
  }),
);

const cache = new Map<string, PublicHolidayYear>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Public holidays for one country and year, from Nager.Date (no key). */
export async function GET(request: Request) {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    country: url.searchParams.get("country") ?? undefined,
    year: url.searchParams.get("year") ?? undefined,
  });
  if (!parsed.success) return jsonResponse({ error: "Pays ou année invalide." }, { status: 400 });

  const { country, year } = parsed.data;
  const key = `${country}:${year}`;
  const hit = cache.get(key);
  if (hit && Date.now() - Date.parse(hit.fetchedAt) < CACHE_TTL_MS) return jsonResponse(hit);

  const limit = checkRateLimit(`holidays:${clientKey(request)}`, 30, 600_000);
  if (!limit.ok) {
    return jsonResponse(
      { error: "Trop de demandes de jours fériés. Réessayez plus tard." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let response: Response;
  try {
    response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": "VoyaPro/0.1 (hotel holidays)" },
      cache: "no-store",
    });
  } catch (error) {
    const timeout = error instanceof DOMException && error.name === "TimeoutError";
    return jsonResponse(
      { error: "Jours fériés temporairement indisponibles." },
      { status: timeout ? 504 : 502 },
    );
  }

  if (response.status === 404) return jsonResponse({ error: "Pays non couvert par le calendrier des fériés." }, { status: 404 });
  const data = nagerSchema.safeParse(response.ok ? await response.json().catch(() => null) : null);
  if (!data.success) return jsonResponse({ error: "Jours fériés temporairement indisponibles." }, { status: 502 });

  const payload: PublicHolidayYear = {
    countryCode: country,
    year,
    fetchedAt: new Date().toISOString(),
    holidays: data.data
      .filter((holiday) => !holiday.types?.length || holiday.types.includes("Public"))
      .map((holiday) => ({
        date: holiday.date,
        localName: holidayLocalLabel(holiday.localName, holiday.name),
        name: holiday.name,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };

  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, payload);
  return jsonResponse(payload);
}
