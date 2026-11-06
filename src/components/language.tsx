"use client";
import { useEffect, useSyncExternalStore } from "react";
import {
  LANGUAGE_KEY,
  getLanguage,
  setLanguage,
  subscribeLanguage,
} from "@/lib/locale";
export function useLanguage() {
  return useSyncExternalStore(
    subscribeLanguage,
    getLanguage,
    () => "fr" as const,
  );
}
export function LanguageRuntime() {
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_KEY);
      if (saved === "en" || saved === "fr") setLanguage(saved);
    } catch {
      /* Default French. */
    }
    const refresh = (event: StorageEvent) => {
      if (
        event.key === LANGUAGE_KEY &&
        (event.newValue === "fr" || event.newValue === "en")
      ) {
        if (getLanguage() !== event.newValue) setLanguage(event.newValue);
      }
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  return null;
}
export function LanguageSwitcher() {
  const language = useLanguage();
  return (
    <div
      className="inline-flex shrink-0 items-center rounded-full border border-line bg-white p-0.5 text-[11px]"
      role="group"
      aria-label="Language / Langue"
    >
      {(["fr", "en"] as const).map((value) => (
        <button
          type="button"
          key={value}
          aria-pressed={language === value}
          onClick={() => setLanguage(value)}
          className={`rounded-full px-2.5 py-1.5 font-semibold ${language === value ? "bg-brand-700 text-white" : "text-muted"}`}
        >
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
