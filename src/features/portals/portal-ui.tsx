"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language";
import { getLocale, t } from "@/lib/locale";
import { Badge, Card, asRoute, cn } from "@/components/ui";
import { Icon, type IconName } from "@/components/icons";
import type { Tone } from "@/lib/domain";

const STATUS_LABELS: Record<string, string> = {
  draft: "Brouillon",
  confirmed: "Confirmé",
  travelling: "En voyage",
  completed: "Terminé",
  cancelled: "Annulé",
  pending: "En attente",
  approved: "Approuvé",
  rejected: "Refusé",
  checked_in: "Arrivé",
  checked_out: "Terminé",
  no_show: "Absent",
  paid: "Payé",
  sent: "Envoyée",
  overdue: "En retard",
  refunded: "Remboursé",
};

const STATUS_TONES: Record<string, Tone> = {
  draft: "neutral",
  confirmed: "info",
  travelling: "brand",
  completed: "success",
  cancelled: "danger",
  pending: "warning",
  approved: "success",
  rejected: "danger",
  checked_in: "brand",
  checked_out: "success",
  no_show: "neutral",
  paid: "success",
  sent: "info",
  overdue: "danger",
  refunded: "warning",
};

export function statusLabel(status: string) {
  return t(STATUS_LABELS[status] ?? status);
}

export function statusTone(status: string): Tone {
  return STATUS_TONES[status] ?? "neutral";
}

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  useLanguage();
  return (
    <Badge tone={statusTone(status)} dot className={className}>
      {statusLabel(status)}
    </Badge>
  );
}

export function daysUntil(value: string): number {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const target = new Date(value + "T00:00:00").getTime();
  return Math.round((target - start) / 86_400_000);
}

export function countdownText(value: string): string {
  const days = daysUntil(value);
  if (days < 0) return t("Voyage en cours");
  if (days === 0) return t("Aujourd’hui");
  return `J-${days}`;
}

export function HeroRing({
  value,
  label,
  tone = "sun",
}: {
  value: number;
  label: string;
  tone?: "sun" | "white";
}) {
  useLanguage();
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid size-[104px] shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={tone === "sun" ? "#F2A93B" : "#ffffff"}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${clamped * circumference} ${circumference}`}
        />
      </svg>
      <div className="text-center">
        <p className="tabular text-[25px] leading-none font-semibold text-white">
          {Math.round(clamped * 100)}
          <span className="text-[13px]">%</span>
        </p>
        <p className="mt-1 max-w-[76px] text-[9px] leading-tight font-medium tracking-[0.1em] text-white/60 uppercase">
          {t(label)}
        </p>
      </div>
    </div>
  );
}

export function HeroPill({
  icon,
  children,
}: {
  icon?: IconName;
  children: ReactNode;
}) {
  useLanguage();
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[10.5px] font-semibold text-white ring-1 ring-white/15">
      {t(icon && <Icon name={icon} size={11} className="shrink-0 text-sun" />)}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function PortalHero({
  tone = "sea",
  eyebrow,
  title,
  subtitle,
  aside,
  children,
}: {
  tone?: "sea" | "sunset" | "olive" | "night" | "sand" | "rose";
  eyebrow: string;
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  useLanguage();
  return (
    <Card
      className={cn(
        "relative overflow-hidden border-0 p-5 text-white shadow-lg sm:p-6",
        `cover-${tone}`,
      )}
    >
      <div className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 size-52 rounded-full bg-sun/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">
            {t(eyebrow)}
          </p>
          <h1 className="mt-1.5 text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] sm:text-[27px]">
            {t(title)}
          </h1>
          {t(
            subtitle && (
              <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed text-white/65">
                {t(subtitle)}
              </p>
            ),
          )}
          {children}
        </div>
        {t(aside)}
      </div>
    </Card>
  );
}

export function PortalHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  useLanguage();
  const date = new Intl.DateTimeFormat(getLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return (
    <header className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
          {t(eyebrow ? t(eyebrow) : date)}
        </p>
        <h1 className="mt-1 text-[25px] leading-tight font-semibold tracking-[-0.035em] text-ink sm:text-[30px]">
          {t(title)}
        </h1>
        {t(
          subtitle && (
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              {t(subtitle)}
            </p>
          ),
        )}
      </div>
      {t(action && <div className="hidden shrink-0 sm:block">{action}</div>)}
    </header>
  );
}

export function QuickAction({
  href,
  icon,
  label,
  hint,
  tone = "brand",
}: {
  href: string;
  icon: IconName;
  label: string;
  hint?: string;
  tone?: "brand" | "sun" | "blue" | "coral";
}) {
  useLanguage();
  const tones = {
    brand: "bg-brand-50 text-brand-700",
    sun: "bg-amber-50 text-amber-600",
    blue: "bg-sky-50 text-sky-600",
    coral: "bg-rose-50 text-rose-600",
  };
  return (
    <Link
      href={asRoute(href)}
      className="group flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.995]"
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-xl",
          tones[tone],
        )}
      >
        <Icon name={icon} size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold text-ink">
          {t(label)}
        </span>
        {t(
          hint && (
            <span className="mt-0.5 block truncate text-[10.5px] text-muted">
              {t(hint)}
            </span>
          ),
        )}
      </span>
      <Icon
        name="chevron-right"
        size={14}
        className="shrink-0 text-muted/60 transition group-hover:text-brand-600"
      />
    </Link>
  );
}

export function MiniProgress({
  value,
  label,
  hint,
  tone = "brand",
}: {
  value: number;
  label: string;
  hint?: string;
  tone?: "brand" | "sun";
}) {
  useLanguage();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11.5px] font-medium text-muted">{t(label)}</p>
        <p className="tabular text-[11.5px] font-semibold text-ink">
          {Math.round(Math.max(0, Math.min(1, value)) * 100)}%
        </p>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07]">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            tone === "sun" ? "bg-sun" : "bg-brand-500",
          )}
          style={{
            width: `${Math.max(2, Math.min(100, Math.round(value * 100)))}%`,
          }}
        />
      </div>
      {t(hint && <p className="mt-1 text-[10.5px] text-muted">{t(hint)}</p>)}
    </div>
  );
}
