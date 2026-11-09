"use client";

import { useEffect, useState } from "react";
import { useOnline } from "@/components/pwa";
import { fetchHotelWeather } from "@/lib/api";
import type { HotelLocation } from "@/lib/types";
import type { HotelWeather } from "@/lib/weather";

const CACHE_PREFIX = "voyapro:hotel-weather:v1:";
const FRESH_MS = 30 * 60_000;

export type HotelWeatherStatus = "no-location" | "loading" | "ready" | "stale" | "offline" | "error";

export interface HotelWeatherState {
  status: HotelWeatherStatus;
  weather: HotelWeather | null;
  refresh: () => void;
}

function cacheKey(location: HotelLocation): string {
  return `${CACHE_PREFIX}${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
}

function readCache(key: string): HotelWeather | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as HotelWeather | null;
    return saved && Array.isArray(saved.daily) && saved.daily.length > 0 ? saved : null;
  } catch {
    return null;
  }
}

/** Forecast for a hotel. Never throws: offline or failing, the hotel module keeps working. */
export function useHotelWeather(location: HotelLocation | undefined): HotelWeatherState {
  const online = useOnline();
  const [weather, setWeather] = useState<HotelWeather | null>(null);
  const [status, setStatus] = useState<HotelWeatherStatus>("loading");
  const [retry, setRetry] = useState(0);
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (latitude === undefined || longitude === undefined) {
        if (active) {
          setWeather(null);
          setStatus("no-location");
        }
        return;
      }
      const key = cacheKey({ latitude, longitude });
      const saved = readCache(key);
      const fresh = saved && Date.now() - Date.parse(saved.fetchedAt) < FRESH_MS;
      if (!active) return;
      setWeather(saved);
      if (fresh && retry === 0) {
        setStatus("ready");
        return;
      }
      if (!online) {
        setStatus(saved ? "stale" : "offline");
        return;
      }
      setStatus(saved ? "stale" : "loading");
      try {
        const next = await fetchHotelWeather(latitude, longitude);
        if (!active) return;
        setWeather(next);
        setStatus("ready");
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* quota exceeded: the in-memory forecast is still shown */
        }
      } catch {
        if (active) setStatus(saved ? "stale" : "error");
      }
    });
    return () => {
      active = false;
    };
  }, [latitude, longitude, online, retry]);

  return { status, weather, refresh: () => setRetry((value) => value + 1) };
}
