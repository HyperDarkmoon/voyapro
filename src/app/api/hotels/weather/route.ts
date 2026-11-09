import { z } from "zod";
import { requireRole } from "@/lib/server/auth/guards";
import { WORKSPACE_ROLES } from "@/lib/access";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { jsonResponse } from "@/lib/server/http";
import type { HotelWeather } from "@/lib/weather";

const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_MAX = 300;

const decimal = z.string().regex(/^-?\d{1,3}(\.\d{1,8})?$/).transform(Number);
const querySchema = z.object({
  lat: decimal.pipe(z.number().min(-90).max(90)),
  lon: decimal.pipe(z.number().min(-180).max(180)),
});

const openMeteoSchema = z.object({
  timezone: z.string(),
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    precipitation: z.number(),
    wind_speed_10m: z.number(),
    weather_code: z.number(),
  }),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    precipitation_sum: z.array(z.number().nullable()),
    precipitation_probability_max: z.array(z.number().nullable()),
  }),
});

const cache = new Map<string, HotelWeather>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Five-day forecast from Open-Meteo (no key), normalised and cached per ~1 km cell. */
export async function GET(request: Request) {
  const auth = await requireRole(WORKSPACE_ROLES);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    lat: url.searchParams.get("lat") ?? undefined,
    lon: url.searchParams.get("lon") ?? undefined,
  });
  if (!parsed.success) return jsonResponse({ error: "Coordonnées GPS invalides." }, { status: 400 });

  const latitude = Math.round(parsed.data.lat * 100) / 100;
  const longitude = Math.round(parsed.data.lon * 100) / 100;
  const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - Date.parse(hit.fetchedAt) < CACHE_TTL_MS) return jsonResponse(hit);

  const limit = checkRateLimit(`weather:${clientKey(request)}`, 60, 600_000);
  if (!limit.ok) {
    return jsonResponse(
      { error: "Trop de demandes météo. Réessayez plus tard." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const params = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    current: "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "5",
  });

  let response: Response;
  try {
    response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const timeout = error instanceof DOMException && error.name === "TimeoutError";
    return jsonResponse(
      { error: "Prévisions météo temporairement indisponibles." },
      { status: timeout ? 504 : 502 },
    );
  }
  const data = openMeteoSchema.safeParse(response.ok ? await response.json().catch(() => null) : null);
  if (!data.success) {
    return jsonResponse({ error: "Prévisions météo temporairement indisponibles." }, { status: 502 });
  }

  const { current, daily } = data.data;
  const payload: HotelWeather = {
    latitude,
    longitude,
    timezone: data.data.timezone,
    fetchedAt: new Date().toISOString(),
    current: {
      time: current.time,
      temperature: current.temperature_2m,
      apparentTemperature: current.apparent_temperature,
      precipitation: current.precipitation,
      windSpeed: current.wind_speed_10m,
      weatherCode: current.weather_code,
    },
    daily: daily.time.map((date, index) => ({
      date,
      min: daily.temperature_2m_min[index] ?? 0,
      max: daily.temperature_2m_max[index] ?? 0,
      precipitation: daily.precipitation_sum[index] ?? 0,
      precipitationProbability: daily.precipitation_probability_max[index] ?? null,
      weatherCode: daily.weather_code[index] ?? 0,
    })),
  };

  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, payload);
  return jsonResponse(payload);
}
