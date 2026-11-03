"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { Card, EmptyState, LinkButton, PageSkeleton } from "@/components/ui";
import { Icon } from "@/components/icons";
import { BookingFormView } from "@/features/bookings/booking-form";
import { useDatabase, useStoreReady } from "@/lib/store";

export function BookingEditView({ id }: { id: string }) {
  useLanguage();
  const db = useDatabase();
  const ready = useStoreReady();
  const booking = db.bookings.find((item) => item.id === id);

  if (!ready) return <PageSkeleton />;

  if (!booking) {
    return (
      <Card className="p-2">
        <EmptyState
          icon="calendar"
          title={t("Réservation introuvable")}
          description={t(
            "Impossible de charger cette réservation depuis cet appareil.",
          )}
          action={
            <LinkButton href="/reservations">
              {t("Retour à la liste")}
            </LinkButton>
          }
        />
      </Card>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[11px] font-medium text-brand-800">
        <Icon name="info" size={14} />
        {t(
          "Toute modification recalcule le tarif et revérifie la disponibilité.",
        )}
      </div>
      <BookingFormView booking={booking} />
    </div>
  );
}
