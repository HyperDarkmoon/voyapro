"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";
import { formatDate, formatMoney } from "@/lib/format";

export interface BreakdownNight {
  date: string;
  rate: number;
  ruleName?: string | null;
}

/** Night-by-night price of one room; collapsed when every night has the same rate. */
export function NightlyBreakdown({ nights, rooms }: { nights: BreakdownNight[]; rooms: number }) {
  useLanguage();
  if (!nights.length) return null;
  const uniform = nights.every((night) => night.rate === nights[0].rate && !night.ruleName);
  return (
    <details className="rounded-xl bg-canvas px-3 py-2 text-[11px] text-ink-soft" open={!uniform && nights.length <= 7}>
      <summary className="cursor-pointer font-semibold text-ink">{t("Détail par nuit")}{t(rooms > 1 ? ` (1 chambre sur ${rooms})` : "")}
      </summary>
      <ul className="mt-1.5 max-h-48 space-y-0.5 overflow-y-auto">
        {nights.map((night) => (
          <li key={night.date} className="flex items-center justify-between gap-2">
            <span className="capitalize">{formatDate(night.date)}</span>
            <span className="flex items-center gap-1.5">
              {t(night.ruleName && <span className="truncate text-[10px] text-brand-700">{t(night.ruleName)}</span>)}
              <span className="font-semibold text-ink tabular">{formatMoney(night.rate, true)}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
