import { getLocale, t } from "./locale";
import type { ID, ISODate, ISODateTime } from "./types";

export const CURRENCY = "TND";
export const LOCALE = "fr-FR";
export const BUSINESS_TIME_ZONE = "Africa/Tunis";
export function businessDate(value: string): string {
  if (value.length === 10) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: BUSINESS_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(date);
}

export function formatMoney(value: number, precise = false): string {
  return new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: precise ? 3 : 0,
    maximumFractionDigits: 3,
  }).format(Number.isFinite(value) ? value : 0);
}
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)} %`;
}

export function toISODate(date: Date): ISODate {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDate(value: ISODate | ISODateTime): Date {
  const [datePart] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const ms = parseDate(to).getTime() - parseDate(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Human readable date: "mar. 22 oct." */
export function formatDate(
  value: ISODate | ISODateTime,
  withYear = false,
): string {
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(parseDate(value));
}

export function formatLongDate(value: ISODate | ISODateTime): string {
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(value));
}

export function formatDateTime(value: ISODateTime): string {
  return new Intl.DateTimeFormat(getLocale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function relativeDays(value: ISODate, today = new Date()): string {
  const diff = daysBetween(toISODate(today), value);
  if (diff === 0) return t("Aujourd’hui");
  if (diff === 1) return t("Demain");
  if (diff === -1) return t("Hier");
  if (diff > 1) return `Dans ${diff} jours`;
  return `Il y a ${Math.abs(diff)} jours`;
}

export function initials(first: string, last: string): string {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function plural(
  count: number,
  singular: string,
  pluralForm = `${singular}s`,
): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

export function nightsLabel(nights: number): string {
  return getLocale() === "en-GB"
    ? `${nights} night${nights === 1 ? "" : "s"}`
    : `${nights} nuit${nights > 1 ? "s" : ""}`;
}

export function uid(prefix: string): ID {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
