"use client";

import { useEffect, useState } from "react";
import { useOnline } from "@/components/pwa";
import { fetchHotelHolidays } from "@/lib/api";
import type { PublicHoliday } from "@/lib/holidays";

const CACHE_PREFIX = "voyapro:hotel-holidays:v1:";
const FRESH_MS = 7 * 24 * 3600_000;

export type HotelHolidayStatus = "no-country" | "loading" | "ready" | "stale" | "offline" | "error";

export interface HotelHolidayState {
  status: HotelHolidayStatus;
  holidays: PublicHoliday[];
  refresh: () => void;
}

function cacheKey(countryCode: string, year: number): string {
  return `${CACHE_PREFIX}${countryCode}:${year}`;
}

function readCache(key: string): PublicHoliday[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { fetchedAt?: string; holidays?: PublicHoliday[] } | null;
    return saved && Array.isArray(saved.holidays) ? saved.holidays : null;
  } catch {
    return null;
  }
}

function readFetchedAt(key: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { fetchedAt?: string } | null;
    return saved?.fetchedAt ? Date.parse(saved.fetchedAt) : 0;
  } catch {
    return 0;
  }
}

/** Public holidays for the hotel country. A failure leaves the hotel usable. */
export function useHotelHolidays(countryCode: string | null, years: number[]): HotelHolidayState {
  const online = useOnline();
  const [holidays, setHolidays] = useState<PublicHoliday[]>([]);
  const [status, setStatus] = useState<HotelHolidayStatus>("loading");
  const [retry, setRetry] = useState(0);
  const yearKey = years.join(",");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!countryCode) {
        if (active) {
          setHolidays([]);
          setStatus("no-country");
        }
        return;
      }
      const wanted = yearKey.split(",").filter(Boolean).map(Number);
      const saved = wanted.flatMap((year) => readCache(cacheKey(countryCode, year)) ?? []);
      const fresh = wanted.every((year) => Date.now() - readFetchedAt(cacheKey(countryCode, year)) < FRESH_MS);
      if (!active) return;
      setHolidays(saved);
      if (fresh && saved.length >= 0 && wanted.every((year) => readCache(cacheKey(countryCode, year))) && retry === 0) {
        setStatus("ready");
        return;
      }
      if (!online) {
        setStatus(saved.length ? "stale" : "offline");
        return;
      }
      setStatus(saved.length ? "stale" : "loading");
      const loaded: PublicHoliday[] = [];
      let failed = false;
      for (const year of wanted) {
        const key = cacheKey(countryCode, year);
        try {
          const next = await fetchHotelHolidays(countryCode, year);
          loaded.push(...next.holidays);
          try {
            localStorage.setItem(key, JSON.stringify(next));
          } catch {
            /* the list already in memory is enough for this visit */
          }
        } catch {
          failed = true;
          loaded.push(...(readCache(key) ?? []));
        }
      }
      if (!active) return;
      setHolidays(loaded);
      setStatus(failed ? (loaded.length ? "stale" : "error") : "ready");
    });
    return () => {
      active = false;
    };
  }, [countryCode, yearKey, online, retry]);

  return { status, holidays, refresh: () => setRetry((value) => value + 1) };
}
