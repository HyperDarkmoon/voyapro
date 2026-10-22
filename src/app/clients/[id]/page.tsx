import type { Metadata } from "next";
import { ClientDetailView } from "@/features/clients/client-detail";

export const metadata: Metadata = { title: "Fiche client" };

export default async function ClientDetailPage(props: PageProps<"/clients/[id]">) {
  const { id } = await props.params;
  return <ClientDetailView id={id} />;
}
