"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { useOnline } from "@/components/pwa";
import { Button, Card, useToast } from "@/components/ui";
import { ApiError, fetchHotelMap, geocodeHotelAddress, type HotelMapSnapshot } from "@/lib/api";
import { osmEmbedUrl, osmPageUrl } from "@/lib/hotel-geo";
import { saveHotelLocation } from "@/lib/store";
import type { Hotel, HotelLocation } from "@/lib/types";

const MAP_PREFIX = "voyapro:hotel-map:v1:";

function mapKey(location: HotelLocation): string {
  return `${MAP_PREFIX}${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}`;
}

function readMap(location: HotelLocation): HotelMapSnapshot | null {
  try {
    const saved = JSON.parse(localStorage.getItem(mapKey(location)) ?? "null") as HotelMapSnapshot | null;
    return saved?.image.startsWith("data:image/") ? saved : null;
  } catch {
    return null;
  }
}

/** Lightweight OpenStreetMap embed: no map library, nothing to crash offline. */
export function HotelLocationCard({ hotel }: { hotel: Hotel }) {
  useLanguage();
  const online = useOnline();
  const toast = useToast();
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<HotelMapSnapshot | null>(null);
  const location = hotel.location;

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!location) {
        if (active) setSnapshot(null);
        return;
      }
      const saved = readMap(location);
      if (active) setSnapshot(saved);
      if (!online) return;
      try {
        const next = await fetchHotelMap(location.latitude, location.longitude);
        if (!active) return;
        setSnapshot(next);
        localStorage.setItem(mapKey(location), JSON.stringify(next));
      } catch {
        /* the saved picture, when there is one, stays on screen */
      }
    });
    return () => {
      active = false;
    };
  }, [location, online]);

  const locate = async () => {
    setLocating(true);
    setMessage(null);
    try {
      const result = await geocodeHotelAddress({ address: hotel.address, city: hotel.city, country: hotel.country });
      const saved = saveHotelLocation(hotel.id, {
        latitude: result.latitude,
        longitude: result.longitude,
        displayName: result.displayName,
        countryCode: result.countryCode ?? undefined,
        geocodedAt: new Date().toISOString(),
      });
      if (!saved.ok) setMessage(saved.error);
      else toast(result.approximate ? "Position approximative (ville) enregistrée." : "Hôtel localisé.", result.approximate ? "warning" : "success");
    } catch (cause) {
      setMessage(
        cause instanceof ApiError ? cause.message : "Géocodage indisponible. Saisissez les coordonnées dans « Modifier ».",
      );
    } finally {
      setLocating(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 p-4 pb-3">
        <Icon name="map-pin" size={14} className="text-brand-700" />
        <h2 className="text-[13px] font-semibold text-ink">{t("Localisation")}</h2>
        {t(location && (
          <a
            href={osmPageUrl(location)}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-brand-700"
          >{t("Ouvrir la carte")}<Icon name="arrow-up-right" size={12} />
          </a>
        ))}
      </div>

      {t(location ? (
        <>
          {t(online ? (
            <iframe
              title={`Carte de ${hotel.name}`}
              src={osmEmbedUrl(location)}
              loading="lazy"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-popups"
              className="h-52 w-full border-y border-line bg-canvas"
            />
          ) : snapshot ? (
            <div className="flex h-52 items-center justify-center border-y border-line bg-canvas">
              <div className="relative h-52 w-52">
                <div
                  role="img"
                  aria-label={`Carte enregistrée de ${hotel.name}`}
                  className="h-full w-full bg-cover"
                  style={{ backgroundImage: `url("${snapshot.image}")` }}
                />
                <span
                  className="absolute size-3 -translate-x-1/2 -translate-y-full rounded-full border-2 border-white bg-brand-700 shadow"
                  style={{ left: `${snapshot.markerX}%`, top: `${snapshot.markerY}%` }}
                />
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-semibold text-ink-soft">{t("Carte enregistrée")}</span>
              </div>
            </div>
          ) : (
            <div className="flex h-24 items-center justify-center gap-2 border-y border-line bg-canvas px-4 text-center text-[11px] text-muted">
              <Icon name="wifi-off" size={13} />{t("Hors ligne. Ouvrez cette fiche une fois en ligne pour conserver la carte.")}</div>
          ))}
          <div className="space-y-0.5 p-4 pt-3 text-[11px] text-muted">
            <p className="font-medium text-ink-soft">{t(location.displayName ?? (hotel.address || `${hotel.city}, ${hotel.country}`))}</p>
            <p className="tabular">
              {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
              {t(location.countryCode ? ` · ${location.countryCode}` : "")}
            </p>
            <p className="text-[9.5px]">{t("© OpenStreetMap contributors")}</p>
          </div>
        </>
      ) : (
        <div className="px-4 pb-4">
          <p className="text-[11.5px] leading-relaxed text-muted">{t("Pas encore de coordonnées. Elles servent à la carte et aux prévisions météo ; l’hôtel reste pleinement utilisable sans.")}</p>
          <Button
            size="sm"
            variant="outline"
            icon="map-pin"
            className="mt-2"
            disabled={locating || !online}
            onClick={locate}
          >
            {t(locating ? "Recherche…" : online ? "Localiser automatiquement" : "Hors ligne")}
          </Button>
          {t(message && <p className="mt-2 text-[11px] text-red-600">{t(message)}</p>)}
        </div>
      ))}
    </Card>
  );
}
