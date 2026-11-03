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
import { saveAgency } from "@/lib/store";
import { toISODate } from "@/lib/format";
import type { Agency, AgencyStatus } from "@/lib/types";

export function AgencyForm({
  agency,
  onDone,
}: {
  agency?: Agency;
  onDone?: () => void;
}) {
  useLanguage();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(agency?.name ?? "");
  const [contactName, setContactName] = useState(agency?.contactName ?? "");
  const [email, setEmail] = useState(agency?.email ?? "");
  const [phone, setPhone] = useState(agency?.phone ?? "");
  const [city, setCity] = useState(agency?.city ?? "");
  const [country, setCountry] = useState(agency?.country ?? "Tunisie");
  const [commission, setCommission] = useState(
    Math.round((agency?.commissionRate ?? 0.1) * 100),
  );
  const [contractStart, setContractStart] = useState(
    agency?.contractStart ?? toISODate(new Date()),
  );
  const [status, setStatus] = useState<AgencyStatus>(
    agency?.status ?? "pending",
  );
  const [notes, setNotes] = useState(agency?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = saveAgency(
      {
        name,
        contactName,
        email,
        phone,
        city,
        country,
        commissionRate: commission / 100,
        status,
        contractStart,
        notes,
      },
      agency?.id,
    );
    if (!result.ok) {
      setError(result.error);
      toast(result.error, "danger");
      return;
    }
    toast(agency ? "Agence mise à jour." : "Agence créée.");
    if (onDone) onDone();
    else router.push(asRoute(`/agencies/${result.data.id}`));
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
      <Field label={t("Nom de l’agence")} required>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("Ex. Medina Travel")}
          required
        />
      </Field>
      <Field label={t("Contact principal")} required>
        <Input
          value={contactName}
          onChange={(event) => setContactName(event.target.value)}
          placeholder={t("Prénom Nom")}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("E-mail")} required>
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field label={t("Téléphone")}>
          <Input
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Ville")}>
          <Input
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
        </Field>
        <Field label={t("Pays")}>
          <Input
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Commission")} hint="0 – 50 %">
          <div className="relative">
            <Input
              type="number"
              min={0}
              max={50}
              value={commission}
              onChange={(event) => setCommission(Number(event.target.value))}
              className="pr-8"
            />
            <span className="absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-semibold text-muted">
              %
            </span>
          </div>
        </Field>
        <Field label={t("Début du contrat")}>
          <Input
            type="date"
            value={contractStart}
            onChange={(event) => setContractStart(event.target.value)}
          />
        </Field>
      </div>
      <Field label={t("Statut")}>
        <Select
          value={status}
          onChange={(event) => setStatus(event.target.value as AgencyStatus)}
        >
          <option value="pending">{t("En validation")}</option>
          <option value="active">{t("Active")}</option>
          <option value="suspended">{t("Suspendue")}</option>
        </Select>
      </Field>
      <Field label={t("Notes internes")}>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full">
        {t(agency ? "Enregistrer" : "Créer l’agence")}
        <Icon name="arrow-right" size={16} />
      </Button>
    </form>
  );
}
