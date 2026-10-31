import type { Metadata } from "next";
import { UmrahView } from "@/features/umrah/umrah-view";

export const metadata: Metadata = { title: "Omra" };

export default function UmrahPage() {
  return <UmrahView />;
}
