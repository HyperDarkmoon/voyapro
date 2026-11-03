"use client";

import { Card, Tabs, cn } from "@/components/ui";
import { formatMoney, formatPercent } from "@/lib/format";
import type { HotelPerformance, MetricsPeriodKind } from "@/lib/hotel-metrics";

const PERIODS: { value: MetricsPeriodKind; label: string }[] = [
  { value: "past30", label: "30 derniers jours" },
  { value: "next30", label: "30 prochains jours" },
];

function Kpi({ label, value, hint, strong }: { label: string; value: string; hint: string; strong?: boolean }) {
  return (
    <div className={cn("rounded-2xl bg-white p-3 ring-1 ring-line", strong && "bg-brand-50/60 ring-brand-100")}>
      <p className="text-[10px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-[16px] leading-tight font-semibold text-ink tabular">{value}</p>
      <p className="mt-0.5 truncate text-[9.5px] text-muted" title={hint}>
        {hint}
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
  const sold = performance.roomNightsSold > 0;
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">Performance</h2>
        <div className="w-full sm:w-72">
          <Tabs tabs={PERIODS} value={period} onChange={onPeriodChange} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi
          label="Occupation"
          value={formatPercent(performance.occupancy)}
          hint={`${performance.roomNightsSold} / ${performance.roomNightsAvailable} nuitées`}
          strong
        />
        <Kpi label="ADR" value={sold ? formatMoney(performance.adr) : "—"} hint="Prix moyen par nuitée vendue" />
        <Kpi label="RevPAR" value={formatMoney(performance.revpar)} hint="Revenu par chambre disponible" strong />
        <Kpi
          label="CA chambres HT"
          value={formatMoney(performance.roomRevenue)}
          hint={performance.period.kind === "next30" ? "Carnet de commandes" : "Nuitées réalisées"}
        />
        <Kpi label="ALOS" value={performance.stays ? `${performance.alos} nuit${performance.alos >= 2 ? "s" : ""}` : "—"} hint={`${performance.stays} arrivée(s)`} />
        <Kpi
          label="Annulations"
          value={performance.bookingsConsidered ? formatPercent(performance.cancellationRate) : "—"}
          hint={`${performance.cancelled} sur ${performance.bookingsConsidered} arrivée(s)`}
        />
        <Kpi label="Nuitées vendues" value={String(performance.roomNightsSold)} hint="Chambres × nuits" />
        <Kpi label="Nuitées disponibles" value={String(performance.roomNightsAvailable)} hint="Hors chambres bloquées" />
      </div>
    </Card>
  );
}
