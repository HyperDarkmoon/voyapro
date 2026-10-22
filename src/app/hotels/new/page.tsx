import type { Metadata } from "next";
import { BackHeader } from "@/components/ui";
import { HotelForm } from "@/features/hotels/hotel-form";

export const metadata: Metadata = { title: "Nouvel hôtel" };

export default function NewHotelPage() {
  return (
    <div className="animate-rise pb-8">
      <BackHeader href="/hotels" label="Hôtels" />
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Portefeuille</p>
        <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-ink">Ajouter un hôtel</h1>
        <p className="mt-1 text-[13px] text-muted">Renseignez les informations, le tarif et la capacité.</p>
      </div>
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
        <HotelForm />
      </div>
    </div>
  );
}
