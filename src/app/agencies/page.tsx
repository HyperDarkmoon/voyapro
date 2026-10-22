import type { Metadata } from "next";
import { AgenciesView } from "@/features/agencies/agencies-view";

export const metadata: Metadata = { title: "Agences partenaires" };

export default function AgenciesPage() {
  return <AgenciesView />;
}
