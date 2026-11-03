"use client";
import { useState } from "react";
import { useLanguage } from "@/components/language";
import { Card, Money } from "@/components/ui";
import { t, getLocale } from "@/lib/locale";
import { formatDate, formatMoney } from "@/lib/format";
import { roundMoney } from "@/lib/domain";
import { financeSummary } from "@/lib/finance";
import { cashFlowSeries } from "@/lib/finance-charts";
import type { Database } from "@/lib/types";

const expenseLabels = {
  hotel: "Hébergement",
  transport: "Transport",
  supplier: "Fournisseur",
  operations: "Fonctionnement",
  other: "Autre",
};
const colors = {
  collected: "#087f6d",
  refunded: "#dc5961",
  spent: "#c58a19",
  net: "#3856b8",
};

export function FinanceCharts({
  db,
  from,
  to,
}: {
  db: Database;
  from: string;
  to: string;
}) {
  useLanguage();
  const [focused, setFocused] = useState<{ key: string; index: number } | null>(
    null,
  );
  const data = financeSummary(db, from, to),
    points = cashFlowSeries(db, from, to);
  if (!points.length)
    return (
      <Card className="p-4 text-sm text-muted">
        {t("Choisissez une période valide pour afficher les graphiques.")}
      </Card>
    );
  const key = `${from}/${to}`;
  const selected =
    points[
      focused?.key === key
        ? Math.min(focused.index, points.length - 1)
        : points.length - 1
    ];
  const max = Math.max(
    1,
    ...points.flatMap((p) => [p.collected, p.refunded + p.spent, p.net]),
  );
  const min = Math.min(0, ...points.map((p) => p.net));
  const top = 22,
    bottom = 208,
    left = 80,
    right = 850;
  const y = (value: number) =>
    bottom - ((value - min) / (max - min)) * (bottom - top);
  const step = (right - left) / points.length;
  const x = (index: number) => left + step * (index + 0.5);
  const hasFlows = points.some((p) => p.collected || p.refunded || p.spent);
  const categories = Object.entries(expenseLabels)
    .map(([category, label]) => ({
      label,
      amount: roundMoney(
        data.expenses
          .filter((e) => e.category === category)
          .reduce((sum, e) => sum + e.amount, 0),
      ),
    }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const compact = (value: number) =>
    new Intl.NumberFormat(getLocale(), {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  const period = (point: typeof selected) =>
    point.from === point.to
      ? formatDate(point.from)
      : `${formatDate(point.from)} – ${formatDate(point.to)}`;
  return (
    <div className="space-y-4">
      <Card className="min-w-0 overflow-hidden p-4 sm:p-5">
        <div className="flex flex-wrap justify-between gap-2">
          <div>
            <h3 className="font-semibold">
              {t("Entrées, sorties et solde de la période")}
            </h3>
            <p className="mt-1 text-xs leading-6 text-muted">
              {t(
                "TND · net = encaissements − remboursements − dépenses. Ce graphique ne représente pas le solde bancaire.",
              )}
            </p>
          </div>
          <Money value={data.afterExpenses} className="text-xl font-semibold" />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
          {(
            [
              ["collected", "Encaissements"],
              ["refunded", "Remboursements"],
              ["spent", "Dépenses"],
              ["net", "Flux net"],
            ] as const
          ).map(([kind, label]) => (
            <span key={kind} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-4 rounded-sm"
                style={{ background: colors[kind] }}
              />
              {t(label)}
            </span>
          ))}
        </div>
        {!hasFlows ? (
          <div className="my-5 rounded-xl bg-canvas p-6 text-center text-sm leading-7 text-muted">
            {t(
              "Aucun flux enregistré sur cette période. Essayez une période plus large, par exemple 6 mois.",
            )}
          </div>
        ) : (
          <>
            <p className="mt-3 text-[11px] text-muted">
              {t(
                "Survolez, touchez ou sélectionnez un point au clavier pour lire les montants.",
              )}
            </p>
            <div className="mt-2 overflow-x-auto">
              <svg
                viewBox="0 0 880 258"
                className="w-full min-w-[600px]"
                role="group"
                aria-label={t("Graphique des flux de trésorerie en TND")}
              >
                {Array.from(
                  { length: 5 },
                  (_, i) => min + ((max - min) * i) / 4,
                ).map((tick, i) => (
                  <g key={i}>
                    <line
                      x1={left}
                      x2={right}
                      y1={y(tick)}
                      y2={y(tick)}
                      stroke="#e2e8e7"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={left - 9}
                      y={y(tick) + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#63726e"
                    >
                      {compact(tick)}
                    </text>
                  </g>
                ))}
                <line
                  x1={left}
                  x2={right}
                  y1={y(0)}
                  y2={y(0)}
                  stroke="#899c96"
                />
                <polyline
                  points={points.map((p, i) => `${x(i)},${y(p.net)}`).join(" ")}
                  fill="none"
                  stroke={colors.net}
                  strokeWidth="2.5"
                />
                {points.map((p, i) => {
                  const width = Math.min(18, step * 0.26);
                  return (
                    <g
                      key={p.from}
                      role="button"
                      tabIndex={0}
                      aria-label={`${period(p)}. ${t("Encaissements")}: ${formatMoney(p.collected)}. ${t("Remboursements")}: ${formatMoney(p.refunded)}. ${t("Dépenses")}: ${formatMoney(p.spent)}. ${t("Flux net")}: ${formatMoney(p.net)}`}
                      onFocus={() => setFocused({ key, index: i })}
                      onPointerEnter={() => setFocused({ key, index: i })}
                      onClick={() => setFocused({ key, index: i })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setFocused({ key, index: i });
                        }
                      }}
                      className="cursor-pointer outline-none focus:stroke-brand-900"
                    >
                      <title>
                        {`${period(p)}: ${t("Flux net")} ${formatMoney(p.net)}`}
                      </title>
                      <rect
                        x={x(i) - step * 0.48}
                        y={top}
                        width={step * 0.96}
                        height={bottom - top}
                        fill={selected === p ? "#087f6d0c" : "transparent"}
                      />
                      <rect
                        x={x(i) - width - 1}
                        y={y(p.collected)}
                        width={width}
                        height={Math.max(0, y(0) - y(p.collected))}
                        fill={colors.collected}
                        rx="2"
                      />
                      <rect
                        x={x(i) + 1}
                        y={y(p.spent)}
                        width={width}
                        height={Math.max(0, y(0) - y(p.spent))}
                        fill={colors.spent}
                      />
                      <rect
                        x={x(i) + 1}
                        y={y(p.spent + p.refunded)}
                        width={width}
                        height={Math.max(
                          0,
                          y(p.spent) - y(p.spent + p.refunded),
                        )}
                        fill={colors.refunded}
                        rx="2"
                      />
                      <circle
                        cx={x(i)}
                        cy={y(p.net)}
                        r={selected === p ? 5 : 3}
                        fill={colors.net}
                      />
                      {(i === 0 ||
                        i === points.length - 1 ||
                        i % Math.ceil(points.length / 6) === 0) && (
                        <text
                          x={x(i)}
                          y="235"
                          textAnchor="middle"
                          fontSize="10"
                          fill="#63726e"
                        >
                          {new Intl.DateTimeFormat(getLocale(), {
                            day: "numeric",
                            month: "short",
                          }).format(new Date(p.from + "T12:00:00"))}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text x="14" y="13" fontSize="10" fill="#63726e">
                  TND
                </text>
              </svg>
            </div>
            <div
              className="rounded-xl border border-line bg-canvas p-3 text-xs"
              aria-live="polite"
            >
              <p className="font-semibold">{period(selected)}</p>
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["Encaissements", selected.collected],
                    ["Remboursements", selected.refunded],
                    ["Dépenses", selected.spent],
                    ["Flux net", selected.net],
                  ] as const
                ).map(([label, value]) => (
                  <p key={label}>
                    <span className="block text-muted">{t(label)}</span>
                    <Money value={value} className="mt-1 block font-semibold" />
                  </p>
                ))}
              </div>
            </div>
          </>
        )}
        <details className="mt-4 text-xs">
          <summary className="cursor-pointer font-semibold text-brand-700">
            {t("Voir les données du graphique")}
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left">
              <caption className="sr-only">
                {t("Flux de la période en TND")}
              </caption>
              <thead>
                <tr>
                  {[
                    "Période",
                    "Encaissements",
                    "Remboursements",
                    "Dépenses",
                    "Flux net",
                  ].map((label) => (
                    <th key={label} className="p-2">
                      {t(label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.from} className="border-t border-line">
                    <th className="p-2 font-normal">{period(p)}</th>
                    {[p.collected, p.refunded, p.spent, p.net].map(
                      (value, i) => (
                        <td className="p-2" key={i}>
                          <Money value={value} />
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h3 className="font-semibold">{t("Où partent les dépenses ?")}</h3>
          <p className="mt-1 text-xs leading-6 text-muted">
            {t("Dépenses réglées de la période, par catégorie.")}{" "}
            <Money value={data.spent} />
          </p>
          {!categories.length ? (
            <p className="mt-5 rounded-xl bg-canvas p-4 text-xs text-muted">
              {t("Aucune dépense enregistrée sur cette période.")}
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {categories.map((row) => (
                <div key={row.label}>
                  <div className="mb-1 flex justify-between gap-3 text-xs">
                    <span>
                      {t(row.label)} ·{" "}
                      {Math.round((row.amount / data.spent) * 100)}%
                    </span>
                    <Money value={row.amount} className="font-semibold" />
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${(row.amount / data.spent) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-4 sm:p-5">
          <h3 className="font-semibold">
            {t("Quelles créances recouvrer en priorité ?")}
          </h3>
          <p className="mt-1 text-xs leading-6 text-muted">
            {t(
              "Soldes actuels des factures envoyées ou échues, indépendamment de la période sélectionnée.",
            )}{" "}
            <Money value={data.outstanding} />
          </p>
          {!data.outstanding ? (
            <p className="mt-5 rounded-xl bg-canvas p-4 text-xs text-muted">
              {t("Aucune facture à recouvrer.")}
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {data.buckets.map((bucket, i) => (
                <div key={bucket.label}>
                  <div className="mb-1 flex justify-between gap-3 text-xs">
                    <span>
                      {t(bucket.label)} · {bucket.count} {t("facture(s)")}
                    </span>
                    <Money value={bucket.amount} className="font-semibold" />
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-canvas">
                    <div
                      className={`h-full rounded-full ${i === 0 ? "bg-brand-500" : i < 3 ? "bg-amber-500" : "bg-red-500"}`}
                      style={{
                        width: `${(bucket.amount / data.outstanding) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-xs text-muted">
            {t("En retard : ")}
            <Money value={data.overdue} />
            {t(" · Les barres indiquent la part du total restant à recouvrer.")}
          </p>
        </Card>
      </div>
    </div>
  );
}
