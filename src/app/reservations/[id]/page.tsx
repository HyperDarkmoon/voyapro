import type { Metadata } from "next";
import { BookingDetailView } from "@/features/bookings/booking-detail";

export const metadata: Metadata = { title: "Détail réservation" };

export default async function ReservationDetailPage(props: PageProps<"/reservations/[id]">) {
  const { id } = await props.params;
  return <BookingDetailView id={id} />;
}
