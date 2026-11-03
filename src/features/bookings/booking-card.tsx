"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import Link from "next/link";
import { Avatar, Badge, Money, Progress, asRoute, cn } from "@/components/ui";
import { Icon } from "@/components/icons";
import { BOOKING_STATUS, clientName } from "@/lib/domain";
import { daysBetween, formatDate, nightsLabel } from "@/lib/format";
import type { Booking, Database } from "@/lib/types";

export function BookingCard({
  booking,
  db,
  compact = false,
}: {
  booking: Booking;
  db: Database;
  compact?: boolean;
}) {
  useLanguage();
  const client = db.clients.find((item) => item.id === booking.clientId);
  const hotel = db.hotels.find((item) => item.id === booking.hotelId);
  const agency = db.agencies.find((item) => item.id === booking.agencyId);
  const status = BOOKING_STATUS[booking.status];
  const nights = daysBetween(booking.checkIn, booking.checkOut);
  const paidRatio = booking.total > 0 ? booking.paid / booking.total : 0;

  return (
    <Link
      href={asRoute(`/reservations/${booking.id}`)}
      className="group block rounded-2xl bg-white p-3.5 ring-1 ring-line transition hover:ring-brand-200 active:scale-[0.997]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar
            name={clientName(client)}
            tone={booking.reference.length}
            size={compact ? "sm" : "md"}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-[13.5px] font-semibold text-ink">
                {clientName(client)}
              </p>
              {t(
                agency && (
                  <span className="hidden items-center gap-1 rounded-full bg-ink/[0.04] px-1.5 py-0.5 text-[9px] font-medium text-muted sm:inline-flex">
                    <Icon name="compass" size={9} />
                    {agency.name}
                  </span>
                ),
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              <span className="font-mono text-[10px] tracking-tight text-muted/80">
                {booking.reference}
              </span>
              <span className="mx-1.5 text-line">|</span>
              {hotel?.name} · {t(hotel?.city)}
            </p>
          </div>
        </div>
        <Badge tone={status.tone} dot>
          {t(status.label)}
        </Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1">
          <Icon name="calendar" size={12} />
          {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon name="bed" size={12} />
          {t(booking.rooms)}
          {t(" ch. · ")}
          {t(booking.guests)}
          {t("pers.")}
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon name="clock" size={12} />
          {nightsLabel(nights)}
        </span>
        <span className="ml-auto inline-flex items-center gap-1 font-semibold text-ink-soft">
          <Money value={booking.total} />
        </span>
      </div>

      {t(
        booking.total > 0 && (
          <div className="mt-2.5 flex items-center gap-2">
            <Progress
              value={paidRatio}
              tone={paidRatio >= 1 ? "brand" : paidRatio > 0 ? "sun" : "coral"}
              className="h-1"
            />
            <span
              className={cn(
                "shrink-0 text-[9.5px] font-medium",
                paidRatio >= 1 ? "text-emerald-600" : "text-muted",
              )}
            >
              {t(
                paidRatio >= 1
                  ? "Soldé"
                  : `${Math.round(paidRatio * 100)} % payé`,
              )}
            </span>
          </div>
        ),
      )}
    </Link>
  );
}
