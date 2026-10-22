import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/ui";
import { ReservationsView } from "@/features/bookings/reservations-view";

export const metadata: Metadata = { title: "Réservations" };

export default function ReservationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReservationsView />
    </Suspense>
  );
}
