import { addDays, toISODate } from "./format";

/** One public holiday returned by `/api/hotels/holidays`. */
export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
}

export interface PublicHolidayYear {
  countryCode: string;
  year: number;
  fetchedAt: string;
  holidays: PublicHoliday[];
}

export interface HolidaySignal {
  /** Bounded price impact. 0.02 means +2 %. */
  impact: number;
  label: string;
}

const COUNTRY_NAMES: Record<string, string> = {
  tunisie: "TN",
  tunisia: "TN",
  france: "FR",
  maroc: "MA",
  morocco: "MA",
  algerie: "DZ",
  algérie: "DZ",
  algeria: "DZ",
};

/** ISO country of the hotel: the geocoded code, otherwise a known country name. */
export function hotelCountryCode(hotel: { country: string; location?: { countryCode?: string } }): string | null {
  const coded = hotel.location?.countryCode?.trim().toUpperCase();
  if (coded && /^[A-Z]{2}$/.test(coded)) return coded;
  const named = hotel.country.trim().toLowerCase();
  return COUNTRY_NAMES[named] ?? null;
}

/** Years touched by a stay window, so a calendar crossing 1 January stays complete. */
export function holidayYears(from: Date, days: number): number[] {
  const start = from.getFullYear();
  const end = addDays(from, Math.max(0, days - 1)).getFullYear();
  return start === end ? [start] : [start, end];
}

const FRENCH_NAME: Record<string, string> = {
  "New Year's Day": "Nouvel An",
  "Independence Day": "Fête de l’indépendance",
  "Martyrs' Day": "Fête des martyrs",
  "Labour Day": "Fête du travail",
  "Republic Day": "Fête de la République",
  "Women's Day": "Fête de la femme",
  "Evacuation Day": "Fête de l’évacuation",
  "Revolution Day": "Fête de la révolution",
  "Eid al-Fitr": "Aïd el-Fitr",
  "Eid al-Adha": "Aïd el-Adha",
  "Islamic New Year": "Nouvel an hégirien",
  "Prophet's Birthday": "Mawlid",
};

/** French label when the source name is written in Arabic. A Latin local name is kept. */
export function holidayLocalLabel(localName: string, name: string): string {
  if (!/[\u0600-\u06FF]/.test(localName)) return localName;
  return FRENCH_NAME[name] ?? name;
}

const MAX_UPLIFT = 0.02;

/**
 * A public holiday in the next 7 days nudges the advised price by at most 2 %.
 * An empty list means the calendar was loaded and no holiday falls in the window.
 */
export function holidayDemandSignal(holidays: PublicHoliday[] | null, date = new Date()): HolidaySignal | null {
  if (!holidays) return null;
  const today = toISODate(date);
  const until = toISODate(addDays(date, 7));
  const upcoming = holidays
    .filter((holiday) => holiday.date >= today && holiday.date < until)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!upcoming.length) return { impact: 0, label: "Aucun jour férié sur 7 jours" };
  const names = upcoming.map((holiday) => holiday.localName);
  const label =
    names.length === 1
      ? `Jour férié sur 7 jours : ${names[0]}`
      : `${names.length} jours fériés sur 7 jours : ${names[0]}`;
  return { impact: MAX_UPLIFT, label };
}
