"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { Card, Tabs, cn } from "@/components/ui";
import { formatMoney, formatPercent } from "@/lib/format";
import type { HotelPerformance, MetricsPeriodKind } from "@/lib/hotel-metrics";

const PERIODS: { value: MetricsPeriodKind; label: string }[] = [
  { value: "past30", label: "30 derniers jours" },
  { value: "next30", label: "30 prochains jours" },
];

function Kpi({ label, value, hint, strong }: { label: string; value: string; hint: string; strong?: boolean }) {
  useLanguage();
  return (
    <div className={cn("rounded-2xl bg-white p-3 ring-1 ring-line", strong && "bg-brand-50/60 ring-brand-100")}>
      <p className="text-[10px] font-medium text-muted">{t(label)}</p>
      <p className="mt-1 text-[16px] leading-tight font-semibold text-ink tabular">{value}</p>
      <p className="mt-0.5 truncate text-[9.5px] text-muted" title={hint}>
        {t(hint)}
      </p>
    </div>
  );
}

/** Standard hotel KPIs; a dash means "no room night sold", never a fake zero. */
export function HotelKpis({
  performance,
  period,
  onPeriodChange,
}: {
  performance: HotelPerformance;
  period: MetricsPeriodKind;
  onPeriodChange: (value: MetricsPeriodKind) => void;
}) {
  useLanguage();
  const sold = performance.roomNightsSold > 0;
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">{t("Performance")}</h2>
        <div className="w-full sm:w-72">
          <Tabs tabs={PERIODS} value={period} onChange={onPeriodChange} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi
          label={t("Occupation")}
          value={formatPercent(performance.occupancy)}
          hint={`${performance.roomNightsSold} / ${performance.roomNightsAvailable} nuitées`}
          strong
        />
        <Kpi label={t("ADR")} value={sold ? formatMoney(performance.adr) : "—"} hint={t("Prix moyen par nuitée vendue")} />
        <Kpi label={t("RevPAR")} value={formatMoney(performance.revpar)} hint={t("Revenu par chambre disponible")} strong />
        <Kpi
          label={t("CA chambres HT")}
          value={formatMoney(performance.roomRevenue)}
          hint={performance.period.kind === "next30" ? "Carnet de commandes" : "Nuitées réalisées"}
        />
        <Kpi label={t("ALOS")} value={performance.stays ? `${performance.alos} nuit${performance.alos >= 2 ? "s" : ""}` : "—"} hint={`${performance.stays} arrivée(s)`} />
        <Kpi
          label={t("Annulations")}
          value={performance.bookingsConsidered ? formatPercent(performance.cancellationRate) : "—"}
          hint={`${performance.cancelled} sur ${performance.bookingsConsidered} arrivée(s)`}
        />
        <Kpi label={t("Nuitées vendues")} value={String(performance.roomNightsSold)} hint={t("Chambres × nuits")} />
        <Kpi label={t("Nuitées disponibles")} value={String(performance.roomNightsAvailable)} hint={t("Hors chambres bloquées")} />
      </div>
    </Card>
  );
}
