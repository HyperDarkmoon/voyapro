"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  Button,
  Field,
  Input,
  Select,
  Textarea,
  asRoute,
  useToast,
} from "@/components/ui";
import { saveClient } from "@/lib/store";
import { useDatabase } from "@/lib/store";
import type { Client, ClientType, LoyaltyTier } from "@/lib/types";

export function ClientForm({
  client,
  onDone,
}: {
  client?: Client;
  onDone?: () => void;
}) {
  useLanguage();
  const db = useDatabase();
  const router = useRouter();
  const toast = useToast();
  const [firstName, setFirstName] = useState(client?.firstName ?? "");
  const [lastName, setLastName] = useState(client?.lastName ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [city, setCity] = useState(client?.city ?? "");
  const [country, setCountry] = useState(client?.country ?? "Tunisie");
  const [type, setType] = useState<ClientType>(client?.type ?? "individual");
  const [tier, setTier] = useState<LoyaltyTier>(client?.tier ?? "standard");
  const [agencyId, setAgencyId] = useState(client?.agencyId ?? "");
  const [notes, setNotes] = useState(client?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = saveClient(
      {
        firstName,
        lastName,
        email,
        phone,
        city,
        country,
        type,
        tier,
        agencyId: agencyId || null,
        notes,
      },
      client?.id,
    );
    if (!result.ok) {
      setError(result.error);
      toast(result.error, "danger");
      return;
    }
    toast(client ? "Client mis à jour." : "Client créé.");
    if (onDone) onDone();
    else router.push(asRoute(`/clients/${result.data.id}`));
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {t(
        error && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[11.5px] font-medium text-red-700">
            <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
            {t(error)}
          </div>
        ),
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Prénom")} required>
          <Input
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
          />
        </Field>
        <Field label={t("Nom")} required>
          <Input
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
          />
        </Field>
      </div>
      <Field label={t("E-mail")} required>
        <Input
          type="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t("client@exemple.com")}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Téléphone")}>
          <Input
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+216 …"
          />
        </Field>
        <Field label={t("Ville")}>
          <Input
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Pays")}>
          <Input
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          />
        </Field>
        <Field label={t("Profil")}>
          <Select
            value={type}
            onChange={(event) => setType(event.target.value as ClientType)}
          >
            <option value="individual">{t("Particulier")}</option>
            <option value="corporate">{t("Entreprise")}</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Fidélité")}>
          <Select
            value={tier}
            onChange={(event) => setTier(event.target.value as LoyaltyTier)}
          >
            <option value="standard">{t("Standard")}</option>
            <option value="silver">{t("Silver")}</option>
            <option value="gold">{t("Gold")}</option>
          </Select>
        </Field>
        <Field label={t("Agence")} hint={t("Optionnel")}>
          <Select
            value={agencyId}
            onChange={(event) => setAgencyId(event.target.value)}
          >
            <option value="">{t("Direct")}</option>
            {db.agencies.map((agency) => (
              <option key={agency.id} value={agency.id}>
                {agency.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("Notes")} hint={t("Préférences, allergies…")}>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full">
        {t(client ? "Enregistrer" : "Créer le client")}
        <Icon name="arrow-right" size={16} />
      </Button>
    </form>
  );
}
