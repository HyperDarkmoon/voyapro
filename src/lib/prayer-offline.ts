import {
  UMRAH_CITIES,
  hijriToday,
  type CityTimes,
  type UmrahCityId,
} from "./umrah";

const rad = Math.PI / 180;
const sin = (x: number) => Math.sin(x * rad);
const cos = (x: number) => Math.cos(x * rad);

/** Approximate solar calculation for Saudi coordinates (UTC+3).
 * Fajr 18.5°, Isha 90 min / Ramadan 120 min; standard Asr shadow factor 1.
 * These are labelled estimates, never presented as official mosque times. */
export function offlineCityTimes(id: UmrahCityId, date: Date): CityTimes {
  const city = UMRAH_CITIES[id];
  const dateString = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [year, month, day] = dateString.split("-").map(Number);
  const n = Math.floor(
    (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86400000,
  );
  const gamma = ((2 * Math.PI) / 365) * (n - 1);
  const eq =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    (0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma)) /
    rad;
  const noon = 720 - 4 * city.lng - eq + 180;
  const angleMinutes = (altitude: number) =>
    (Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          (sin(altitude) - sin(city.lat) * sin(decl)) /
            (cos(city.lat) * cos(decl)),
        ),
      ),
    ) /
      rad) *
    4;
  const asrAltitude =
    Math.atan(1 / (1 + Math.tan(Math.abs(city.lat - decl) * rad))) / rad;
  const sunset = noon + angleMinutes(-0.833);
  const hijriMonth = Number(
    new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      month: "numeric",
      timeZone: "Asia/Riyadh",
    }).format(date),
  );
  const time = (minutes: number) => {
    const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  return {
    id,
    label: city.label,
    timezone: city.timezone,
    hijri: {
      day: 0,
      month: hijriMonth,
      year: 0,
      label: hijriToday(date) ?? "Calendrier local",
    },
    timings: {
      fajr: time(noon - angleMinutes(-18.5)),
      sunrise: time(noon - angleMinutes(-0.833)),
      dhuhr: time(noon),
      asr: time(noon + angleMinutes(asrAltitude)),
      maghrib: time(sunset),
      isha: time(sunset + (hijriMonth === 9 ? 120 : 90)),
    },
  };
}
