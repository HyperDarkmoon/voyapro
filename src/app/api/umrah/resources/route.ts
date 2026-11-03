import { z } from "zod";
import { UMRAH_CITIES, UMRAH_CITY_IDS } from "@/lib/umrah";
import type { UmrahResources } from "@/lib/umrah-guide";
import { jsonResponse } from "@/lib/server/http";

let cached: UmrahResources | null = null;
const weatherSchema = z.object({
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
  }),
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
  }),
});
const verseSchema = z.object({
  data: z.array(
    z.object({
      text: z.string(),
      edition: z.object({ identifier: z.string() }),
    }),
  ),
});
async function upstream(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Source indisponible");
  return response.json();
}

export async function GET() {
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < 3600000)
    return jsonResponse(cached);
  const weather = await Promise.allSettled(
    UMRAH_CITY_IDS.map(async (id) => {
      const city = UMRAH_CITIES[id];
      const data = weatherSchema.parse(
        await upstream(
          `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lng}&current=temperature_2m,apparent_temperature&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FRiyadh&forecast_days=3`,
        ),
      );
      return {
        city: city.label,
        time: data.current.time,
        temperature: data.current.temperature_2m,
        apparent: data.current.apparent_temperature,
        days: data.daily.time.map((date, i) => ({
          date,
          max: data.daily.temperature_2m_max[i],
          min: data.daily.temperature_2m_min[i],
        })),
      };
    }),
  );
  let verse: UmrahResources["verse"] = null;
  try {
    const data = verseSchema.parse(
      await upstream(
        "https://api.alquran.cloud/v1/ayah/2:201/editions/quran-uthmani,fr.hamidullah,en.sahih",
      ),
    );
    const arabic = data.data.find(
      (row) => row.edition.identifier === "quran-uthmani",
    )?.text;
    const french = data.data.find(
      (row) => row.edition.identifier === "fr.hamidullah",
    )?.text;
    if (arabic && french)
      verse = {
        english: data.data.find((row) => row.edition.identifier === "en.sahih")
          ?.text,
        arabic,
        french,
        reference: "Coran · Al-Baqara 2:201 · traduction M. Hamidullah",
      };
  } catch {
    /* Partial success is useful; the client retains previously fetched readings. */
  }
  const payload: UmrahResources = {
    fetchedAt: new Date().toISOString(),
    weather: weather.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    ),
    verse,
    unavailable: [
      ...weather.flatMap((result, i) =>
        result.status === "rejected"
          ? [UMRAH_CITIES[UMRAH_CITY_IDS[i]].label]
          : [],
      ),
      ...(!verse ? ["Lecture"] : []),
    ],
  };
  if (payload.weather.length || verse) cached = payload;
  return jsonResponse(payload);
}
