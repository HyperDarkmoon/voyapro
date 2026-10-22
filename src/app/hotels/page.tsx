import type { Metadata } from "next";
import { HotelsView } from "@/features/hotels/hotels-view";

export const metadata: Metadata = { title: "Hôtels" };

export default function HotelsPage() {
  return <HotelsView />;
}
