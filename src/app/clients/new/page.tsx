import type { Metadata } from "next";
import { BackHeader } from "@/components/ui";
import { ClientForm } from "@/features/clients/client-form";

export const metadata: Metadata = { title: "Nouveau client" };

export default function NewClientPage() {
  return (
    <div className="animate-rise pb-8">
      <BackHeader href="/clients" label="Clients" />
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Relation client</p>
        <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-ink">Ajouter un client</h1>
        <p className="mt-1 text-[13px] text-muted">Une fiche unique pour tous ses séjours.</p>
      </div>
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
        <ClientForm />
      </div>
    </div>
  );
}
