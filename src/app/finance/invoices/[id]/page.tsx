import type { Metadata } from "next";
import { InvoiceDetailView } from "@/features/finance/invoice-detail";

export const metadata: Metadata = { title: "Facture" };

export default async function InvoiceDetailPage(props: PageProps<"/finance/invoices/[id]">) {
  const { id } = await props.params;
  return <InvoiceDetailView id={id} />;
}
