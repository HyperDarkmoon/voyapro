import { getLocale } from "./locale";
/**
 * Umrah preparation: shared types and helpers.
 *
 * Everything here is pure TypeScript (no React, no browser globals at import
 * time) so it can be used by the cached server proxy and by the client screen.
 */

export type UmrahCityId = "makkah" | "madinah";

export interface PrayerTimings {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface CityTimes {
  id: UmrahCityId;
  label: string;
  timezone: string;
  hijri: { day: number; month: number; year: number; label: string };
  timings: PrayerTimings;
}

export interface UmrahTimesPayload {
  source: "aladhan";
  fetchedAt: string;
  cities: Record<UmrahCityId, CityTimes>;
}

export const UMRAH_CITIES: Record<
  UmrahCityId,
  { label: string; apiCity: string; timezone: string; lat: number; lng: number }
> = {
  makkah: {
    label: "La Mecque",
    apiCity: "Makkah",
    timezone: "Asia/Riyadh",
    lat: 21.4225,
    lng: 39.8262,
  },
  madinah: {
    label: "Médine",
    apiCity: "Madinah",
    timezone: "Asia/Riyadh",
    lat: 24.4672,
    lng: 39.6111,
  },
};

export const UMRAH_CITY_IDS: UmrahCityId[] = ["makkah", "madinah"];

/** Aladhan can append a timezone suffix ("05:06 (CET)"), keep only HH:MM. */
export function cleanTime(value: unknown): string {
  const match =
    typeof value === "string" ? value.match(/^(\d{1,2}:\d{2})/) : null;
  return match ? match[1].padStart(5, "0") : "—";
}

export const PRAYERS: {
  key: keyof PrayerTimings;
  label: string;
  note: string;
}[] = [
  { key: "fajr", label: "Fajr", note: "Aube" },
  { key: "dhuhr", label: "Dhuhr", note: "Midi" },
  { key: "asr", label: "Asr", note: "Après-midi" },
  { key: "maghrib", label: "Maghrib", note: "Coucher" },
  { key: "isha", label: "Isha", note: "Nuit" },
];

export const HIJRI_MONTHS = [
  "Mouharram",
  "Safar",
  "Rabi al-awwal",
  "Rabi al-thani",
  "Joumada al-oula",
  "Joumada al-akhira",
  "Rajab",
  "Chaabane",
  "Ramadan",
  "Chawwal",
  "Dhou al-qi'da",
  "Dhou al-hijja",
];

export function hijriLabel(day: number, month: number, year: number): string {
  const name = HIJRI_MONTHS[month - 1] ?? `mois ${month}`;
  return `${day} ${name} ${year}`;
}

/**
 * Hijri date computed on the device (Umm al-Qura calendar). Returns null when
 * the runtime lacks the islamic-umalqura calendar; the API payload covers it.
 */
export function hijriToday(date: Date): string | null {
  try {
    const parts = new Intl.DateTimeFormat(
      `${getLocale()}-u-ca-islamic-umalqura`,
      {
        day: "numeric",
        month: "long",
        year: "numeric",
      },
    ).formatToParts(date);
    const day = parts.find((part) => part.type === "day")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const year = parts.find((part) => part.type === "year")?.value;
    if (!day || !month || !year) return null;
    return `${day} ${month} ${year}`;
  } catch {
    return null;
  }
}

const KAABA = { lat: 21.422487, lng: 39.826206 };

/** Initial great-circle bearing to the Kaaba, in degrees clockwise from north. */
export function qiblaBearing(lat: number, lng: number): number {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 0;
  const toRad = Math.PI / 180;
  const phi1 = lat * toRad;
  const phi2 = KAABA.lat * toRad;
  const deltaLng = (KAABA.lng - lng) * toRad;
  const y = Math.sin(deltaLng) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLng);
  return (Math.atan2(y, x) * (180 / Math.PI) + 360) % 360;
}

export function clockInZone(timeZone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat(getLocale(), {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour =
    Number(parts.find((part) => part.type === "hour")?.value ?? 0) % 24;
  const minute = Number(
    parts.find((part) => part.type === "minute")?.value ?? 0,
  );
  return hour * 60 + minute;
}

export function minutesOf(value: string): number | null {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface NextPrayer {
  key: keyof PrayerTimings;
  label: string;
  at: string;
  tomorrow: boolean;
}

/** First prayer still ahead, in the city's local time. */
export function nextPrayer(
  timings: PrayerTimings,
  minutes: number,
): NextPrayer | null {
  for (const prayer of PRAYERS) {
    const at = timings[prayer.key];
    const value = minutesOf(at);
    if (value !== null && value > minutes) {
      return { key: prayer.key, label: prayer.label, at, tomorrow: false };
    }
  }
  const fajr = timings.fajr;
  return fajr === "—"
    ? null
    : { key: "fajr", label: "Fajr", at: fajr, tomorrow: true };
}

/* ------------------------------------------------------------------ */
/* Offline cache + persisted checklist                                 */
/* ------------------------------------------------------------------ */

export const UMRAH_CACHE_KEY = "voyapro.umrah.times.v1";
export const UMRAH_CACHE_TTL_MS = 60 * 60 * 1000;
export const UMRAH_CHECKLIST_KEY = "voyapro.umrah.checklist.v1";
export const UMRAH_CHECKLIST_EVENT = "voyapro:umrah-checklist";

/** Raw checklist payload, safe to use as a `useSyncExternalStore` snapshot. */
export function readChecklistSnapshot(): string {
  if (typeof window === "undefined") return "{}";
  try {
    return window.localStorage.getItem(UMRAH_CHECKLIST_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

export function parseChecklist(raw: string): Record<string, boolean> {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const cleaned: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value === true) cleaned[key] = true;
    }
    return cleaned;
  } catch {
    return {};
  }
}

/** Keeps every open tab in sync through both `storage` and a local event. */
export function subscribeChecklist(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(UMRAH_CHECKLIST_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(UMRAH_CHECKLIST_EVENT, listener);
  };
}

export function writeChecklist(checks: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(UMRAH_CHECKLIST_KEY, JSON.stringify(checks));
  } catch {
    // Storage disabled: the checklist stays in memory for this session.
  }
  window.dispatchEvent(new Event(UMRAH_CHECKLIST_EVENT));
}

export interface ChecklistItem {
  id: string;
  label: string;
  hint: string;
}

export const RITES: ChecklistItem[] = [
  {
    id: "ihram",
    label: "Entrer en ihram",
    hint: "Tenue et intention avant la mīqāt",
  },
  {
    id: "tawaf",
    label: "Tawaf autour de la Kaaba",
    hint: "Sept tours, départ de la Pierre noire",
  },
  {
    id: "sai",
    label: "Sa‘i entre Safa et Marwa",
    hint: "Sept trajets, après le tawaf",
  },
  { id: "halq", label: "Coupe ou rasage", hint: "Clôture de l’ihram" },
];

export const DOCUMENTS: ChecklistItem[] = [
  {
    id: "passport",
    label: "Passeport valide 6 mois",
    hint: "après la date de retour",
  },
  {
    id: "visa",
    label: "Visa Omra obtenu",
    hint: "Portail officiel ou agence agréée",
  },
  {
    id: "nusuk",
    label: "Permis Nusuk (Tasreeh)",
    hint: "À demander sur l’app officielle",
  },
  { id: "vaccin", label: "Vaccins à jour", hint: "Méningite ACYW135 exigée" },
  { id: "assurance", label: "Assurance voyage", hint: "Santé et rapatriement" },
  {
    id: "voucher",
    label: "Vouchers hôtels & transferts",
    hint: "La Mecque, Médine, trajets",
  },
];

export const CHECKLIST_GROUPS: {
  id: string;
  title: string;
  hint: string;
  items: ChecklistItem[];
}[] = [
  {
    id: "rites",
    title: "Rites",
    hint: "Le déroulé du pèlerinage, dans l’ordre.",
    items: RITES,
  },
  {
    id: "documents",
    title: "Documents",
    hint: "À vérifier avant le départ.",
    items: DOCUMENTS,
  },
];
