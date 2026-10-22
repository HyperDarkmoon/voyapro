import type { Metadata } from "next";
import { BookingFormView } from "@/features/bookings/booking-form";

export const metadata: Metadata = { title: "Nouvelle réservation" };

export default function NewReservationPage() {
  return <BookingFormView />;
}
