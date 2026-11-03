import type { Hotel } from "./types";

/** Normalised Open-Meteo forecast returned by `/api/hotels/weather`. */
export interface HotelWeatherDay {
  date: string;
  min: number;
  max: number;
  precipitation: number;
  precipitationProbability: number | null;
  weatherCode: number;
}

export interface HotelWeather {
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  current: {
    time: string;
    temperature: number;
    apparentTemperature: number;
    precipitation: number;
    windSpeed: number;
    weatherCode: number;
  };
  daily: HotelWeatherDay[];
}

/** WMO weather interpretation codes, as documented by Open-Meteo. */
export function weatherLabel(code: number): { label: string; emoji: string } {
  if (code === 0) return { label: "Ciel dégagé", emoji: "☀️" };
  if (code <= 2) return { label: "Éclaircies", emoji: "🌤️" };
  if (code === 3) return { label: "Couvert", emoji: "☁️" };
  if (code === 45 || code === 48) return { label: "Brouillard", emoji: "🌫️" };
  if (code >= 51 && code <= 57) return { label: "Bruine", emoji: "🌦️" };
  if (code >= 61 && code <= 67) return { label: "Pluie", emoji: "🌧️" };
  if (code >= 71 && code <= 77) return { label: "Neige", emoji: "❄️" };
  if (code >= 80 && code <= 82) return { label: "Averses", emoji: "🌦️" };
  if (code >= 85 && code <= 86) return { label: "Averses de neige", emoji: "🌨️" };
  if (code >= 95) return { label: "Orage", emoji: "⛈️" };
  return { label: "Conditions variables", emoji: "🌡️" };
}

const BEACH_WORDS = ["plage", "bord de mer", "pieds dans", "lagon", "beach", "vue mer"];

export function isBeachHotel(hotel: Hotel): boolean {
  const text = [hotel.description, ...hotel.amenities].join(" ").toLowerCase();
  return BEACH_WORDS.some((word) => text.includes(word));
}

export interface WeatherSignal {
  /** Bounded price impact, 0.03 = +3 %. */
  impact: number;
  label: string;
  favorableDays: number;
  unfavorableDays: number;
  beach: boolean;
}

/** Upper and lower bounds of the weather effect on the advised price. */
const MAX_UPLIFT = 0.03;
const MAX_DISCOUNT = 0.02;

/**
 * Secondary demand signal from the next three days. Beach hotels react more to
 * sunshine than city hotels; poor weather never cuts the advised price by more
 * than 2 %, and favourable weather on an empty hotel only nudges it.
 */
export function weatherDemandSignal(hotel: Hotel, weather: HotelWeather | null, occupancy: number): WeatherSignal | null {
  const days = weather?.daily.slice(0, 3) ?? [];
  if (!days.length) return null;
  const beach = isBeachHotel(hotel);
  const favorableDays = days.filter(
    (day) => day.weatherCode <= 2 && day.precipitation < 1 && day.max >= 22 && day.max <= 34,
  ).length;
  const unfavorableDays = days.filter(
    (day) => day.precipitation >= 5 || day.weatherCode >= 61 || day.max >= 40,
  ).length;
  const score = (favorableDays - unfavorableDays) / days.length;
  const weight = (beach ? MAX_UPLIFT : 0.01) * (score > 0 && occupancy < 0.5 ? 0.5 : 1);
  const impact = Math.max(-MAX_DISCOUNT, Math.min(MAX_UPLIFT, score * weight));
  const label =
    score > 0
      ? `Météo favorable (${favorableDays}/${days.length} j beaux${beach ? ", hôtel balnéaire" : ""})`
      : score < 0
        ? `Météo défavorable (${unfavorableDays}/${days.length} j)`
        : "Météo neutre sur 3 jours";
  return { impact: Math.round(impact * 1000) / 1000, label, favorableDays, unfavorableDays, beach };
}
