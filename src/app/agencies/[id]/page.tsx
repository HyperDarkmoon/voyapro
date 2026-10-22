import type { Metadata } from "next";
import { AgencyDetailView } from "@/features/agencies/agency-detail";

export const metadata: Metadata = { title: "Fiche agence" };

export default async function AgencyDetailPage(props: PageProps<"/agencies/[id]">) {
  const { id } = await props.params;
  return <AgencyDetailView id={id} />;
}
