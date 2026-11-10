"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { Badge, Button, Card } from "@/components/ui";
import { formatMoney, toISODate } from "@/lib/format";
import { dayInventory, getHotelRoomTypes, hasRoomTypes } from "@/lib/hotel-inventory";
import type { Database, Hotel } from "@/lib/types";

export function HotelRoomTypes({ db, hotel, onEdit }: { db: Database; hotel: Hotel; onEdit: () => void }) {
  useLanguage();
  const today = dayInventory(db, hotel, toISODate(new Date()));
  const types = getHotelRoomTypes(hotel);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">{t("Types de chambres")}</h2>
        <Button size="sm" variant="ghost" icon="edit" onClick={onEdit}>{t("Gérer")}</Button>
      </div>
      {t(!hasRoomTypes(hotel) && (
        <p className="mt-1 text-[10.5px] text-muted">{t("Catégorie unique : l’inventaire global de l’hôtel s’applique. Définissez des types dans « Gérer ».")}</p>
      ))}
      <div className="mt-2 space-y-2">
        {types.map((type) => {
          const row = today.byType.find((item) => item.roomTypeId === type.id);
          return (
            <div key={type.id} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-[10px] font-bold text-brand-700 ring-1 ring-line">
                {t(type.code)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-ink">
                  {type.name}
                  {t(!type.active && <Badge className="px-1.5 py-0 text-[9.5px]">{t("Fermé")}</Badge>)}
                </p>
                <p className="truncate text-[10.5px] text-muted">
                  {t(type.inventory)}{t(" chambres · ")}{t(type.maxGuests)}{t("pers. max")}{t(type.description ? ` · ${type.description}` : "")}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[12px] font-semibold text-ink">{formatMoney(type.basePrice)}</p>
                <p className="text-[10px] text-muted">{t(row ? `${row.free} libre${row.free > 1 ? "s" : ""} ce soir` : "—")}</p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
