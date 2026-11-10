"use client";

import { formatMoney } from "@/lib/format";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import type { Route } from "next";
import { createPortal } from "react-dom";
import {
  createContext,
  cloneElement,
  isValidElement,
  useId,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "./icons";
import type { Tone } from "@/lib/domain";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

export function asRoute(path: string): Route {
  return path as Route;
}

export const toneStyles: Record<Tone, string> = {
  neutral: "bg-ink/[0.055] text-ink-soft ring-ink/10",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
};

export const toneDot: Record<Tone, string> = {
  neutral: "bg-ink/30",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-sky-500",
  brand: "bg-brand-500",
};

/* ------------------------------------------------------------------ */
/* Text & layout                                                       */
/* ------------------------------------------------------------------ */

export function Badge({
  tone = "neutral",
  children,
  dot = false,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  useLanguage();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap",
        toneStyles[tone],
        className,
      )}
    >
      {t(
        dot && <span className={cn("size-1.5 rounded-full", toneDot[tone])} />,
      )}
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  useLanguage();
  return (
    <header
      className={cn("mb-5 flex items-start justify-between gap-4", className)}
    >
      <div className="min-w-0">
        {t(
          eyebrow && (
            <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
              {t(eyebrow)}
            </p>
          ),
        )}
        <h1 className="mt-1 text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-ink sm:text-[30px]">
          {t(title)}
        </h1>
        {t(
          subtitle && (
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
              {t(subtitle)}
            </p>
          ),
        )}
      </div>
      {t(action && <div className="shrink-0">{action}</div>)}
    </header>
  );
}

export function BackHeader({
  href,
  label = "Retour",
  title,
  action,
}: {
  href: string;
  label?: string;
  title?: ReactNode;
  action?: ReactNode;
}) {
  useLanguage();
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <Link
        href={asRoute(href)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-2.5 text-[13px] font-medium text-ink-soft ring-1 ring-line transition active:scale-[0.98]"
      >
        <Icon name="chevron-left" size={16} />
        {t(label)}
      </Link>
      {t(
        title && (
          <p className="truncate text-[13px] font-medium text-muted">
            {t(title)}
          </p>
        ),
      )}
      {action}
    </div>
  );
}

export function SectionHeading({
  title,
  action,
  hint,
}: {
  title: string;
  action?: ReactNode;
  hint?: string;
}) {
  useLanguage();
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
          {t(title)}
        </h2>
        {t(hint && <p className="mt-0.5 text-xs text-muted">{t(hint)}</p>)}
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "article" | "section" | "li";
}) {
  useLanguage();
  return <Tag className={cn("card", className)}>{children}</Tag>;
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "sun";
type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

export function buttonStyles(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900 disabled:bg-brand-700/40",
    secondary:
      "bg-brand-50 text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100",
    outline: "bg-white text-ink ring-1 ring-line hover:bg-canvas",
    ghost: "bg-transparent text-ink-soft hover:bg-ink/[0.05]",
    danger: "bg-red-600 text-white hover:bg-red-700",
    sun: "bg-sun text-ink shadow-sm hover:brightness-105",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "h-9 px-3 text-[13px] gap-1.5 rounded-xl",
    md: "h-11 px-4 text-sm gap-2 rounded-xl",
    lg: "h-12 px-5 text-[15px] gap-2 rounded-2xl",
    icon: "size-11 rounded-xl",
    "icon-sm": "size-9 rounded-xl",
  };
  return cn(
    "inline-flex items-center justify-center font-semibold transition active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60",
    variants[variant],
    sizes[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
}

export function Button({
  variant,
  size,
  icon,
  iconRight,
  className,
  children,
  ...props
}: ButtonProps) {
  useLanguage();
  return (
    <button
      className={buttonStyles(variant, size, className)}
      {...props}
      title={t(props.title)}
      aria-label={t(props["aria-label"])}
    >
      {t(icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />)}
      {children}
      {t(iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 17} />)}
    </button>
  );
}

export function LinkButton({
  href,
  variant,
  size,
  icon,
  iconRight,
  className,
  children,
  prefetch,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  className?: string;
  children: ReactNode;
  prefetch?: boolean;
}) {
  useLanguage();
  return (
    <Link
      href={asRoute(href)}
      prefetch={prefetch}
      className={buttonStyles(variant, size, className)}
    >
      {t(icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />)}
      {children}
      {t(iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 17} />)}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Forms                                                               */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  useLanguage();
  const generatedId = useId();
  const childId = isValidElement<{ id?: string }>(children)
    ? children.props.id
    : undefined;
  const fieldId = htmlFor ?? childId ?? generatedId;
  const content = isValidElement<{ id?: string }>(children)
    ? cloneElement(children, { id: children.props.id ?? fieldId })
    : children;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={fieldId}
          className="text-[12.5px] font-semibold text-ink-soft"
        >
          {t(label)} {t(required && <span className="text-coral">*</span>)}
        </label>
        {t(hint && <span className="text-[11px] text-muted">{t(hint)}</span>)}
      </div>
      {t(content)}
      {t(
        error && (
          <p className="flex items-center gap-1 text-[11.5px] font-medium text-red-600">
            <Icon name="alert" size={12} />
            {t(error)}
          </p>
        ),
      )}
    </div>
  );
}

const fieldBase =
  "w-full rounded-[var(--radius-field)] border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink shadow-[0_1px_1px_rgba(11,31,42,0.03)] transition placeholder:text-muted/60 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none disabled:bg-canvas disabled:text-muted";

export function Input({ className, ...props }: ComponentProps<"input">) {
  useLanguage();
  return (
    <input
      className={cn(fieldBase, className)}
      {...props}
      placeholder={t(props.placeholder)}
      title={t(props.title)}
      aria-label={t(props["aria-label"])}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  useLanguage();
  return (
    <textarea
      className={cn(fieldBase, "min-h-24 resize-y", className)}
      {...props}
      placeholder={t(props.placeholder)}
      title={t(props.title)}
      aria-label={t(props["aria-label"])}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: ComponentProps<"select">) {
  useLanguage();
  return (
    <div className="relative">
      <select
        className={cn(fieldBase, "appearance-none pr-9", className)}
        {...props}
      >
        {children}
      </select>
      <Icon
        name="chevron-down"
        size={16}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Rechercher…",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  useLanguage();
  return (
    <div className={cn("relative", className)}>
      <Icon
        name="search"
        size={17}
        className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
      />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode="search"
        className={cn(fieldBase, "pr-9 pl-10")}
      />
      {t(
        value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("Effacer la recherche")}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-ink/5"
          >
            <Icon name="close" size={14} />
          </button>
        ),
      )}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  useLanguage();
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 py-1 text-left"
    >
      <span>
        <span className="block text-[13.5px] font-semibold text-ink">
          {t(label)}
        </span>
        {t(
          description && (
            <span className="mt-0.5 block text-xs leading-snug text-muted">
              {t(description)}
            </span>
          ),
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition",
          checked ? "bg-brand-600" : "bg-ink/15",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Filters & tabs                                                      */
/* ------------------------------------------------------------------ */

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  useLanguage();
  return (
    <div
      className={cn(
        "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition",
              active
                ? "bg-ink text-white shadow-sm"
                : "bg-white text-ink-soft ring-1 ring-line hover:bg-canvas",
            )}
          >
            {t(option.label)}
            {t(
              typeof option.count === "number" && (
                <span
                  className={cn(
                    "tabular text-[10.5px]",
                    active ? "text-white/60" : "text-muted",
                  )}
                >
                  {t(option.count)}
                </span>
              ),
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  useLanguage();
  return (
    <div className="flex overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-line">
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition",
              active
                ? "bg-brand-700 text-white shadow-sm"
                : "text-muted hover:text-ink",
            )}
          >
            {t(tab.label)}
            {t(
              typeof tab.count === "number" && (
                <span
                  className={cn(
                    "tabular text-[10.5px]",
                    active ? "text-white/65" : "text-muted/70",
                  )}
                >
                  {t(tab.count)}
                </span>
              ),
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Data display                                                        */
/* ------------------------------------------------------------------ */

export function Stat({
  label,
  value,
  hint,
  icon,
  trend,
  tone = "brand",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: IconName;
  trend?: { value: number; label?: string };
  tone?: "brand" | "sun" | "coral" | "blue" | "neutral";
  className?: string;
}) {
  useLanguage();
  const tones = {
    brand: "bg-brand-50 text-brand-700",
    sun: "bg-amber-50 text-amber-600",
    coral: "bg-red-50 text-red-600",
    blue: "bg-sky-50 text-sky-600",
    neutral: "bg-ink/5 text-ink-soft",
  };
  return (
    <div className={cn("card flex flex-col gap-3 p-4", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11.5px] leading-tight font-medium tracking-[0.02em] text-muted">
          {t(label)}
        </p>
        {t(
          icon && (
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-xl",
                tones[tone],
              )}
            >
              <Icon name={icon} size={16} />
            </span>
          ),
        )}
      </div>
      <div>
        <p className="tabular text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink">
          {value}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          {t(
            trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-semibold",
                  trend.value >= 0 ? "text-emerald-600" : "text-red-500",
                )}
              >
                <Icon
                  name={trend.value >= 0 ? "trending-up" : "trending-down"}
                  size={12}
                />
                {t(trend.value >= 0 ? "+" : "")}
                {t(trend.value)} %
              </span>
            ),
          )}
          {t(
            hint && (
              <span className="text-[11px] leading-tight text-muted">
                {t(hint)}
              </span>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

export function Avatar({
  name,
  photo,
  size = "md",
  tone = 0,
  className,
}: {
  name: string;
  photo?: number | string;
  size?: "sm" | "md" | "lg";
  tone?: number;
  className?: string;
}) {
  useLanguage();
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const portrait =
    typeof photo === "string"
      ? photo
      : photo && [1, 2, 3, 4].includes(photo)
        ? `/images/demo-avatars/${photo}.webp`
        : undefined;
  const palettes = [
    "bg-brand-100 text-brand-800",
    "bg-amber-100 text-amber-800",
    "bg-sky-100 text-sky-800",
    "bg-rose-100 text-rose-800",
    "bg-violet-100 text-violet-800",
  ];
  const sizes = {
    sm: "size-8 text-[11px]",
    md: "size-10 text-[13px]",
    lg: "size-14 text-lg",
  };
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-cover bg-center font-semibold",
        palettes[tone % palettes.length],
        sizes[size],
        className,
      )}
      aria-hidden="true"
      style={portrait ? { backgroundImage: `url(${portrait})` } : undefined}
    >
      {t(!portrait && t(initials))}
    </span>
  );
}

export function Progress({
  value,
  tone = "brand",
  className,
}: {
  value: number;
  tone?: "brand" | "sun" | "coral" | "ink";
  className?: string;
}) {
  useLanguage();
  const tones = {
    brand: "bg-brand-500",
    sun: "bg-sun",
    coral: "bg-coral",
    ink: "bg-ink",
  };
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07]",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500",
          tones[tone],
        )}
        style={{
          width: `${Math.max(2, Math.min(100, Math.round(value * 100)))}%`,
        }}
      />
    </div>
  );
}

export function EmptyState({
  icon = "compass",
  title,
  description,
  action,
  className,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  useLanguage();
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center",
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{t(title)}</p>
      {t(
        description && (
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
            {t(description)}
          </p>
        ),
      )}
      {t(action && <div className="mt-4">{action}</div>)}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  useLanguage();
  return <div className={cn("shimmer rounded-xl", className)} />;
}

export function PageSkeleton() {
  useLanguage();
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom sheet / modal                                                */
/* ------------------------------------------------------------------ */

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}) {
  useLanguage();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label={t("Fermer")}
        onClick={onClose}
        className="animate-fade absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        className={cn(
          "animate-slide-up relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <div className="shrink-0 px-5 pt-3 pb-3 sm:px-6">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 sm:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="sheet-title"
                className="text-lg font-semibold tracking-[-0.02em] text-ink"
              >
                {t(title)}
              </h2>
              {t(
                description && (
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {t(description)}
                  </p>
                ),
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("Fermer")}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-canvas text-muted transition hover:text-ink"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 sm:px-6">
          {children}
        </div>
        {t(
          footer && (
            <div className="shrink-0 border-t border-line px-5 py-4 sm:px-6">
              {t(footer)}
            </div>
          ),
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirmer",
  tone = "primary",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  tone?: "primary" | "danger";
}) {
  useLanguage();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {t("Annuler")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            className="flex-1"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {t(confirmLabel)}
          </Button>
        </div>
      }
    >
      <div className="pb-2" />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<{
  push: (message: string, tone?: Tone) => void;
} | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  useLanguage();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, tone: Tone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3600);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-8">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="animate-slide-up pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-[13px] font-medium text-white shadow-xl"
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full",
                toneStyles[toast.tone],
              )}
            >
              <Icon
                name={toast.tone === "danger" ? "alert" : "check"}
                size={13}
              />
            </span>
            <span className="leading-snug">{t(toast.message)}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  return context?.push ?? (() => {});
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

export function InfoRow({
  label,
  value,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: IconName;
  className?: string;
}) {
  useLanguage();
  return (
    <div
      className={cn("flex items-start justify-between gap-4 py-2.5", className)}
    >
      <span className="flex items-center gap-2 text-[12.5px] text-muted">
        {t(icon && <Icon name={icon} size={15} />)}
        {t(label)}
      </span>
      <span className="text-right text-[13px] font-medium text-ink">
        {t(value)}
      </span>
    </div>
  );
}

export function Money({
  value,
  precise = false,
  className,
}: {
  value: number;
  precise?: boolean;
  className?: string;
}) {
  useLanguage();
  const formatted = formatMoney(value, precise);
  return <span className={cn("tabular", className)}>{t(formatted)}</span>;
}
