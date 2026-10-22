import type { Metadata } from "next";
import { BookingEditView } from "@/features/bookings/booking-edit";

export const metadata: Metadata = { title: "Modifier la réservation" };

export default async function EditReservationPage(props: PageProps<"/reservations/[id]/edit">) {
  const { id } = await props.params;
  return <BookingEditView id={id} />;
}
