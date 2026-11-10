"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { Icon } from "@/components/icons";
import { Button, Field, Input, cn } from "@/components/ui";
import { uid } from "@/lib/format";
import type { HotelRoomType } from "@/lib/types";

export function newRoomType(basePrice: number, partial: Partial<HotelRoomType> = {}): HotelRoomType {
  return {
    id: uid("rt"),
    name: "",
    code: "",
    inventory: 10,
    maxGuests: 2,
    basePrice,
    description: "",
    amenities: [],
    active: true,
    ...partial,
  };
}

/**
 * Edits the categories of a hotel. Categories used by bookings cannot be
 * removed (only closed to sale) so that history stays consistent.
 */
export function RoomTypesEditor({
  value,
  onChange,
  lockedIds,
  legacyRooms,
  basePrice,
}: {
  value: HotelRoomType[];
  onChange: (types: HotelRoomType[]) => void;
  lockedIds: ReadonlySet<string>;
  legacyRooms: number;
  basePrice: number;
}) {
  useLanguage();
  const codes = value.map((type) => type.code.trim().toUpperCase()).filter(Boolean);
  const duplicates = new Set(codes.filter((code, index) => codes.indexOf(code) !== index));
  const total = value.reduce((sum, type) => sum + (Number.isFinite(type.inventory) ? type.inventory : 0), 0);

  const update = (id: string, patch: Partial<HotelRoomType>) =>
    onChange(value.map((type) => (type.id === id ? { ...type, ...patch } : type)));

  if (!value.length) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-canvas/60 p-3">
        <p className="text-[11.5px] leading-relaxed text-muted">{t("Catégorie unique « Standard » :")}{t(legacyRooms)}{t(" chambre")}{t(legacyRooms > 1 ? "s" : "")}{t(", 4 voyageurs maximum, tarif de référence. Ajoutez des types pour gérer l’inventaire et les prix par catégorie.")}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          icon="plus"
          className="mt-2"
          onClick={() =>
            onChange([newRoomType(basePrice, { name: "Standard", code: "STD", inventory: Math.max(1, legacyRooms), maxGuests: 4 })])
          }
        >{t("Définir des types de chambres")}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {value.map((type) => {
        const locked = lockedIds.has(type.id);
        const code = type.code.trim().toUpperCase();
        return (
          <div key={type.id} className={cn("rounded-2xl border border-line bg-white p-3", !type.active && "opacity-70")}>
            <div className="grid grid-cols-[1fr_88px] gap-2">
              <Field label={t("Nom")}>
                <Input
                  value={type.name}
                  onChange={(event) => update(type.id, { name: event.target.value })}
                  placeholder={t("Chambre Deluxe")}
                  required
                />
              </Field>
              <Field label={t("Code")} error={duplicates.has(code) ? "Doublon" : undefined}>
                <Input
                  value={type.code}
                  onChange={(event) => update(type.id, { code: event.target.value.toUpperCase().slice(0, 8) })}
                  placeholder={t("DLX")}
                  required
                />
              </Field>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Field label={t("Chambres")}>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={type.inventory}
                  onChange={(event) => update(type.id, { inventory: Number(event.target.value) })}
                />
              </Field>
              <Field label={t("Voyageurs max")}>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  step={1}
                  value={type.maxGuests}
                  onChange={(event) => update(type.id, { maxGuests: Number(event.target.value) })}
                />
              </Field>
              <Field label={t("Prix / nuit HT")}>
                <Input
                  type="number"
                  min={0}
                  value={type.basePrice}
                  onChange={(event) => update(type.id, { basePrice: Number(event.target.value) })}
                />
              </Field>
            </div>
            <Input
              className="mt-2"
              value={type.description}
              onChange={(event) => update(type.id, { description: event.target.value })}
              placeholder={t("Description courte (vue, lits, superficie…)")}
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => update(type.id, { active: !type.active })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
                  type.active ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-ink/5 text-muted ring-line",
                )}
              >
                <Icon name={type.active ? "check-circle" : "lock"} size={12} />
                {t(type.active ? "En vente" : "Fermé à la vente")}
              </button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                icon="trash"
                disabled={locked}
                title={locked ? "Utilisé par des réservations : fermez-le à la vente plutôt." : undefined}
                className="text-red-600 hover:bg-red-50"
                onClick={() => onChange(value.filter((item) => item.id !== type.id))}
              >{t("Retirer")}</Button>
            </div>
          </div>
        );
      })}
      <div className="flex items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" icon="plus" onClick={() => onChange([...value, newRoomType(basePrice)])}>{t("Ajouter un type")}</Button>
        <span className="text-[11px] font-semibold text-ink-soft">{t("Inventaire total :")}{t(total)}{t(" chambre")}{t(total > 1 ? "s" : "")}
        </span>
      </div>
    </div>
  );
}
