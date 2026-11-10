"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { Button, Card, Field, Input, PageHeader, useToast } from "@/components/ui";
import { portalRequest } from "./portal-client";
import type { PortalData } from "./portal-client";

export function ClientUmrah({ data, refresh }: { data?: PortalData; refresh: () => void }) {
  useLanguage();
  const toast = useToast();
  const [open, setOpen] = useState(true);
  const [departureId, setDepartureId] = useState("");
  const [name, setName] = useState("");
  const [passport, setPassport] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await portalRequest("/api/portals/umrah-request", "POST", {
        departureId,
        fullName: name,
        passportNumber: passport,
        emergencyContact: contact,
      });
      toast(t("Demande envoyée."), "success");
      refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : t("Modification impossible."), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-rise space-y-4">
      <PageHeader eyebrow={t("Mes voyages")} title={t("Demander une Omra")} subtitle={t("Choisissez un départ et renseignez vos informations. Une fois approuvée, votre espace pèlerin s’ouvre.")} />
      <Card className="space-y-4 p-5">
        <form className="space-y-3" onSubmit={submit}>
          <Field label={t("Départ")} htmlFor="umrah-departure">
            <select id="umrah-departure" value={departureId} onChange={(event) => setDepartureId(event.target.value)} className="h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px]" required>
              <option value="">{t("Choisir un départ")}</option>
              {(data?.umrahDepartures ?? []).map((departure) => (
                <option key={departure.id} value={departure.id}>
                  {departure.reference} · {departure.packageName} · {departure.departureDate}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Nom complet")} htmlFor="umrah-name">
            <Input id="umrah-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label={t("Passeport")} htmlFor="umrah-passport">
            <Input id="umrah-passport" value={passport} onChange={(event) => setPassport(event.target.value)} required />
          </Field>
          <Field label={t("Contact d’urgence")} htmlFor="umrah-contact">
            <Input id="umrah-contact" value={contact} onChange={(event) => setContact(event.target.value)} />
          </Field>
          <Button type="submit" disabled={busy} size="sm" icon="check">
            {busy ? t("Mise à jour…") : t("Envoyer la demande")}
          </Button>
        </form>
      </Card>
    </div>
  );
}
