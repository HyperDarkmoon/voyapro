import type { Metadata } from "next";
import { HotelDetailView } from "@/features/hotels/hotel-detail";

export const metadata: Metadata = { title: "Fiche hôtel" };

export default async function HotelDetailPage(props: PageProps<"/hotels/[id]">) {
  const { id } = await props.params;
  return <HotelDetailView id={id} />;
}
