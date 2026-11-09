"use client";

import { useState } from "react";
import { Badge, Button, Card, ConfirmDialog, Field, Input, Select, Sheet, Textarea, cn, useToast } from "@/components/ui";
import { addDays, formatDate, nightsLabel, toISODate } from "@/lib/format";
import { BLOCKOUT_TYPES, findRoomType, getHotelBlockouts, getHotelRoomTypes, hasRoomTypes, stayNights } from "@/lib/hotel-inventory";
import { deleteHotelBlockout, saveHotelBlockout, type BlockoutInput } from "@/lib/store";
import type { Hotel, HotelBlockout, HotelBlockoutType } from "@/lib/types";

function emptyBlockout(): BlockoutInput {
  const today = new Date();
  return {
    roomTypeId: null,
    startDate: toISODate(addDays(today, 1)),
    endDate: toISODate(addDays(today, 3)),
    rooms: 1,
    type: "maintenance",
    reason: "",
    notes: "",
  };
}

function BlockoutForm({ hotel, blockout, onDone }: { hotel: Hotel; blockout?: HotelBlockout; onDone: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<BlockoutInput>(() => blockout ?? emptyBlockout());
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<BlockoutInput>) => setDraft((current) => ({ ...current, ...patch }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = saveHotelBlockout(hotel.id, draft, blockout?.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(blockout ? "Blocage mis à jour." : "Chambres bloquées.");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[11.5px] font-medium text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Motif">
          <Select value={draft.type} onChange={(event) => set({ type: event.target.value as HotelBlockoutType })}>
            {(Object.keys(BLOCKOUT_TYPES) as HotelBlockoutType[]).map((type) => (
              <option key={type} value={type}>
                {BLOCKOUT_TYPES[type].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Chambres" required>
          <Input
            type="number"
            min={1}
            step={1}
            value={draft.rooms}
            onChange={(event) => set({ rooms: Number(event.target.value) })}
            required
          />
        </Field>
      </div>
      {hasRoomTypes(hotel) && (
        <Field label="Type de chambre">
          <Select value={draft.roomTypeId ?? ""} onChange={(event) => set({ roomTypeId: event.target.value || null })}>
            <option value="">Sans catégorie (inventaire global)</option>
            {getHotelRoomTypes(hotel).map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Début" required>
          <Input type="date" value={draft.startDate} onChange={(event) => set({ startDate: event.target.value })} required />
        </Field>
        <Field label="Remise en service" required>
          <Input type="date" value={draft.endDate} onChange={(event) => set({ endDate: event.target.value })} required />
        </Field>
      </div>
      <Field label="Raison" hint="Visible dans le planning">
        <Input value={draft.reason} onChange={(event) => set({ reason: event.target.value })} placeholder="Climatisation, peinture…" />
      </Field>
      <Field label="Notes internes">
        <Textarea rows={2} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
      </Field>
      <Button type="submit" className="w-full">
        {blockout ? "Enregistrer le blocage" : "Bloquer les chambres"}
      </Button>
    </form>
  );
}

/** Rooms out of sale; they are deducted from availability night by night. */
export function HotelBlockouts({ hotel }: { hotel: Hotel }) {
  const toast = useToast();
  const [editing, setEditing] = useState<HotelBlockout | "new" | null>(null);
  const [deleting, setDeleting] = useState<HotelBlockout | null>(null);
  const today = toISODate(new Date());
  const blockouts = [...getHotelBlockouts(hotel)].sort(
    (a, b) => Number(a.endDate <= today) - Number(b.endDate <= today) || a.startDate.localeCompare(b.startDate),
  );

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">Chambres bloquées</h2>
        <Button size="sm" variant="outline" icon="plus" onClick={() => setEditing("new")}>
          Bloquer
        </Button>
      </div>
      <div className="mt-2 space-y-2">
        {blockouts.length === 0 && (
          <p className="rounded-xl bg-canvas px-3 py-3 text-center text-[11px] text-muted">Aucune chambre hors service.</p>
        )}
        {blockouts.map((blockout) => {
          const roomType = findRoomType(hotel, blockout.roomTypeId);
          const past = blockout.endDate <= today;
          const current = blockout.startDate <= today && !past;
          return (
            <div key={blockout.id} className={cn("flex items-start gap-2 rounded-xl bg-canvas px-3 py-2.5", past && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-ink">
                  {blockout.rooms} chambre{blockout.rooms > 1 ? "s" : ""}
                  {roomType ? ` · ${roomType.name}` : ""}
                  <Badge tone={current ? "warning" : "neutral"} className="px-2 py-0 text-[9.5px]">
                    {past ? "Terminé" : current ? "En cours" : BLOCKOUT_TYPES[blockout.type].label}
                  </Badge>
                </p>
                <p className="text-[10.5px] text-muted">
                  {formatDate(blockout.startDate)} → {formatDate(blockout.endDate)} ·{" "}
                  {nightsLabel(stayNights(blockout.startDate, blockout.endDate).length)}
                </p>
                <p className="truncate text-[10.5px] text-ink-soft">{blockout.reason}</p>
              </div>
              <Button size="icon-sm" variant="ghost" icon="edit" aria-label="Modifier le blocage" onClick={() => setEditing(blockout)} />
              <Button
                size="icon-sm"
                variant="ghost"
                icon="trash"
                aria-label="Lever le blocage"
                className="text-red-600"
                onClick={() => setDeleting(blockout)}
              />
            </div>
          );
        })}
      </div>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Bloquer des chambres" : "Modifier le blocage"}
        description="Les chambres bloquées sont retirées de la vente. Un blocage ne peut pas porter sur des chambres déjà vendues."
      >
        {editing !== null && (
          <BlockoutForm
            key={editing === "new" ? "new" : editing.id}
            hotel={hotel}
            blockout={editing === "new" ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Sheet>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title="Lever ce blocage ?"
        description="Les chambres redeviennent disponibles à la vente sur la période."
        confirmLabel="Lever le blocage"
        onConfirm={() => {
          if (!deleting) return;
          const result = deleteHotelBlockout(hotel.id, deleting.id);
          toast(result.ok ? "Blocage levé." : result.error, result.ok ? "success" : "danger");
        }}
      />
    </Card>
  );
}
