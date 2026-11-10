"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useState } from "react";
import { Card, FilterChips, InfoRow, cn } from "@/components/ui";
import { formatDate, parseDate, toISODate } from "@/lib/format";
import { getHotelRoomTypes, hasRoomTypes, inventoryCalendar, type DayInventory } from "@/lib/hotel-inventory";
import { OCCUPANCY_LEVELS, occupancyLevel, type OccupancyLevel } from "@/lib/hotel-metrics";
import type { PublicHoliday } from "@/lib/holidays";
import type { Database, Hotel } from "@/lib/types";

const ALL = "all";
const WEEK_HEADER = ["L", "M", "M", "J", "V", "S", "D"];

const LEVEL_STYLES: Record<OccupancyLevel, string> = {
  low: "bg-sky-50 text-sky-800 ring-sky-100",
  normal: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  high: "bg-amber-100 text-amber-900 ring-amber-200",
  full: "bg-red-500 text-white ring-red-500",
};

interface Cell {
  date: string;
  capacity: number;
  sold: number;
  blocked: number;
  free: number;
  occupancy: number;
}

function cellFor(day: DayInventory, roomTypeId: string): Cell {
  if (roomTypeId === ALL) return day;
  const row = day.byType.find((item) => item.roomTypeId === roomTypeId);
  if (!row) return { date: day.date, capacity: 0, sold: 0, blocked: 0, free: 0, occupancy: 0 };
  const sellable = row.inventory - row.blocked;
  return {
    date: day.date,
    capacity: row.inventory,
    sold: row.sold,
    blocked: row.blocked,
    free: row.free,
    occupancy: sellable > 0 ? Math.min(1, row.sold / sellable) : row.sold > 0 ? 1 : 0,
  };
}

/** 30-day heatmap of real availability: inventory − active bookings − blocked rooms. */
export function HotelAvailabilityCalendar({
  db,
  hotel,
  days = 30,
  holidays = [],
}: {
  db: Database;
  hotel: Hotel;
  days?: number;
  holidays?: PublicHoliday[];
}) {
  useLanguage();
  const [roomTypeId, setRoomTypeId] = useState(ALL);
  const today = toISODate(new Date());
  const [selected, setSelected] = useState(today);
  const calendar = inventoryCalendar(db, hotel, today, days);
  const types = getHotelRoomTypes(hotel);
  const filter = types.some((type) => type.id === roomTypeId) ? roomTypeId : ALL;
  const cells = calendar.map((day) => cellFor(day, filter));
  const offset = (parseDate(today).getDay() + 6) % 7;
  const selectedDay = calendar.find((day) => day.date === selected) ?? calendar[0];
  const selectedCell = selectedDay ? cellFor(selectedDay, filter) : null;
  const holidayOn = (date: string) => holidays.find((holiday) => holiday.date === date) ?? null;
  const visibleHolidays = holidays.filter((holiday) => holiday.date >= today && holiday.date <= (cells.at(-1)?.date ?? today));

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">{t("Disponibilité · ")}{t(days)}{t(" jours")}</h2>
        <span className="text-[10px] text-muted">{t("Chambres libres par nuit")}</span>
      </div>
      {t(hasRoomTypes(hotel) && (
        <FilterChips
          className="mt-2"
          value={filter}
          onChange={setRoomTypeId}
          options={[{ value: ALL, label: "Tout l’hôtel" }, ...types.map((type) => ({ value: type.id, label: type.name }))]}
        />
      ))}

      <div className="mt-3 grid min-w-0 grid-cols-7 gap-1 text-center">
        {WEEK_HEADER.map((label, index) => (
          <span key={index} className="text-[9.5px] font-semibold text-muted">
            {t(label)}
          </span>
        ))}
        {Array.from({ length: offset }, (_, index) => (
          <span key={`pad-${index}`} />
        ))}
        {cells.map((cell) => {
          const level = occupancyLevel(cell);
          const date = parseDate(cell.date);
          const holiday = holidayOn(cell.date);
          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => setSelected(cell.date)}
              title={`${formatDate(cell.date)} · ${cell.free} libre(s) · ${OCCUPANCY_LEVELS[level].label}${holiday ? ` · Jour férié : ${holiday.localName}` : ""}`}
              className={cn(
                "relative flex aspect-square min-h-10 min-w-0 flex-col items-center justify-center rounded-lg ring-1 ring-inset transition",
                LEVEL_STYLES[level],
                cell.date === selected && "outline-2 outline-offset-1 outline-ink",
              )}
            >
              <span className="text-[9px] leading-none opacity-70">{t(date.getDate() === 1 || cell.date === today ? `${date.getDate()}/${date.getMonth() + 1}` : date.getDate())}</span>
              <span className="mt-0.5 text-[12px] leading-none font-semibold tabular">{t(cell.free)}</span>
              {t(cell.blocked > 0 && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-ink/60" aria-label={t("Chambres bloquées")} />)}
              {t(holiday && <span className="absolute bottom-1 left-1 size-1.5 rounded-full bg-amber-500" aria-label={`Jour férié : ${holiday.localName}`} />)}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
        {(Object.keys(OCCUPANCY_LEVELS) as OccupancyLevel[]).map((level) => (
          <span key={level} className="flex items-center gap-1 text-[9.5px] text-muted">
            <span className={cn("size-2.5 rounded-sm ring-1 ring-inset", LEVEL_STYLES[level])} />
            {t(OCCUPANCY_LEVELS[level].label)}
          </span>
        ))}
        <span className="flex items-center gap-1 text-[9.5px] text-muted">
          <span className="size-1.5 rounded-full bg-ink/60" />{t("Chambres bloquées")}</span>
        <span className="flex items-center gap-1 text-[9.5px] text-muted">
          <span className="size-1.5 rounded-full bg-amber-500" />{t("Jour férié")}</span>
      </div>
      {t(visibleHolidays.length > 0 && (
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
          {visibleHolidays.map((holiday) => `${formatDate(holiday.date)} · ${holiday.localName}`).join(" · ")}
        </p>
      ))}
      {t(visibleHolidays.length === 0 && holidays.some((holiday) => holiday.date >= today) && (
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted">{t("Prochain jour férié :")}{formatDate(holidays.find((holiday) => holiday.date >= today)?.date ?? today)} ·{" "}
          {t(holidays.find((holiday) => holiday.date >= today)?.localName)}
        </p>
      ))}

      {t(selectedDay && selectedCell && (
        <div className="mt-3 rounded-xl bg-canvas px-3 py-1">
          <p className="pt-2 text-[11.5px] font-semibold text-ink capitalize">{formatDate(selectedDay.date, true)}</p>
          {t(holidayOn(selectedDay.date) && (
            <p className="pb-1 text-[11px] font-medium text-amber-800">{t("Jour férié · ")}{t(holidayOn(selectedDay.date)?.localName)}</p>
          ))}
          <div className="divide-y divide-line">
            <InfoRow label={t("Inventaire")} value={selectedCell.capacity} />
            <InfoRow label={t("Vendues")} value={selectedCell.sold} />
            <InfoRow label={t("Bloquées")} value={selectedCell.blocked} />
            <InfoRow label={t("Libres")} value={<span className="font-semibold">{t(selectedCell.free)}</span>} />
          </div>
          {t(filter === ALL && hasRoomTypes(hotel) && (
            <div className="border-t border-line py-2">
              {selectedDay.byType.map((row) => (
                <p key={row.roomTypeId} className="flex justify-between py-0.5 text-[10.5px] text-ink-soft">
                  <span>{row.name}</span>
                  <span className="tabular">
                    {t(row.free)}{t(" libre")}{t(row.free > 1 ? "s" : "")} · {t(row.sold)}{t(" vendue")}{t(row.sold > 1 ? "s" : "")}
                    {t(row.blocked ? ` · ${row.blocked} bloquée${row.blocked > 1 ? "s" : ""}` : "")}
                  </span>
                </p>
              ))}
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}
