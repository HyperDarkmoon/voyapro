"use client";

import { useState } from "react";
import { Badge, Button, Card, ConfirmDialog, Field, Input, Select, Sheet, Switch, cn, useToast } from "@/components/ui";
import { addDays, formatDate, formatMoney, toISODate } from "@/lib/format";
import { findRoomType, getHotelRoomTypes, hasRoomTypes } from "@/lib/hotel-inventory";
import { WEEKDAYS, getHotelRateRules } from "@/lib/hotel-pricing";
import { deleteHotelRateRule, saveHotelRateRule, type RateRuleInput } from "@/lib/store";
import type { Hotel, HotelRateMode, HotelRateRule } from "@/lib/types";

function emptyRule(): RateRuleInput {
  const today = new Date();
  return {
    name: "",
    startDate: toISODate(today),
    endDate: toISODate(addDays(today, 30)),
    active: true,
    priority: 10,
    daysOfWeek: [],
    mode: "percentage",
    value: 10,
    roomTypeId: null,
    minStay: null,
    closedToArrival: false,
    closedToDeparture: false,
  };
}

function ruleValue(rule: HotelRateRule): string {
  if (rule.mode === "fixed") return `${formatMoney(rule.value)} / nuit`;
  return `${rule.value > 0 ? "+" : ""}${rule.value} %`;
}

function RateRuleForm({ hotel, rule, onDone }: { hotel: Hotel; rule?: HotelRateRule; onDone: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<RateRuleInput>(() => rule ?? emptyRule());
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<RateRuleInput>) => setDraft((current) => ({ ...current, ...patch }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = saveHotelRateRule(hotel.id, draft, rule?.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(rule ? "Plan tarifaire mis à jour." : "Plan tarifaire créé.");
    onDone();
  };

  const toggleDay = (day: number) =>
    set({
      daysOfWeek: draft.daysOfWeek.includes(day) ? draft.daysOfWeek.filter((item) => item !== day) : [...draft.daysOfWeek, day],
    });

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[11.5px] font-medium text-red-700">{error}</p>}
      <Field label="Nom du plan" required>
        <Input value={draft.name} onChange={(event) => set({ name: event.target.value })} placeholder="Haute saison été" required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Du" required>
          <Input type="date" value={draft.startDate} onChange={(event) => set({ startDate: event.target.value })} required />
        </Field>
        <Field label="Au (inclus)" required>
          <Input type="date" value={draft.endDate} onChange={(event) => set({ endDate: event.target.value })} required />
        </Field>
      </div>
      <Field label="Jours concernés" hint="Aucun = tous les jours">
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((day) => (
            <button
              key={day.value}
              type="button"
              onClick={() => toggleDay(day.value)}
              className={cn(
                "h-8 rounded-full px-3 text-[11.5px] font-semibold ring-1 ring-inset",
                draft.daysOfWeek.includes(day.value) ? "bg-ink text-white ring-ink" : "bg-white text-ink-soft ring-line",
              )}
            >
              {day.short}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mode">
          <Select value={draft.mode} onChange={(event) => set({ mode: event.target.value as HotelRateMode })}>
            <option value="percentage">Ajustement en %</option>
            <option value="fixed">Prix fixe / nuit</option>
          </Select>
        </Field>
        <Field label={draft.mode === "fixed" ? "Prix HT (TND)" : "Ajustement (%)"} hint={draft.mode === "fixed" ? undefined : "−90 à +300"}>
          <Input type="number" step="any" value={draft.value} onChange={(event) => set({ value: Number(event.target.value) })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priorité" hint="0–100, la plus haute gagne">
          <Input
            type="number"
            min={0}
            max={100}
            step={1}
            value={draft.priority}
            onChange={(event) => set({ priority: Number(event.target.value) })}
          />
        </Field>
        <Field label="Séjour minimum" hint="Nuits, vide = aucun">
          <Input
            type="number"
            min={1}
            max={30}
            step={1}
            value={draft.minStay ?? ""}
            onChange={(event) => set({ minStay: event.target.value ? Number(event.target.value) : null })}
          />
        </Field>
      </div>
      {hasRoomTypes(hotel) && (
        <Field label="Type de chambre">
          <Select value={draft.roomTypeId ?? ""} onChange={(event) => set({ roomTypeId: event.target.value || null })}>
            <option value="">Toutes les catégories</option>
            {getHotelRoomTypes(hotel).map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="divide-y divide-line rounded-2xl bg-canvas px-3">
        <Switch
          checked={draft.closedToArrival}
          onChange={(value) => set({ closedToArrival: value })}
          label="Fermé à l’arrivée (CTA)"
          description="Aucune arrivée possible sur ces dates."
        />
        <Switch
          checked={draft.closedToDeparture}
          onChange={(value) => set({ closedToDeparture: value })}
          label="Fermé au départ (CTD)"
          description="Aucun départ possible sur ces dates."
        />
        <Switch checked={draft.active} onChange={(value) => set({ active: value })} label="Plan actif" />
      </div>
      <Button type="submit" className="w-full">
        {rule ? "Enregistrer le plan" : "Créer le plan"}
      </Button>
    </form>
  );
}

export function HotelRatePlans({ hotel }: { hotel: Hotel }) {
  const toast = useToast();
  const [editing, setEditing] = useState<HotelRateRule | "new" | null>(null);
  const [deleting, setDeleting] = useState<HotelRateRule | null>(null);
  const today = toISODate(new Date());
  const rules = [...getHotelRateRules(hotel)].sort(
    (a, b) => Number(a.endDate < today) - Number(b.endDate < today) || a.startDate.localeCompare(b.startDate),
  );

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">Plans tarifaires & restrictions</h2>
        <Button size="sm" variant="outline" icon="plus" onClick={() => setEditing("new")}>
          Ajouter
        </Button>
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-muted">
        Une seule règle de prix par nuit : priorité la plus haute, puis règle propre au type de chambre, puis période la plus
        courte. Les séjours minimum et fermetures (CTA/CTD) se cumulent.
      </p>
      <div className="mt-2 space-y-2">
        {rules.length === 0 && <p className="rounded-xl bg-canvas px-3 py-3 text-center text-[11px] text-muted">Aucun plan : le tarif de base s’applique toutes les nuits.</p>}
        {rules.map((rule) => {
          const roomType = findRoomType(hotel, rule.roomTypeId);
          const past = rule.endDate < today;
          return (
            <div key={rule.id} className={cn("rounded-xl bg-canvas px-3 py-2.5", (past || !rule.active) && "opacity-60")}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-ink">{rule.name}</p>
                  <p className="text-[10.5px] text-muted">
                    {formatDate(rule.startDate)} → {formatDate(rule.endDate)}
                    {rule.daysOfWeek.length > 0 &&
                      ` · ${WEEKDAYS.filter((day) => rule.daysOfWeek.includes(day.value)).map((day) => day.short).join(", ")}`}
                    {roomType ? ` · ${roomType.name}` : ""}
                  </p>
                </div>
                <span className={cn("text-[12px] font-semibold", rule.mode === "percentage" && rule.value < 0 ? "text-red-600" : "text-brand-700")}>
                  {ruleValue(rule)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <Badge className="px-2 py-0.5 text-[9.5px]">Priorité {rule.priority}</Badge>
                {rule.minStay !== null && <Badge tone="info" className="px-2 py-0.5 text-[9.5px]">Min. {rule.minStay} nuits</Badge>}
                {rule.closedToArrival && <Badge tone="warning" className="px-2 py-0.5 text-[9.5px]">CTA</Badge>}
                {rule.closedToDeparture && <Badge tone="warning" className="px-2 py-0.5 text-[9.5px]">CTD</Badge>}
                {!rule.active && <Badge className="px-2 py-0.5 text-[9.5px]">Inactif</Badge>}
                {past && <Badge className="px-2 py-0.5 text-[9.5px]">Terminé</Badge>}
                <span className="ml-auto flex gap-1">
                  <Button size="icon-sm" variant="ghost" icon="edit" aria-label={`Modifier ${rule.name}`} onClick={() => setEditing(rule)} />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon="trash"
                    aria-label={`Supprimer ${rule.name}`}
                    className="text-red-600"
                    onClick={() => setDeleting(rule)}
                  />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouveau plan tarifaire" : "Modifier le plan tarifaire"}
        description="S’applique aux nouveaux devis. Les réservations existantes gardent leur prix."
      >
        {editing !== null && (
          <RateRuleForm
            key={editing === "new" ? "new" : editing.id}
            hotel={hotel}
            rule={editing === "new" ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Sheet>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title="Supprimer ce plan ?"
        description={`« ${deleting?.name ?? ""} » ne s’appliquera plus aux nouveaux devis. Les réservations existantes ne changent pas.`}
        confirmLabel="Supprimer"
        onConfirm={() => {
          if (!deleting) return;
          const result = deleteHotelRateRule(hotel.id, deleting.id);
          toast(result.ok ? "Plan tarifaire supprimé." : result.error, result.ok ? "success" : "danger");
        }}
      />
    </Card>
  );
}
