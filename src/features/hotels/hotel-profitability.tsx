"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { Icon } from "@/components/icons";
import { Card, InfoRow, cn } from "@/components/ui";
import { formatMoney, formatPercent } from "@/lib/format";
import type { HotelPerformance } from "@/lib/hotel-metrics";

export function HotelProfitability({ performance, onEdit }: { performance: HotelPerformance; onEdit: () => void }) {
  useLanguage();
  const { costs } = performance;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <Icon name="coins" size={14} className="text-amber-600" />
        <h2 className="text-[13px] font-semibold text-ink">{t("Rentabilité")}</h2>
        <span className="ml-auto text-[10px] text-muted">{t(performance.period.label)}</span>
      </div>
      {t(costs.hasProfile ? (
        <>
          <div className="mt-2 divide-y divide-line">
            <InfoRow label={t("CA chambres HT")} value={formatMoney(performance.roomRevenue)} />
            <InfoRow label={`Coûts variables (${performance.roomNightsSold} nuitées)`} value={`− ${formatMoney(costs.variable)}`} />
            <InfoRow label={`Ménage (${performance.stays} séjours)`} value={`− ${formatMoney(costs.housekeeping)}`} />
            <InfoRow label={t("Coûts fixes proratisés")} value={`− ${formatMoney(costs.fixed)}`} />
            <InfoRow
              label={t("Marge brute estimée")}
              value={
                <span className={cn("font-semibold", costs.grossMargin < 0 ? "text-red-600" : "text-emerald-700")}>
                  {formatMoney(costs.grossMargin)}
                  {t(performance.roomRevenue > 0 && <span className="ml-1 text-[10.5px] font-medium">({formatPercent(costs.marginRate)})</span>)}
                </span>
              }
            />
          </div>
          <p className="mt-2 text-[9.5px] leading-relaxed text-muted">{t("Estimation opérationnelle à partir du profil de coûts de l’hôtel, hors comptabilité, taxes et charges financières.")}</p>
        </>
      ) : (
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{t("Aucun profil de coûts.")}{" "}
          <button type="button" onClick={onEdit} className="font-semibold text-brand-700">{t("Renseignez les coûts")}</button>{" "}{t("(par chambre occupée, ménage, charges fixes) pour estimer la marge.")}</p>
      ))}
    </Card>
  );
}
