"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { Icon } from "@/components/icons";
import { cn } from "@/components/ui";
import { quoteStay } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { availableRoomsForRoomType, getHotelRoomTypes } from "@/lib/hotel-inventory";
import type { Database, Hotel } from "@/lib/types";

/** Category choice with live capacity, average nightly price and availability on the dates. */
export function RoomTypePicker({
  db,
  hotel,
  value,
  onChange,
  checkIn,
  checkOut,
  rooms,
  guests,
  bookingId,
  allowUnassigned,
}: {
  db: Database;
  hotel: Hotel;
  value: string;
  onChange: (roomTypeId: string) => void;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  bookingId?: string;
  /** Historical booking created before room types: it may stay on the global inventory. */
  allowUnassigned: boolean;
}) {
  useLanguage();
  const valid = checkOut > checkIn;
  const types = getHotelRoomTypes(hotel).filter((type) => type.active || type.id === value);

  return (
    <div className="space-y-2" role="radiogroup" aria-label={t("Type de chambre")}>
      {t(allowUnassigned && (
        <button
          type="button"
          role="radio"
          aria-checked={value === ""}
          onClick={() => onChange("")}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 ring-inset transition",
            value === "" ? "bg-brand-50 ring-brand-300" : "bg-white ring-line hover:bg-canvas",
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-semibold text-ink">{t("Sans catégorie (historique)")}</span>
            <span className="block text-[10.5px] text-muted">{t("Conserve l’affectation d’origine sur l’inventaire global.")}</span>
          </span>
        </button>
      ))}
      {types.map((type) => {
        const free = valid ? availableRoomsForRoomType(db, hotel, type.id, checkIn, checkOut, { excludeBookingId: bookingId }) : null;
        const average = valid ? quoteStay(hotel, checkIn, checkOut, 1, type.id).nightlyRate : type.basePrice;
        const tooSmall = guests > Math.max(1, rooms) * type.maxGuests;
        const short = free !== null && free < rooms;
        const selected = value === type.id;
        return (
          <button
            key={type.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(type.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 ring-inset transition",
              selected ? "bg-brand-50 ring-brand-300" : "bg-white ring-line hover:bg-canvas",
              free === 0 && !selected && "opacity-60",
            )}
          >
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-inset",
                selected ? "bg-brand-700 text-white ring-brand-700" : "ring-line",
              )}
            >
              {t(selected && <Icon name="check" size={11} />)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold text-ink">
                {type.name}
                {t(!type.active && <span className="ml-1 text-[10px] font-medium text-muted">{t("(fermé à la vente)")}</span>)}
              </span>
              <span className={cn("block text-[10.5px]", tooSmall ? "text-amber-700" : "text-muted")}>
                {t(type.maxGuests)}{t("pers. max / chambre")}{t(tooSmall ? " · capacité insuffisante" : "")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-[12.5px] font-semibold text-ink">{formatMoney(average)}</span>
              <span
                className={cn(
                  "block text-[10px] font-medium",
                  free === null ? "text-muted" : free === 0 ? "text-red-600" : short ? "text-amber-700" : "text-emerald-700",
                )}
              >
                {t(free === null ? "/ nuit HT" : free === 0 ? "Complet" : `${free} libre${free > 1 ? "s" : ""}`)}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
