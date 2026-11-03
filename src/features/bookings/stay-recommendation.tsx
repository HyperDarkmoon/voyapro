"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useState } from "react";
import { Button, Field, Input, Textarea, cn } from "@/components/ui";
import { availableRooms } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { embedQueryAndHotels } from "@/lib/minilm";
import {
  recommendHotels,
  recommendHotelsLocally,
  requestText,
  type ScoredHotel,
} from "@/lib/recommend";
import { useDatabase } from "@/lib/store";

export function StayRecommendation({
  selectedId,
  checkIn,
  checkOut,
  rooms,
  bookingId,
  onPick,
}: {
  selectedId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  bookingId?: string;
  onPick: (hotelId: string) => void;
}) {
  useLanguage();
  const db = useDatabase();
  const [destination, setDestination] = useState("");
  const [budget, setBudget] = useState("");
  const [preferences, setPreferences] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<ScoredHotel[] | null>(null);
  const [overBudget, setOverBudget] = useState(false);

  async function recommend() {
    const text = requestText({ destination, budget: null, preferences });
    if (!text) {
      setError("Indiquez une destination ou une préférence.");
      return;
    }
    const nightly = budget.trim() === "" ? null : Number(budget);
    if (nightly != null && (!Number.isFinite(nightly) || nightly < 0)) {
      setError("Le budget doit être un montant en TND.");
      return;
    }
    const hotels = db.hotels.filter(
      (hotel) =>
        hotel.status === "active" &&
        availableRooms(db, hotel.id, checkIn, checkOut, bookingId) >=
          Math.max(1, rooms),
    );
    if (hotels.length === 0) {
      setError("Aucun hôtel ouvert n'a de chambre libre sur ces dates.");
      return;
    }
    setPending(true);
    setError(null);
    setStatus("Préparation…");
    try {
      if (!navigator.onLine) throw new Error("offline");
      const embedded = await embedQueryAndHotels(hotels, text, setStatus);
      const ranked = recommendHotels(
        hotels,
        embedded.hotels,
        embedded.query,
        nightly,
      );
      const above =
        ranked.matches.length === 0 && ranked.aboveBudget.length > 0;
      const results = above ? ranked.aboveBudget : ranked.matches;
      setOverBudget(above);
      setMatches(results);
      setStatus(null);
      if (results[0]) onPick(results[0].hotel.id);
    } catch {
      const ranked = recommendHotelsLocally(hotels, {
        destination,
        preferences,
        budget: nightly,
      });
      const above = ranked.matches.length === 0;
      const results = above ? ranked.aboveBudget : ranked.matches;
      setMatches(results);
      setOverBudget(above);
      setStatus(
        "Sélection locale par destination, équipements et budget · sans modèle téléchargé.",
      );
      if (results[0]) onPick(results[0].hotel.id);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-canvas p-3 ring-1 ring-line">
      <div>
        <p className="text-[12.5px] font-semibold text-ink">
          {t("Recommandation du séjour")}
        </p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
          {t(
            "Comparez votre demande aux hôtels ouverts et disponibles. MiniLM enrichit la recherche en ligne ; une sélection par destination, équipements et budget reste disponible hors connexion. Le premier résultat remplit le champ Hôtel.",
          )}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Destination")} htmlFor="reco-destination">
          <Input
            id="reco-destination"
            value={destination}
            placeholder={t("Hammamet, désert…")}
            onChange={(event) => setDestination(event.target.value)}
          />
        </Field>
        <Field label={t("Budget")} hint={t("TND / nuit")} htmlFor="reco-budget">
          <Input
            id="reco-budget"
            inputMode="numeric"
            value={budget}
            placeholder="250"
            onChange={(event) => setBudget(event.target.value)}
          />
        </Field>
      </div>
      <Field label={t("Préférences")} htmlFor="reco-preferences">
        <Textarea
          id="reco-preferences"
          rows={2}
          value={preferences}
          placeholder={t("Plage, famille, piscine, médina…")}
          onChange={(event) => setPreferences(event.target.value)}
        />
      </Field>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        icon="sparkles"
        onClick={recommend}
        disabled={pending}
      >
        {t(pending ? "Recherche…" : "Proposer un hôtel")}
      </Button>
      {t(status && <p className="text-[12px] text-muted">{t(status)}</p>)}
      {t(error && <p className="text-[12px] text-red-600">{t(error)}</p>)}
      {t(
        overBudget && (
          <p className="text-[12px] text-muted">
            {t(
              "Aucun hôtel ouvert ne tient dans ce budget. Voici les plus proches.",
            )}
          </p>
        ),
      )}
      {t(
        matches && matches.length > 0 && (
          <div className="space-y-1.5">
            {matches.map((item) => {
              const selected = item.hotel.id === selectedId;
              return (
                <button
                  key={item.hotel.id}
                  type="button"
                  onClick={() => onPick(item.hotel.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-left ring-1 transition",
                    selected
                      ? "ring-brand-400"
                      : "ring-line hover:ring-brand-200",
                  )}
                >
                  <span>
                    <span className="block text-[12.5px] font-semibold text-ink">
                      {item.hotel.name}
                      <span className="ml-1.5 font-normal text-muted">
                        {t(item.hotel.city)}
                      </span>
                    </span>
                    <span className="text-[11px] text-muted">
                      {formatMoney(item.hotel.basePrice)} / nuit
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold text-brand-800">
                    {Math.round(item.score * 100)} %
                  </span>
                </button>
              );
            })}
          </div>
        ),
      )}
    </div>
  );
}
