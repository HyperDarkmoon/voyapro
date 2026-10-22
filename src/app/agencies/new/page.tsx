import type { Metadata } from "next";
import { BackHeader } from "@/components/ui";
import { AgencyForm } from "@/features/agencies/agency-form";

export const metadata: Metadata = { title: "Nouvelle agence" };

export default function NewAgencyPage() {
  return (
    <div className="animate-rise pb-8">
      <BackHeader href="/agencies" label="Agences" />
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Réseau B2B</p>
        <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-ink">Ajouter une agence</h1>
        <p className="mt-1 text-[13px] text-muted">Le dossier démarre « en validation » jusqu’à signature du contrat.</p>
      </div>
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
        <AgencyForm />
      </div>
    </div>
  );
}
