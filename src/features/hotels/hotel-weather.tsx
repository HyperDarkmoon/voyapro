"use client";

import { Icon } from "@/components/icons";
import { useOnline } from "@/components/pwa";
import { Badge, Button, Card, Skeleton, cn } from "@/components/ui";
import type { HotelWeatherState } from "@/features/hotels/use-hotel-weather";
import { parseDate } from "@/lib/format";
import { weatherLabel, type WeatherSignal } from "@/lib/weather";

const UNAVAILABLE = "Prévisions météo temporairement indisponibles.";
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });

export function HotelWeatherCard({ state, signal }: { state: HotelWeatherState; signal: WeatherSignal | null }) {
  const online = useOnline();
  const { status, weather, refresh } = state;
  const current = weather ? weatherLabel(weather.current.weatherCode) : null;
  const showForecast = Boolean(weather && current && status !== "no-location" && status !== "loading");

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <Icon name="cloud" size={14} className="text-sky-600" />
        <h2 className="text-[13px] font-semibold text-ink">Météo & demande</h2>
        {weather && status !== "ready" && (
          <Badge className="ml-auto">{online ? "Dernière prévision" : "Hors ligne"}</Badge>
        )}
        {online && (status === "error" || status === "stale") && (
          <Button size="icon-sm" variant="ghost" icon="refresh" aria-label="Actualiser la météo" className={weather ? "" : "ml-auto"} onClick={refresh} />
        )}
      </div>

      {status === "no-location" && (
        <p className="mt-2 text-[11.5px] text-muted">
          Renseignez la localisation de l’hôtel pour afficher les prévisions. La tarification reste calculée sans météo.
        </p>
      )}
      {status === "loading" && (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {!weather && (status === "offline" || status === "error") && (
        <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-muted">
          <Icon name={status === "offline" ? "wifi-off" : "cloud-off"} size={13} className="mt-0.5 shrink-0" />
          {status === "offline"
            ? "Hors ligne. Ouvrez cette fiche une fois en ligne pour conserver la prévision."
            : UNAVAILABLE}
        </p>
      )}

      {showForecast && weather && current && (
        <>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-[30px] leading-none" aria-hidden="true">
              {current.emoji}
            </span>
            <div>
              <p className="text-[20px] leading-none font-semibold text-ink">{Math.round(weather.current.temperature)}°C</p>
              <p className="mt-1 text-[10.5px] text-muted">
                {current.label} · ressenti {Math.round(weather.current.apparentTemperature)}° · vent {Math.round(weather.current.windSpeed)} km/h
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {weather.daily.map((day) => {
              const label = weatherLabel(day.weatherCode);
              return (
                <div key={day.date} className="rounded-xl bg-canvas px-1 py-2 text-center" title={label.label}>
                  <p className="text-[9.5px] font-semibold text-muted capitalize">{weekday.format(parseDate(day.date))}</p>
                  <p className="my-0.5 text-[16px]" aria-hidden="true">
                    {label.emoji}
                  </p>
                  <p className="text-[10px] font-semibold text-ink">
                    {Math.round(day.max)}° <span className="font-normal text-muted">{Math.round(day.min)}°</span>
                  </p>
                  {day.precipitationProbability !== null && (
                    <p className="text-[9px] text-sky-700">{day.precipitationProbability} %</p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-3 rounded-xl bg-canvas px-3 py-2">
        <p className="text-[10.5px] font-semibold text-ink-soft">Effet sur le tarif conseillé</p>
        <p className="mt-0.5 flex items-center justify-between gap-2 text-[10.5px] text-muted">
          <span>{signal ? signal.label : "Aucune donnée météo : impact nul."}</span>
          <span
            className={cn(
              "font-semibold",
              !signal || signal.impact === 0 ? "text-muted" : signal.impact > 0 ? "text-emerald-600" : "text-red-500",
            )}
          >
            {signal && signal.impact > 0 ? "+" : ""}
            {signal ? Math.round(signal.impact * 1000) / 10 : 0} %
          </span>
        </p>
        <p className="mt-1 text-[9.5px] text-muted">Signal secondaire plafonné entre −2 % et +3 %. Source : Open-Meteo.</p>
      </div>
    </Card>
  );
}
