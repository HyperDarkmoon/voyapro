"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Button, Card, Money, Progress, Sheet, cn, useToast } from "@/components/ui";
import type { OccupancyPoint, PriceAdvice } from "@/lib/ai";
import { formatMoney } from "@/lib/format";
import { previewPriceChange } from "@/lib/hotel-pricing";
import { applyHotelPrice } from "@/lib/store";
import type { Hotel } from "@/lib/types";

const signedPercent = (value: number) => `${value > 0 ? "+" : ""}${(value * 100).toFixed(1).replace(".0", "")} %`;

export function HotelRevenueManagement({
  hotel,
  advice,
  forecast,
}: {
  hotel: Hotel;
  advice: PriceAdvice | null;
  forecast: OccupancyPoint[];
}) {
  useLanguage();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const preview = advice ? previewPriceChange(hotel, advice.recommendedPrice) : null;
  const unchanged = !preview || preview.next === preview.current;

  const apply = () => {
    if (!advice) return;
    const result = applyHotelPrice(hotel.id, advice.recommendedPrice);
    setConfirming(false);
    toast(
      result.ok ? `Tarif de ${formatMoney(result.data.basePrice)} appliqué aux nouvelles réservations.` : result.error,
      result.ok ? "success" : "danger",
    );
  };

  return (
    <Card className="border-brand-100 bg-brand-50/50 p-4">
      <div className="flex items-center gap-2">
        <Icon name="sparkles" size={14} className="text-brand-700" />
        <h2 className="text-[12.5px] font-semibold text-ink">{t("Tarif conseillé")}</h2>
        <Badge tone="brand" className="ml-auto">{t("Calcul local")}</Badge>
      </div>
      {t(advice && preview ? (
        <>
          <div className="mt-2 flex items-baseline gap-2">
            <Money value={advice.recommendedPrice} className="text-[22px] font-semibold text-brand-800" />
            <span className="text-[10.5px] text-muted">/ nuit · actuel {formatMoney(advice.currentPrice)}</span>
            <span className={cn("ml-auto text-[10.5px] font-semibold", preview.variation >= 0 ? "text-emerald-700" : "text-red-600")}>
              {signedPercent(preview.variation)}
            </span>
          </div>
          <p className="text-[10px] text-muted">{t("Fourchette")}{formatMoney(advice.low)} – {formatMoney(advice.high)}{t(" · confiance ")}{(advice.confidence * 100).toFixed(0)} %
          </p>
          <Progress value={advice.occupancy} className="mt-2" tone={advice.occupancy > 0.75 ? "sun" : "brand"} />
          <p className="mt-1 text-[10px] text-muted">{t("Occupation projetée 7 j : ")}{(advice.occupancy * 100).toFixed(0)} %</p>

          <ul className="mt-2 space-y-1">
            {advice.factors.map((factor) => (
              <li key={factor.label} className="flex items-center justify-between gap-2 text-[10.5px] text-ink-soft">
                <span className="truncate">{t(factor.label)}</span>
                <span
                  className={cn(
                    "shrink-0 font-semibold",
                    factor.impact === 0 ? "text-muted" : factor.impact > 0 ? "text-emerald-600" : "text-red-500",
                  )}
                >
                  {t(factor.impact > 0 ? "+" : "")}
                  {t(factor.impact)} %
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-end gap-1.5">
            {forecast.map((point) => (
              <div key={point.date} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-12 w-full items-end overflow-hidden rounded-md bg-white/70">
                  <div
                    className={cn(
                      "w-full rounded-md",
                      point.projected > 0.85 ? "bg-coral" : point.projected > 0.6 ? "bg-sun" : "bg-brand-400",
                    )}
                    style={{ height: `${Math.max(6, Math.round(point.projected * 100))}%` }}
                  />
                </div>
                <span className="text-[8.5px] font-medium text-muted capitalize">{t(point.label)}</span>
              </div>
            ))}
          </div>

          <Button className="mt-3 w-full" size="sm" icon="check" disabled={unchanged} onClick={() => setConfirming(true)}>
            {t(unchanged ? "Tarif déjà aligné" : "Appliquer le tarif conseillé")}
          </Button>
          <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted">{t("Estimation explicable, sans service externe. Les réservations, factures et paiements existants ne changent pas.")}</p>
        </>
      ) : (
        <p className="mt-2 text-[11px] text-muted">{t("Pas assez de données pour conseiller un tarif.")}</p>
      ))}

      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={t("Appliquer le tarif conseillé ?")}
        description={t("Le nouveau tarif s’applique uniquement aux prochains devis et réservations.")}
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setConfirming(false)}>{t("Annuler")}</Button>
            <Button className="flex-1" onClick={apply}>{t("Appliquer")}</Button>
          </div>
        }
      >
        {t(preview && (
          <div className="space-y-3 pb-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-canvas p-2.5">
                <p className="text-[10px] text-muted">{t("Actuel")}</p>
                <p className="text-[14px] font-semibold text-ink">{formatMoney(preview.current)}</p>
              </div>
              <div className="rounded-xl bg-brand-50 p-2.5">
                <p className="text-[10px] text-muted">{t("Nouveau")}</p>
                <p className="text-[14px] font-semibold text-brand-800">{formatMoney(preview.next)}</p>
              </div>
              <div className="rounded-xl bg-canvas p-2.5">
                <p className="text-[10px] text-muted">{t("Variation")}</p>
                <p className={cn("text-[14px] font-semibold", preview.variation >= 0 ? "text-emerald-700" : "text-red-600")}>
                  {signedPercent(preview.variation)}
                </p>
              </div>
            </div>
            {t(preview.roomTypes.length > 0 && (
              <div className="rounded-xl bg-canvas px-3 py-2">
                <p className="text-[10.5px] font-semibold text-ink-soft">{t("Types de chambres (même variation)")}</p>
                {preview.roomTypes.map((row) => (
                  <p key={row.id} className="flex justify-between py-0.5 text-[11px] text-ink-soft">
                    <span>{row.name}</span>
                    <span className="tabular">
                      {formatMoney(row.from)} → <span className="font-semibold text-ink">{formatMoney(row.to)}</span>
                    </span>
                  </p>
                ))}
              </div>
            ))}
          </div>
        ))}
      </Sheet>
    </Card>
  );
}
