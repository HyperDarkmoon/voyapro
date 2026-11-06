import { NextResponse } from "next/server";
import { jsonResponse } from "@/lib/server/http";
import {
  UMRAH_CITIES,
  UMRAH_CITY_IDS,
  cleanTime,
  hijriLabel,
  type CityTimes,
  type PrayerTimings,
  type UmrahCityId,
  type UmrahTimesPayload,
} from "@/lib/umrah";

export const dynamic = "force-dynamic";

/**
 * Prayer times for Makkah and Madinah, proxied from Aladhan (no key required).
 * Cached in memory for an hour: the call is public, non-personal data and the
 * answers only change once a day. The client keeps its own copy so the screen
 * still works offline.
 */

const CACHE_TTL_MS = 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 8_000;
const ALADHAN = "https://api.aladhan.com/v1/timingsByCity";

let cache: { expiresAt: number; payload: UmrahTimesPayload } | null = null;

function readTimings(raw: unknown): PrayerTimings | null {
  if (!raw || typeof raw !== "object") return null;
  const timings = raw as Record<string, unknown>;
  const picked: PrayerTimings = {
    fajr: cleanTime(timings.Fajr),
    sunrise: cleanTime(timings.Sunrise),
    dhuhr: cleanTime(timings.Dhuhr),
    asr: cleanTime(timings.Asr),
    maghrib: cleanTime(timings.Maghrib),
    isha: cleanTime(timings.Isha),
  };
  return picked.fajr === "—" && picked.dhuhr === "—" ? null : picked;
}

async function fetchCity(id: UmrahCityId): Promise<CityTimes> {
  const city = UMRAH_CITIES[id];
  const url = new URL(ALADHAN);
  url.searchParams.set("city", city.apiCity);
  url.searchParams.set("country", "Saudi Arabia");
  // 4 = Umm al-Qura, the calendar used in Saudi Arabia.
  url.searchParams.set("method", "4");

  const response = await fetch(url, {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Aladhan a répondu ${response.status}`);
  }

  const body = (await response.json()) as {
    code?: number;
    data?: {
      timings?: unknown;
      date?: {
        hijri?: { day?: string; month?: { number?: number }; year?: string };
        gregorian?: { date?: string };
      };
      meta?: { timezone?: string };
    };
  };

  const timings = readTimings(body?.data?.timings);
  const hijri = body?.data?.date?.hijri;
  const day = Number(hijri?.day);
  const month = Number(hijri?.month?.number);
  const year = Number(hijri?.year);

  if (!timings || !Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    throw new Error("Réponse Aladhan incomplète.");
  }

  return {
    id,
    label: city.label,
    timezone: body?.data?.meta?.timezone ?? city.timezone,
    hijri: { day, month, year, label: hijriLabel(day, month, year) },
    timings,
  };
}

export async function GET(): Promise<NextResponse> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) {
    return jsonResponse(cache.payload);
  }

  try {
    const results = await Promise.all(UMRAH_CITY_IDS.map((id) => fetchCity(id)));
    const cities = Object.fromEntries(results.map((city) => [city.id, city])) as Record<
      UmrahCityId,
      CityTimes
    >;

    const payload: UmrahTimesPayload = {
      source: "aladhan",
      fetchedAt: new Date(now).toISOString(),
      cities,
    };

    cache = { expiresAt: now + CACHE_TTL_MS, payload };
    return jsonResponse(payload);
  } catch (error) {
    console.error("[api/umrah/times]", error);
    return jsonResponse(
      { error: "Les horaires de prière sont momentanément indisponibles." },
      { status: 502 },
    );
  }
}
